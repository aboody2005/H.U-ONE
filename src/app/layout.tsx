import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import '@fontsource/ibm-plex-sans-arabic/arabic-400.css';
import '@fontsource/ibm-plex-sans-arabic/arabic-500.css';
import '@fontsource/ibm-plex-sans-arabic/arabic-600.css';
import '@fontsource/ibm-plex-sans-arabic/arabic-700.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import './globals.css';
import { getServerLocale } from '@/lib/i18n/server';
import { getDirection } from '@/lib/i18n/config';
import { getTeamSettings } from '@/lib/data/public';
import { isValidSafeUrl } from '@/lib/utils';
import { BrandingProvider } from '@/components/providers/BrandingProvider';
import { LocaleProvider } from '@/components/providers/LocaleProvider';
import { ThemeProvider, type Theme } from '@/components/providers/ThemeProvider';
import { ToastProvider } from '@/components/providers/ToastProvider';

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getTeamSettings();

  return {
    title: {
      default: `${settings.team_name_ar} | ${settings.team_name} – Team Management System`,
      template: `%s | ${settings.short_name} – ${settings.team_name_ar}`,
    },
    description:
      settings.description_ar ||
      'الموقع الرسمي ونظام إدارة الفريق لفريق حدباء ون (H.U ONE) – إدارة الأعضاء، حضور QR، الإعلانات، والتقارير.',
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [locale, cookieStore, settings] = await Promise.all([
    getServerLocale(),
    cookies(),
    getTeamSettings(),
  ]);
  const dir = getDirection(locale);
  const themeCookie = cookieStore.get('hu_one_theme')?.value;
  const initialTheme: Theme | null =
    themeCookie === 'dark' || themeCookie === 'light' ? themeCookie : null;

  const hasCustomLogo = isValidSafeUrl(settings.logo_url);
  const parsedVersion = settings.updated_at
    ? new Date(settings.updated_at).getTime()
    : 0;
  const version = Number.isFinite(parsedVersion) && parsedVersion > 0 ? parsedVersion : 1;

  // Same-origin circular PNG favicon (works in Chrome, Edge, Safari, Firefox, iOS & Android)
  const faviconHref = hasCustomLogo
    ? `/api/favicon?v=${version}`
    : `/brand/hu-one-logo.svg?v=${version}`;
  const appleFaviconHref = hasCustomLogo
    ? `/api/favicon?size=180&v=${version}`
    : `/brand/hu-one-logo.svg?v=${version}`;

  // Expose ONLY public Supabase values at runtime (never the service role key)
  // so hosts like Netlify that separate build/runtime scopes still hydrate cleanly.
  const runtimePublicEnv = JSON.stringify({
    url: process.env['NEXT_PUBLIC_SUPABASE_URL']?.trim() || '',
    anonKey: process.env['NEXT_PUBLIC_SUPABASE_ANON_KEY']?.trim() || '',
  }).replace(/</g, '\\u003c');

  const initScript = `
    (function() {
      try {
        window.__HU_ONE_ENV__ = ${runtimePublicEnv};
        var root = document.documentElement;
        var isPrint = window.location && window.location.pathname.indexOf('/print/') === 0;
        if (isPrint) {
          root.classList.add('print-light');
          root.classList.remove('dark');
          root.style.colorScheme = 'light';
          return;
        }
        var cookieMatch = document.cookie.match(/(?:^|;\\s*)hu_one_theme=(dark|light)/);
        var saved = (cookieMatch && cookieMatch[1]) || localStorage.getItem('hu_one_theme');
        var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
        var isDark = saved === 'dark' || (!saved && prefersDark);
        root.classList.toggle('dark', isDark);
        root.style.colorScheme = isDark ? 'dark' : 'light';
      } catch (e) {}
    })();
  `;

  return (
    <html
      lang={locale}
      dir={dir}
      className={initialTheme === 'dark' ? 'dark' : undefined}
      style={initialTheme ? { colorScheme: initialTheme } : undefined}
      suppressHydrationWarning
    >
      <head>
        <link rel="icon" href={faviconHref} sizes="any" />
        <link rel="shortcut icon" href={faviconHref} />
        <link rel="apple-touch-icon" href={appleFaviconHref} />
        <script dangerouslySetInnerHTML={{ __html: initScript }} />
      </head>
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased transition-colors duration-150 dark:bg-[#060f1f] dark:text-slate-100">
        <BrandingProvider
          initial={{
            logoUrl: hasCustomLogo ? settings.logo_url : null,
            teamName: settings.team_name,
            teamNameAr: settings.team_name_ar,
            shortName: settings.short_name,
            version,
          }}
        >
          <ThemeProvider initialTheme={initialTheme}>
            <LocaleProvider initialLocale={locale}>
              <ToastProvider>{children}</ToastProvider>
            </LocaleProvider>
          </ThemeProvider>
        </BrandingProvider>
      </body>
    </html>
  );
}
