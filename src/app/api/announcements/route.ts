import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getAuthContext, hasPermission } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { announcementSchema } from '@/lib/validation/schemas';
import { writeAuditLog } from '@/lib/audit';
import { getClientIp } from '@/lib/utils';

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const canManage = hasPermission(ctx, 'can_manage_announcements');
  const admin = createAdminClient();
  let query = admin
    .from('announcements')
    .select('*, creator:profiles!announcements_created_by_fkey(id, full_name)')
    .order('is_pinned', { ascending: false })
    .order('display_order', { ascending: true })
    .order('created_at', { ascending: false });

  if (!canManage) {
    const nowIso = new Date().toISOString();
    query = query
      .eq('is_published', true)
      .or(`published_at.is.null,published_at.lte.${nowIso}`);
  }

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ announcements: data || [] });
}

export async function POST(request: Request) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!hasPermission(ctx, 'can_manage_announcements')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const parsed = announcementSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const admin = createAdminClient();
  const publishedAt = input.published_at
    ? new Date(input.published_at).toISOString()
    : input.is_published
      ? new Date().toISOString()
      : null;

  const { data, error } = await admin
    .from('announcements')
    .insert({
      ...input,
      published_at: publishedAt,
      created_by: ctx.profile.id,
    })
    .select('*')
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message || 'Failed to create announcement' },
      { status: 500 }
    );
  }

  await writeAuditLog({
    actorId: ctx.profile.id,
    action: data.is_published ? 'announcement.published' : 'announcement.created',
    entityType: 'announcement',
    entityId: data.id,
    details: { title: data.title, is_published: data.is_published, is_pinned: data.is_pinned },
    ipAddress: getClientIp(request.headers),
  });

  revalidateTag('announcements');
  return NextResponse.json({ announcement: data }, { status: 201 });
}
