import { requirePageAuth } from '@/lib/auth/session';
import { getTeamSettings } from '@/lib/data/public';
import { signAvatarUrls } from '@/lib/storage/avatars';
import { DashboardShell } from '@/components/layout/DashboardShell';

export const dynamic = 'force-dynamic';

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [ctx, settings] = await Promise.all([
    requirePageAuth(),
    getTeamSettings(),
  ]);

  const signed = ctx.profile.avatar_url
    ? await signAvatarUrls([ctx.profile.avatar_url])
    : {};

  return (
    <DashboardShell
      profile={ctx.profile}
      avatarSignedUrl={
        ctx.profile.avatar_url ? signed[ctx.profile.avatar_url] ?? null : null
      }
      permissions={ctx.permissions}
      settings={settings}
    >
      {children}
    </DashboardShell>
  );
}
