import { hasPermission, requirePagePermission } from '@/lib/auth/session';
import { getTeamSettings } from '@/lib/data/public';
import { MemberDetailClient } from './MemberDetailClient';

export const dynamic = 'force-dynamic';

export default async function MemberDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [{ id }, ctx, settings] = await Promise.all([
    params,
    requirePagePermission('can_view_members'),
    getTeamSettings(),
  ]);

  return (
    <MemberDetailClient
      memberId={id}
      canExport={hasPermission(ctx, 'can_export_reports')}
      settings={settings}
    />
  );
}
