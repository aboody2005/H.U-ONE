import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getAuthContext, hasPermission } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { activitySchema } from '@/lib/validation/schemas';
import { writeAuditLog } from '@/lib/audit';
import { getClientIp } from '@/lib/utils';

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const admin = createAdminClient();
  const [{ data: activities, error }, { data: assignments }] = await Promise.all([
    admin
      .from('activities')
      .select('*')
      .order('is_featured', { ascending: false })
      .order('display_order', { ascending: true })
      .order('activity_date', { ascending: false, nullsFirst: false }),
    admin.from('activity_supervisors').select('activity_id, supervisor_id'),
  ]);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const map = new Map<string, string[]>();
  for (const row of assignments || []) {
    const list = map.get(row.activity_id) || [];
    list.push(row.supervisor_id);
    map.set(row.activity_id, list);
  }

  let list = (activities || []).map((a) => ({
    ...a,
    supervisor_ids: map.get(a.id) || [],
  }));

  // Supervisors without can_manage_activities see only their assigned activities
  if (
    ctx.profile.role === 'supervisor' &&
    !hasPermission(ctx, 'can_manage_activities')
  ) {
    const assignedOnly = list.filter((a) =>
      a.supervisor_ids.includes(ctx.profile.id)
    );
    // If none assigned yet, return empty array so assigned view is accurate
    list = assignedOnly;
  }

  return NextResponse.json({ activities: list });
}

export async function POST(request: Request) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!hasPermission(ctx, 'can_manage_activities')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const parsed = activitySchema.safeParse(body);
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
    .insert({
      ...fields,
      created_by: ctx.profile.id,
    })
    .select('*')
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message || 'Failed to create activity' },
      { status: 500 }
    );
  }

  if (supervisor_ids && supervisor_ids.length > 0 && ctx.profile.role === 'admin') {
    await admin.from('activity_supervisors').insert(
      supervisor_ids.map((sid) => ({
        activity_id: data.id,
        supervisor_id: sid,
        assigned_by: ctx.profile.id,
      }))
    );
  }

  await writeAuditLog({
    actorId: ctx.profile.id,
    action: 'activity.created',
    entityType: 'activity',
    entityId: data.id,
    details: { title: data.title, status: data.status },
    ipAddress: getClientIp(request.headers),
  });

  revalidateTag('activities');
  return NextResponse.json(
    { activity: { ...data, supervisor_ids: supervisor_ids || [] } },
    { status: 201 }
  );
}
