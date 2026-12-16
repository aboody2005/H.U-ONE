import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getAuthContext, hasPermission } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { activitySchema } from '@/lib/validation/schemas';
import { writeAuditLog } from '@/lib/audit';
import { getClientIp } from '@/lib/utils';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!hasPermission(ctx, 'can_manage_activities')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const parsed = activitySchema.partial().safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { supervisor_ids, ...fields } = parsed.data;
  const admin = createAdminClient();

  const { data, error } = await admin
    .from('activities')
    .update(fields)
    .eq('id', id)
    .select('*')
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message || 'Failed to update activity' },
      { status: 404 }
    );
  }

  if (supervisor_ids !== undefined && ctx.profile.role === 'admin') {
    await admin.from('activity_supervisors').delete().eq('activity_id', id);
    if (supervisor_ids.length > 0) {
      await admin.from('activity_supervisors').insert(
        supervisor_ids.map((sid) => ({
          activity_id: id,
          supervisor_id: sid,
          assigned_by: ctx.profile.id,
        }))
      );
    }
  }

  await writeAuditLog({
    actorId: ctx.profile.id,
    action: 'activity.updated',
    entityType: 'activity',
    entityId: id,
    details: { title: data.title, status: data.status },
    ipAddress: getClientIp(request.headers),
  });

  revalidateTag('activities');
  return NextResponse.json({ activity: data });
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
  const { error } = await admin.from('activities').delete().eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await writeAuditLog({
    actorId: ctx.profile.id,
    action: 'activity.deleted',
    entityType: 'activity',
    entityId: id,
    ipAddress: getClientIp(request.headers),
  });

  revalidateTag('activities');
  return NextResponse.json({ ok: true });
}
