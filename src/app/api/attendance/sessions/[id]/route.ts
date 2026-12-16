import { NextResponse } from 'next/server';
import { getAuthContext, hasPermission } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { updateSessionSchema } from '@/lib/validation/schemas';
import { issueSessionToken } from '@/lib/attendance/service';
import { signAvatarUrls } from '@/lib/storage/avatars';
import { writeAuditLog } from '@/lib/audit';
import { calculatePercentage, getClientIp } from '@/lib/utils';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (
    !hasPermission(ctx, 'can_manage_attendance') &&
    !hasPermission(ctx, 'can_view_reports')
  ) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { id } = await context.params;
  const admin = createAdminClient();

  const [{ data: session, error: sessionError }, { data: records }, { data: activeMembers }] =
    await Promise.all([
      admin
        .from('attendance_sessions')
        .select(
          '*, creator:profiles!attendance_sessions_created_by_fkey(id, full_name, membership_id, role)'
        )
        .eq('id', id)
        .maybeSingle(),
      admin
        .from('attendance_records')
        .select(
          '*, member:profiles!attendance_records_member_id_fkey(id, full_name, membership_id, role, department, email, membership_status, avatar_url), registrar:profiles!attendance_records_registered_by_fkey(id, full_name, membership_id)'
        )
        .eq('session_id', id)
        .order('attended_at', { ascending: true }),
      admin
        .from('profiles')
        .select('id, full_name, membership_id, role, department, email, membership_status, avatar_url')
        .eq('membership_status', 'active')
        .order('full_name', { ascending: true }),
    ]);

  if (sessionError || !session) {
    return NextResponse.json({ error: 'Session not found' }, { status: 404 });
  }

  // Apply supervisor department scope if configured
  const allowedDepts =
    ctx.profile.role === 'supervisor' ? ctx.permissions.allowed_departments : [];
  const inScope = (dept: string | null | undefined) =>
    allowedDepts.length === 0 || Boolean(dept && allowedDepts.includes(dept));

  const scopedRecords = (records || []).filter((r) => inScope(r.member?.department));
  const scopedActive = (activeMembers || []).filter((m) => inScope(m.department));

  const presentIds = new Set(scopedRecords.map((r) => r.member_id));
  const absentMembers = scopedActive.filter((m) => !presentIds.has(m.id));

  const allAvatarPaths = [
    ...scopedRecords.map((r) => r.member?.avatar_url),
    ...absentMembers.map((m) => m.avatar_url),
  ];
  const signedAvatars = await signAvatarUrls(allAvatarPaths);

  const presentCount = scopedRecords.length;
  const totalActive = scopedActive.length;
  const absentCount = absentMembers.length;

  return NextResponse.json({
    session,
    records: scopedRecords.map((r) => ({
      ...r,
      member: r.member
        ? {
            ...r.member,
            avatar_signed_url: r.member.avatar_url
              ? signedAvatars[r.member.avatar_url] ?? null
              : null,
          }
        : null,
    })),
    absent_members: absentMembers.map((m) => ({
      ...m,
      avatar_signed_url: m.avatar_url ? signedAvatars[m.avatar_url] ?? null : null,
    })),
    stats: {
      total_active: totalActive,
      present_count: presentCount,
      absent_count: absentCount,
      late_count: scopedRecords.filter((r) => r.status === 'late').length,
      excused_count: scopedRecords.filter((r) => r.status === 'excused').length,
      attendance_percentage: calculatePercentage(presentCount, totalActive),
    },
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!hasPermission(ctx, 'can_manage_attendance')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const parsed = updateSessionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data: existing } = await admin
    .from('attendance_sessions')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ error: 'Session not found' }, { status: 404 });
  }

  const input = parsed.data;
  const updates: Record<string, unknown> = {};
  const keys = [
    'title',
    'activity_name',
    'description',
    'location',
    'session_date',
    'starts_at',
    'ends_at',
    'status',
    'qr_mode',
    'qr_refresh_seconds',
  ] as const;

  for (const k of keys) {
    if (input[k] !== undefined) updates[k] = input[k];
  }
  if (input.activity_id !== undefined) {
    updates.activity_id = input.activity_id || null;
  }
  if (input.qr_expires_at !== undefined) {
    updates.qr_expires_at = input.qr_expires_at
      ? new Date(input.qr_expires_at).toISOString()
      : null;
  }

  const { data: updated, error } = await admin
    .from('attendance_sessions')
    .update(updates)
    .eq('id', id)
    .select('*')
    .single();

  if (error || !updated) {
    return NextResponse.json(
      { error: error?.message || 'Failed to update session' },
      { status: 500 }
    );
  }

  // If QR mode switched, revoke old tokens and mint a matching new token
  if (input.qr_mode && input.qr_mode !== existing.qr_mode) {
    await issueSessionToken({
      sessionId: id,
      mode: input.qr_mode,
      actorId: ctx.profile.id,
      refreshSeconds: updated.qr_refresh_seconds,
      fixedExpiresAt: updated.qr_expires_at,
      revokeExisting: true,
    });
  }

  await writeAuditLog({
    actorId: ctx.profile.id,
    action:
      input.status && input.status !== existing.status
        ? 'session.status_changed'
        : 'session.updated',
    entityType: 'attendance_session',
    entityId: id,
    details: {
      title: updated.title,
      status_from: existing.status,
      status_to: updated.status,
      qr_mode: updated.qr_mode,
    },
    ipAddress: getClientIp(request.headers),
  });

  return NextResponse.json({ session: updated });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (ctx.profile.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { id } = await context.params;
  const admin = createAdminClient();
  const { data: existing } = await admin
    .from('attendance_sessions')
    .select('id, title, session_date')
    .eq('id', id)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ error: 'Session not found' }, { status: 404 });
  }

  const { error } = await admin.from('attendance_sessions').delete().eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await writeAuditLog({
    actorId: ctx.profile.id,
    action: 'session.deleted',
    entityType: 'attendance_session',
    entityId: id,
    details: { title: existing.title, session_date: existing.session_date },
    ipAddress: getClientIp(request.headers),
  });

  return NextResponse.json({ ok: true });
}
