import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getAuthContext, hasPermission } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { announcementSchema } from '@/lib/validation/schemas';
import { writeAuditLog } from '@/lib/audit';
import { getClientIp } from '@/lib/utils';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!hasPermission(ctx, 'can_manage_announcements')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const parsed = announcementSchema.partial().safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const updates: Record<string, unknown> = { ...input };
  if (input.published_at !== undefined) {
    updates.published_at = input.published_at
      ? new Date(input.published_at).toISOString()
      : null;
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from('announcements')
    .update(updates)
    .eq('id', id)
    .select('*')
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message || 'Failed to update announcement' },
      { status: 404 }
    );
  }

  await writeAuditLog({
    actorId: ctx.profile.id,
    action: 'announcement.updated',
    entityType: 'announcement',
    entityId: id,
    details: { title: data.title, is_published: data.is_published, is_pinned: data.is_pinned },
    ipAddress: getClientIp(request.headers),
  });

  revalidateTag('announcements');
  return NextResponse.json({ announcement: data });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!hasPermission(ctx, 'can_manage_announcements')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { id } = await context.params;
  const admin = createAdminClient();
  const { error } = await admin.from('announcements').delete().eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await writeAuditLog({
    actorId: ctx.profile.id,
    action: 'announcement.deleted',
    entityType: 'announcement',
    entityId: id,
    ipAddress: getClientIp(request.headers),
  });

  revalidateTag('announcements');
  return NextResponse.json({ ok: true });
}
