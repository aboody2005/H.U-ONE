import { redirect } from 'next/navigation';
import { getAuthContext } from '@/lib/auth/session';
import { getTeamSettings } from '@/lib/data/public';
import { ExternalScanClient } from './ExternalScanClient';

export const dynamic = 'force-dynamic';

export default async function ExternalScanPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const ctx = await getAuthContext();

  if (!ctx) {
    redirect(
      `/login?next=${encodeURIComponent(`/attendance/scan/${token}`)}&reason=attendance_login`
    );
  }

  if (ctx.profile.membership_status !== 'active') {
    redirect('/account-inactive');
  }

  const settings = await getTeamSettings();

  return (
    <ExternalScanClient
      token={decodeURIComponent(token)}
      memberName={ctx.profile.full_name}
      membershipId={ctx.profile.membership_id}
      settings={settings}
    />
  );
}
