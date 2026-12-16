import { requirePageAuth } from '@/lib/auth/session';
import { getTeamSettings } from '@/lib/data/public';
import { signAvatarUrls } from '@/lib/storage/avatars';
import { isSupabaseAdminConfigured } from '@/lib/supabase/env';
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

  if (!isSupabaseAdminConfigured()) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6 dark:bg-[#060f1f]">
        <div className="card max-w-lg p-8 text-center">
          <h1 className="text-lg font-bold text-slate-900">
            إعدادات الخادم غير مكتملة / Server Configuration Incomplete
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            المتغير <code dir="ltr" className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">SUPABASE_SERVICE_ROLE_KEY</code> غير مضبوط في بيئة التشغيل (Netlify / Vercel / <code dir="ltr">.env.local</code>).
          </p>
          <p className="mt-2 text-xs text-slate-500">
            أضفه في إعدادات متغيرات البيئة (Environment Variables) لنطاقات Production / Runtime / Functions ثم أعد النشر (Clear cache and deploy).
          </p>
        </div>
      </div>
    );
  }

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
