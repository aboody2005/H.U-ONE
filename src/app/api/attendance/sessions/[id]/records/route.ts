import { NextResponse } from 'next/server';
import { getAuthContext, hasPermission } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { manualAttendanceSchema } from '@/lib/validation/schemas';
import { writeAuditLog } from '@/lib/audit';
import { getClientIp } from '@/lib/utils';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!hasPermission(ctx, 'can_edit_attendance_records')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { id: sessionId } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const parsed = manualAttendanceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const [{ data: session }, { data: member }] = await Promise.all([
    admin.from('attendance_sessions').select('id, title').eq('id', sessionId).maybeSingle(),
    admin
      .from('profiles')
      .select('id, full_name, membership_id, membership_status')
      .eq('id', parsed.data.member_id)
      .maybeSingle(),
  ]);

  if (!session) return NextResponse.json({ error: 'Session not found' }, { status: 404 });
  if (!member) return NextResponse.json({ error: 'Member not found' }, { status: 404 });

  const { data: record, error } = await admin
    .from('attendance_records')
    .insert({
      session_id: sessionId,
      member_id: member.id,
      status: parsed.data.status,
      attended_at: new Date().toISOString(),
      attendance_method: 'manual',
      registered_by: ctx.profile.id,
      note: parsed.data.note,
    })
    .select('*')
    .single();

  if (error) {
    if (error.code === '23505') {
      return NextResponse.json(
        { error: 'Member is already registered in this session.' },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  await writeAuditLog({
    actorId: ctx.profile.id,
    action: 'attendance.registered_manual',
    entityType: 'attendance_record',
    entityId: record.id,
    details: {
      session_id: sessionId,
      session_title: session.title,
      member_id: member.id,
      member_name: member.full_name,
      membership_id: member.membership_id,
      status: record.status,
      note: record.note,
    },
    ipAddress: getClientIp(request.headers),
  });

  return NextResponse.json({ record }, { status: 201 });
}
