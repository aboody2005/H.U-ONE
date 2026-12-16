import { hasPermission, requirePagePermission } from '@/lib/auth/session';
import { getTeamSettings } from '@/lib/data/public';
import { createAdminClient } from '@/lib/supabase/admin';
import { signAvatarUrls } from '@/lib/storage/avatars';
import { MembersClient } from './MembersClient';
import type { Profile, ProfileWithSignedAvatar } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function MembersPage() {
  const [ctx, settings] = await Promise.all([
    requirePagePermission('can_view_members'),
    getTeamSettings(),
  ]);

  const admin = createAdminClient();
  let query = admin
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: false });

  if (
    ctx.profile.role === 'supervisor' &&
    ctx.permissions.allowed_departments.length > 0
  ) {
    query = query.in('department', ctx.permissions.allowed_departments);
  }

  const { data } = await query;
  const rows = (data || []) as Profile[];
  const signedMap = await signAvatarUrls(rows.map((r) => r.avatar_url));
  const isAdmin = ctx.profile.role === 'admin';

  const initialMembers: ProfileWithSignedAvatar[] = rows.map((m) => ({
    ...m,
    notes: isAdmin ? m.notes : null,
    avatar_signed_url: m.avatar_url ? signedMap[m.avatar_url] ?? null : null,
  }));

  return (
    <MembersClient
      isAdmin={isAdmin}
      canExport={hasPermission(ctx, 'can_export_reports')}
      currentUserId={ctx.profile.id}
      settings={settings}
      initialMembers={initialMembers}
    />
  );
}
