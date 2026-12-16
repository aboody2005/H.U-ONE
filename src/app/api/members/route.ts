import { NextResponse } from 'next/server';
import { getAuthContext, hasPermission } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { createMemberSchema } from '@/lib/validation/schemas';
import { generateTemporaryPassword } from '@/lib/security/tokens';
import { signAvatarUrls } from '@/lib/storage/avatars';
import { writeAuditLog } from '@/lib/audit';
import { getClientIp, getSiteUrl } from '@/lib/utils';
import type { Profile } from '@/types/database';

export async function GET(request: Request) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!hasPermission(ctx, 'can_view_members')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const q = searchParams.get('q')?.trim().toLowerCase() || '';
  const role = searchParams.get('role') || '';
  const status = searchParams.get('status') || '';

  const admin = createAdminClient();
  let query = admin
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: false });

  if (role === 'admin' || role === 'supervisor' || role === 'member') {
    query = query.eq('role', role);
  }
  if (status === 'active' || status === 'inactive') {
    query = query.eq('membership_status', status);
  }

  if (
    ctx.profile.role === 'supervisor' &&
    ctx.permissions.allowed_departments.length > 0
  ) {
    query = query.in('department', ctx.permissions.allowed_departments);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  let rows = (data || []) as Profile[];
  if (q) {
    rows = rows.filter(
      (m) =>
        m.full_name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.membership_id.toLowerCase().includes(q) ||
        (m.department && m.department.toLowerCase().includes(q))
    );
  }

  // Strip internal admin notes for supervisors if needed? Keep notes visible only to admin
  const isAdmin = ctx.profile.role === 'admin';
  const signedMap = await signAvatarUrls(rows.map((r) => r.avatar_url));

  const members = rows.map((m) => ({
    ...m,
    notes: isAdmin ? m.notes : null,
    avatar_signed_url: m.avatar_url ? signedMap[m.avatar_url] ?? null : null,
  }));

  return NextResponse.json({ members });
}

export async function POST(request: Request) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (ctx.profile.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const parsed = createMemberSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const admin = createAdminClient();

  // Check duplicate email or membership_id upfront
  const { data: existingEmail } = await admin
    .from('profiles')
    .select('id')
    .eq('email', input.email)
    .maybeSingle();
  if (existingEmail) {
    return NextResponse.json(
      { error: 'A member with this email address already exists.' },
      { status: 409 }
    );
  }

  if (input.membership_id) {
    const { data: existingId } = await admin
      .from('profiles')
      .select('id')
      .eq('membership_id', input.membership_id)
      .maybeSingle();
    if (existingId) {
      return NextResponse.json(
        { error: 'This membership ID is already in use.' },
        { status: 409 }
      );
    }
  }

  let userId: string | null = null;
  let temporaryPassword: string | null = null;

  if (input.onboarding_mode === 'invite') {
    const siteUrl = getSiteUrl(request.headers);
    const { data: invited, error: inviteError } =
      await admin.auth.admin.inviteUserByEmail(input.email, {
        data: { full_name: input.full_name },
        redirectTo: `${siteUrl}/auth/callback?type=invite&next=/change-password`,
      });
    if (inviteError || !invited.user) {
      return NextResponse.json(
        { error: inviteError?.message || 'Failed to invite member' },
        { status: 400 }
      );
    }
    userId = invited.user.id;
  } else {
    temporaryPassword =
      input.initial_password && input.initial_password.length >= 8
        ? input.initial_password
        : generateTemporaryPassword(14);

    const { data: created, error: createError } =
      await admin.auth.admin.createUser({
        email: input.email,
        password: temporaryPassword,
        email_confirm: true,
        user_metadata: { full_name: input.full_name },
      });
    if (createError || !created.user) {
      return NextResponse.json(
        { error: createError?.message || 'Failed to create auth account' },
        { status: 400 }
      );
    }
    userId = created.user.id;
  }

  const insertPayload: Record<string, unknown> = {
    id: userId,
    full_name: input.full_name,
    email: input.email,
    phone: input.phone,
    role: input.role,
    membership_status: input.membership_status,
    department: input.department,
    notes: input.notes,
    must_change_password: input.onboarding_mode === 'temporary_password',
    joined_at: input.joined_at || new Date().toISOString().slice(0, 10),
  };

  if (input.membership_id) {
    insertPayload.membership_id = input.membership_id;
  }

  const { data: profile, error: profileError } = await admin
    .from('profiles')
    .insert(insertPayload)
    .select('*')
    .single<Profile>();

  if (profileError || !profile) {
    // Roll back auth user to prevent orphaned records
    await admin.auth.admin.deleteUser(userId);
    return NextResponse.json(
      { error: profileError?.message || 'Failed to create member profile' },
      { status: 500 }
    );
  }

  // Ban auth user if created as inactive
  if (input.membership_status === 'inactive') {
    await admin.auth.admin.updateUserById(userId, { ban_duration: '876000h' });
  }

  await writeAuditLog({
    actorId: ctx.profile.id,
    action: 'member.created',
    entityType: 'profile',
    entityId: profile.id,
    details: {
      email: profile.email,
      membership_id: profile.membership_id,
      role: profile.role,
      onboarding_mode: input.onboarding_mode,
    },
    ipAddress: getClientIp(request.headers),
  });

  return NextResponse.json(
    {
      member: profile,
      temporary_password: temporaryPassword,
      invited: input.onboarding_mode === 'invite',
    },
    { status: 201 }
  );
}
