import { hasPermission, requirePageAuth } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { ActivitiesClient } from './ActivitiesClient';
import type { Activity } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function ActivitiesPage() {
  const ctx = await requirePageAuth();
  const isAdmin = ctx.profile.role === 'admin';
  const canManage = hasPermission(ctx, 'can_manage_activities');
  const admin = createAdminClient();

  const [{ data: activities }, { data: assignments }, supRes] = await Promise.all([
    admin
      .from('activities')
      .select('*')
      .order('is_featured', { ascending: false })
      .order('display_order', { ascending: true })
      .order('activity_date', { ascending: false, nullsFirst: false }),
    admin.from('activity_supervisors').select('activity_id, supervisor_id'),
    isAdmin
      ? admin
          .from('profiles')
          .select('id, full_name, membership_id')
          .eq('role', 'supervisor')
          .eq('membership_status', 'active')
          .order('full_name')
      : Promise.resolve({ data: [] as Array<{ id: string; full_name: string; membership_id: string }> }),
  ]);

  const map = new Map<string, string[]>();
  for (const row of assignments || []) {
    const list = map.get(row.activity_id) || [];
    list.push(row.supervisor_id);
    map.set(row.activity_id, list);
  }

  let initialItems = (activities || []).map((a) => ({
    ...(a as Activity),
    supervisor_ids: map.get(a.id) || [],
  }));

  if (ctx.profile.role === 'supervisor' && !canManage) {
    initialItems = initialItems.filter((a) =>
      a.supervisor_ids.includes(ctx.profile.id)
    );
  }

  return (
    <ActivitiesClient
      isAdmin={isAdmin}
      canManage={canManage}
      supervisors={supRes.data || []}
      initialItems={initialItems}
    />
  );
}
