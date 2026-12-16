import { NextResponse } from 'next/server';
import {
  canSupervisorAccessDepartment,
  getAuthContext,
  hasPermission,
} from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { updateMemberSchema } from '@/lib/validation/schemas';
import { signAvatarUrls } from '@/lib/storage/avatars';
import { writeAuditLog } from '@/lib/audit';
import { calculatePercentage, getClientIp } from '@/lib/utils';
import type { Profile } from '@/types/database';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await context.params;

  const isSelf = ctx.profile.id === id;
  if (!isSelf && !hasPermission(ctx, 'can_view_members')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const admin = createAdminClient();
  const { data: member, error } = await admin
    .from('profiles')
    .select('*')
    .eq('id', id)
    .maybeSingle<Profile>();

  if (error || !member) {
    return NextResponse.json({ error: 'Member not found' }, { status: 404 });
  }

  if (!isSelf && !canSupervisorAccessDepartment(ctx, member.department)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const [{ data: records }, { count: totalSessions }] = await Promise.all([
    admin
      .from('attendance_records')
      .select(
        '*, session:attendance_sessions(id, title, activity_name, session_date, location, status)'
      )
      .eq('member_id', id)
      .order('attended_at', { ascending: false }),
    admin
      .from('attendance_sessions')
      .select('id', { count: 'exact', head: true })
      .gte('session_date', member.joined_at),
  ]);

  const signed = member.avatar_url ? await signAvatarUrls([member.avatar_url]) : {};
  const attendedCount = (records || []).length;
  const eligibleSessions = Math.max(totalSessions || 0, attendedCount);

  return NextResponse.json({
    member: {
      ...member,
      notes: ctx.profile.role === 'admin' ? member.notes : null,
      avatar_signed_url: member.avatar_url ? signed[member.avatar_url] ?? null : null,
    },
    records: records || [],
    stats: {
      attended_count: attendedCount,
      total_sessions: eligibleSessions,
      absent_count: Math.max(0, eligibleSessions - attendedCount),
      attendance_percentage: calculatePercentage(attendedCount, eligibleSessions),
    },
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (ctx.profile.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const parsed = updateMemberSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const admin = createAdminClient();

  const { data: existing, error: fetchError } = await admin
    .from('profiles')
    .select('*')
    .eq('id', id)
    .maybeSingle<Profile>();

  if (fetchError || !existing) {
    return NextResponse.json({ error: 'Member not found' }, { status: 404 });
  }

  if (id === ctx.profile.id) {
    if (input.role && input.role !== 'admin') {
      return NextResponse.json(
        { error: 'Administrators cannot remove their own admin role.' },
        { status: 400 }
      );
    }
    if (input.membership_status === 'inactive') {
      return NextResponse.json(
        { error: 'Administrators cannot deactivate their own account.' },
        { status: 400 }
      );
    }
  }

  // Update auth.users if email, password, or active status changed
  const authUpdates: {
    email?: string;
    password?: string;
    email_confirm?: boolean;
    ban_duration?: string;
  } = {};

  if (input.email && input.email !== existing.email) {
    authUpdates.email = input.email;
    authUpdates.email_confirm = true;
  }
  if (input.reset_password && input.reset_password.length >= 8) {
    authUpdates.password = input.reset_password;
  }
  if (input.membership_status && input.membership_status !== existing.membership_status) {
    authUpdates.ban_duration =
      input.membership_status === 'inactive' ? '876000h' : 'none';
  }

  if (Object.keys(authUpdates).length > 0) {
    const { error: authErr } = await admin.auth.admin.updateUserById(id, authUpdates);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: 400 });
    }
  }

  const profileUpdates: Record<string, unknown> = {};
  const allowedKeys = [
    'full_name',
    'email',
    'phone',
    'membership_id',
    'role',
    'membership_status',
    'department',
    'joined_at',
    'notes',
    'avatar_url',
    'must_change_password',
  ] as const;

  for (const key of allowedKeys) {
    if (input[key] !== undefined) {
      profileUpdates[key] = input[key];
    }
  }

  const { data: updated, error: updateError } = await admin
    .from('profiles')
    .update(profileUpdates)
    .eq('id', id)
    .select('*')
    .single<Profile>();

  if (updateError || !updated) {
    return NextResponse.json(
      { error: updateError?.message || 'Failed to update member' },
      { status: 400 }
    );
  }

  const changes: Record<string, unknown> = {};
  if (input.role && input.role !== existing.role) {
    changes.role = { from: existing.role, to: input.role };
  }
  if (input.membership_status && input.membership_status !== existing.membership_status) {
    changes.membership_status = {
      from: existing.membership_status,
      to: input.membership_status,
    };
  }
  if (input.reset_password) {
    changes.password_reset = true;
  }

  await writeAuditLog({
    actorId: ctx.profile.id,
    action: changes.membership_status
      ? 'member.status_changed'
      : changes.role
        ? 'member.role_changed'
        : 'member.updated',
    entityType: 'profile',
    entityId: id,
    details: { membership_id: updated.membership_id, changes },
    ipAddress: getClientIp(request.headers),
  });

  return NextResponse.json({ member: updated });
}
