import { requirePageAdmin } from '@/lib/auth/session';
import { getTeamSettings } from '@/lib/data/public';
import { SettingsClient } from './SettingsClient';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  await requirePageAdmin();
  const settings = await getTeamSettings();
  return <SettingsClient initial={settings} />;
}
