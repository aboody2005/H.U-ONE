import {
  getPublicActivities,
  getPublishedAnnouncements,
  getTeamSettings,
} from '@/lib/data/public';
import { getAuthContext } from '@/lib/auth/session';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import { PublicHomeClient } from '@/components/public/PublicHomeClient';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const [settings, announcements, activities, auth] = await Promise.all([
    getTeamSettings(),
    getPublishedAnnouncements(10),
    getPublicActivities({ limit: 6 }),
    getAuthContext(),
  ]);

  return (
    <PublicHomeClient
      settings={settings}
      announcements={announcements}
      activities={activities}
      isAuthenticated={Boolean(auth)}
      isConfigured={isSupabaseConfigured()}
    />
  );
}
