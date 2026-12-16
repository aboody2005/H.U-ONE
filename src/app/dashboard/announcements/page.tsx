import { hasPermission, requirePageAuth } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { AnnouncementsClient } from './AnnouncementsClient';
import type { Announcement } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function AnnouncementsPage() {
  const ctx = await requirePageAuth();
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

  const { data } = await query;

  return (
    <AnnouncementsClient
      canManage={canManage}
      initialItems={(data || []) as Announcement[]}
    />
  );
}
