import { NextResponse } from 'next/server';
import { getAuthContext, hasPermission } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  deleteAttendanceRecordSchema,
  updateAttendanceRecordSchema,
} from '@/lib/validation/schemas';
import { writeAuditLog } from '@/lib/audit';
import { getClientIp } from '@/lib/utils';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ recordId: string }> }
) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!hasPermission(ctx, 'can_edit_attendance_records')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { recordId } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const parsed = updateAttendanceRecordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data: existing } = await admin
    .from('attendance_records')
    .select('id, session_id, member_id, status, note')
    .eq('id', recordId)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ error: 'Record not found' }, { status: 404 });
  }

  const { data: updated, error } = await admin
    .from('attendance_records')
    .update({
      status: parsed.data.status,
      note: parsed.data.note,
    })
    .eq('id', recordId)
    .select('*')
    .single();

  if (error || !updated) {
    return NextResponse.json(
      { error: error?.message || 'Failed to update record' },
      { status: 500 }
    );
  }

  await writeAuditLog({
    actorId: ctx.profile.id,
    action: 'attendance.updated',
    entityType: 'attendance_record',
    entityId: recordId,
    details: {
      session_id: existing.session_id,
      member_id: existing.member_id,
      status_from: existing.status,
      status_to: updated.status,
      note: updated.note,
    },
    ipAddress: getClientIp(request.headers),
  });

  return NextResponse.json({ record: updated });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ recordId: string }> }
) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!hasPermission(ctx, 'can_edit_attendance_records')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { recordId } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Deletion reason is required' }, { status: 400 });
  }

  const parsed = deleteAttendanceRecordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'A deletion reason of at least 3 characters is required.' },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data: existing } = await admin
    .from('attendance_records')
    .select(
      'id, session_id, member_id, status, attendance_method, member:profiles!attendance_records_member_id_fkey(full_name, membership_id)'
    )
    .eq('id', recordId)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ error: 'Record not found' }, { status: 404 });
  }

  const { error } = await admin
    .from('attendance_records')
    .delete()
    .eq('id', recordId);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await writeAuditLog({
    actorId: ctx.profile.id,
    action: 'attendance.deleted',
    entityType: 'attendance_record',
    entityId: recordId,
    details: {
      session_id: existing.session_id,
      member_id: existing.member_id,
      member: existing.member,
      previous_status: existing.status,
      reason: parsed.data.reason,
    },
    ipAddress: getClientIp(request.headers),
  });

  return NextResponse.json({ ok: true });
}
