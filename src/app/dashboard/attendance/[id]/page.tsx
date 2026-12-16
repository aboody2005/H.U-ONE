import { redirect } from 'next/navigation';
import { hasPermission, requirePageAuth } from '@/lib/auth/session';
import { getTeamSettings } from '@/lib/data/public';
import { SessionDetailClient } from './SessionDetailClient';

export const dynamic = 'force-dynamic';

export default async function SessionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [{ id }, ctx, settings] = await Promise.all([
    params,
    requirePageAuth(),
    getTeamSettings(),
  ]);

  if (
    !hasPermission(ctx, 'can_manage_attendance') &&
    !hasPermission(ctx, 'can_view_reports')
  ) {
    redirect('/dashboard');
  }

  return (
    <SessionDetailClient
      sessionId={id}
      isAdmin={ctx.profile.role === 'admin'}
      canManage={hasPermission(ctx, 'can_manage_attendance')}
      canEditRecords={hasPermission(ctx, 'can_edit_attendance_records')}
      canExport={hasPermission(ctx, 'can_export_reports')}
      settings={settings}
    />
  );
}
