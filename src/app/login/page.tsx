import { getTeamSettings } from '@/lib/data/public';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import { LoginClient } from './LoginClient';

export const dynamic = 'force-dynamic';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; reason?: string; error?: string }>;
}) {
  const [settings, params] = await Promise.all([getTeamSettings(), searchParams]);

  return (
    <LoginClient
      settings={settings}
      isConfigured={isSupabaseConfigured()}
      nextPath={params.next}
      reason={params.reason}
      initialError={params.error}
    />
  );
}
