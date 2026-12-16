import { requirePageAuth } from '@/lib/auth/session';
import { signAvatarUrls } from '@/lib/storage/avatars';
import { ProfileClient } from './ProfileClient';

export const dynamic = 'force-dynamic';

export default async function ProfilePage() {
  const ctx = await requirePageAuth();
  const signed = ctx.profile.avatar_url
    ? await signAvatarUrls([ctx.profile.avatar_url])
    : {};

  return (
    <ProfileClient
      profile={ctx.profile}
      initialAvatarSignedUrl={
        ctx.profile.avatar_url ? signed[ctx.profile.avatar_url] ?? null : null
      }
    />
  );
}
