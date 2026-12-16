import { NextResponse } from 'next/server';
import { getAuthContext, hasPermission } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { createSessionSchema } from '@/lib/validation/schemas';
import { issueSessionToken } from '@/lib/attendance/service';
import { writeAuditLog } from '@/lib/audit';
import { calculatePercentage, getClientIp } from '@/lib/utils';

export async function GET(request: Request) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (
    !hasPermission(ctx, 'can_manage_attendance') &&
    !hasPermission(ctx, 'can_view_reports')
  ) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const status = searchParams.get('status') || '';

  const admin = createAdminClient();
  let query = admin
    .from('attendance_sessions')
    .select(
      '*, creator:profiles!attendance_sessions_created_by_fkey(id, full_name, membership_id, role)'
    )
    .order('session_date', { ascending: false })
    .order('created_at', { ascending: false });

  if (status === 'scheduled' || status === 'active' || status === 'closed') {
    query = query.eq('status', status);
  }

  const [{ data: sessions, error }, { count: totalActive }, { data: recordCounts }] =
    await Promise.all([
      query,
      admin
        .from('profiles')
        .select('id', { count: 'exact', head: true })
        .eq('membership_status', 'active'),
      admin.from('attendance_records').select('session_id'),
    ]);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const countMap = new Map<string, number>();
  for (const row of recordCounts || []) {
    countMap.set(row.session_id, (countMap.get(row.session_id) || 0) + 1);
  }

  const activeMembers = totalActive || 0;
  const enriched = (sessions || []).map((s) => {
    const present = countMap.get(s.id) || 0;
    return {
      ...s,
      present_count: present,
      total_active_members: activeMembers,
      attendance_percentage: calculatePercentage(present, activeMembers),
    };
  });

  return NextResponse.json({ sessions: enriched, total_active_members: activeMembers });
}

export async function POST(request: Request) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!hasPermission(ctx, 'can_manage_attendance')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const parsed = createSessionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const admin = createAdminClient();

  const { data: session, error } = await admin
    .from('attendance_sessions')
    .insert({
      activity_id: input.activity_id || null,
      title: input.title,
      activity_name: input.activity_name,
      description: input.description,
      location: input.location,
      session_date: input.session_date,
      starts_at: input.starts_at,
      ends_at: input.ends_at,
      status: input.status,
      qr_mode: input.qr_mode,
      qr_refresh_seconds: input.qr_refresh_seconds,
      qr_expires_at: input.qr_expires_at
        ? new Date(input.qr_expires_at).toISOString()
        : null,
      created_by: ctx.profile.id,
    })
    .select('*')
    .single();

  if (error || !session) {
    return NextResponse.json(
      { error: error?.message || 'Failed to create attendance session' },
      { status: 500 }
    );
  }

  // Always issue an initial secure QR token when a session is created
  await issueSessionToken({
    sessionId: session.id,
    mode: session.qr_mode,
    actorId: ctx.profile.id,
    refreshSeconds: session.qr_refresh_seconds,
    fixedExpiresAt: session.qr_expires_at,
  });

  await writeAuditLog({
    actorId: ctx.profile.id,
    action: 'session.created',
    entityType: 'attendance_session',
    entityId: session.id,
    details: {
      title: session.title,
      activity_name: session.activity_name,
      session_date: session.session_date,
      qr_mode: session.qr_mode,
      status: session.status,
    },
    ipAddress: getClientIp(request.headers),
  });

  return NextResponse.json({ session }, { status: 201 });
}
