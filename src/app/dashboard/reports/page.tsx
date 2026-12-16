import { hasPermission, requirePagePermission } from '@/lib/auth/session';
import { getTeamSettings } from '@/lib/data/public';
import { getReportSummary } from '@/lib/reports/summary';
import { ReportsClient } from './ReportsClient';

export const dynamic = 'force-dynamic';

export default async function ReportsPage() {
  const [ctx, settings] = await Promise.all([
    requirePagePermission('can_view_reports'),
    getTeamSettings(),
  ]);
  const initialData = await getReportSummary(ctx);

  return (
    <ReportsClient
      canExport={hasPermission(ctx, 'can_export_reports')}
      settings={settings}
      initialData={initialData}
    />
  );
}
