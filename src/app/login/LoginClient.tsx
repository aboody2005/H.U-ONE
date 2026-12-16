'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Lock,
  Mail,
  Eye,
  EyeOff,
  AlertCircle,
  QrCode,
  ShieldCheck,
  ArrowRight,
  ArrowLeft,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { sanitizeRedirectPath } from '@/lib/utils';
import { useLocale } from '@/components/providers/LocaleProvider';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { LanguageSwitcher, ThemeToggle } from '@/components/ui/primitives';
import type { TeamSettings } from '@/types/database';

export function LoginClient({
  settings,
  isConfigured,
  nextPath,
  reason,
  initialError,
}: {
  settings: TeamSettings;
  isConfigured: boolean;
  nextPath?: string;
  reason?: string;
  initialError?: string;
}) {
  const { dict, dir } = useLocale();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(
    !isConfigured || initialError === 'not_configured'
      ? dict.auth.notConfiguredError
      : initialError === 'auth_callback_failed'
        ? dir === 'rtl'
          ? 'انتهت صلاحية رابط التحقق أو أن رابط العودة (/auth/callback) غير مضاف في إعدادات Supabase.'
          : 'Verification link expired or /auth/callback is missing from Supabase Redirect URLs.'
        : null
  );

  const safeNext = sanitizeRedirectPath(nextPath, '/dashboard');
  const BackIcon = dir === 'rtl' ? ArrowRight : ArrowLeft;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isConfigured) {
      setError(dict.auth.notConfiguredError);
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const supabase = createClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });

      if (signInError) {
        setError(dict.auth.invalidCredentials);
        setLoading(false);
        return;
      }

      if (!rememberMe && typeof window !== 'undefined') {
        sessionStorage.setItem('hu_one_session_only', '1');
      } else if (typeof window !== 'undefined') {
        sessionStorage.removeItem('hu_one_session_only');
      }

      // Full navigation ensures fresh server middleware & cookies for attendance redirects
      router.push(safeNext);
      router.refresh();
    } catch (err) {
      console.error('[login]', err);
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('NEXT_PUBLIC_SUPABASE')) {
        setError(
          dir === 'rtl'
            ? 'يرجى التأكد من إضافة متغيرات NEXT_PUBLIC_SUPABASE_URL و NEXT_PUBLIC_SUPABASE_ANON_KEY في إعدادات Netlify / Vercel (مع تفعيل Builds و Runtime) ثم إعادة النشر.'
            : 'Please set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in Netlify / Vercel (Builds & Runtime scopes) and redeploy.'
        );
      } else {
        setError(msg || dict.common.errorGeneric);
      }
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 lg:flex-row">
      {/* Brand Side Panel */}
      <div className="relative flex flex-col justify-between bg-brand-950 px-8 py-8 text-white lg:w-[44%] lg:px-14 lg:py-12">
        <div className="flex items-center justify-between">
          <Link href="/">
            <BrandLogo
              logoUrl={settings.logo_url}
              teamName={settings.team_name}
              teamNameAr={settings.team_name_ar}
              size="md"
              inverted
            />
          </Link>
          <div className="flex items-center gap-2 lg:hidden">
            <ThemeToggle variant="dark" />
            <LanguageSwitcher variant="dark" />
          </div>
        </div>

        <div className="my-10 max-w-md lg:my-0">
          <div className="inline-flex items-center gap-2 rounded-full border border-brand-400/30 bg-brand-900/80 px-3 py-1 text-xs font-medium text-brand-200">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>{dict.common.memberPortal}</span>
          </div>
          <h1 className="mt-5 text-2xl font-bold leading-snug tracking-tight sm:text-3xl">
            {dir === 'rtl' ? settings.team_name_ar : settings.team_name}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-300">
            {dir === 'rtl' ? settings.tagline_ar : settings.tagline}
          </p>
          <div className="mt-8 hidden space-y-3 border-t border-white/10 pt-6 text-xs text-slate-300 lg:block">
            <p className="flex items-center gap-2.5">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-400" />
              {dict.auth.noPublicSignup}
            </p>
            <p className="flex items-center gap-2.5">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-400" />
              {dict.attendance.externalScanHint}
            </p>
          </div>
        </div>

        <div className="hidden items-center justify-between text-xs text-slate-400 lg:flex">
          <span>
            {dir === 'rtl'
              ? settings.homepage_config.copyright_ar
              : settings.homepage_config.copyright_en}
          </span>
        </div>
      </div>

      {/* Form Panel */}
      <div className="flex flex-1 flex-col justify-center px-6 py-10 sm:px-12 lg:px-16">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 flex items-center justify-between">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 transition hover:text-brand-700"
            >
              <BackIcon className="h-3.5 w-3.5" />
              {dict.common.publicWebsite}
            </Link>
            <div className="hidden items-center gap-2 lg:flex">
              <ThemeToggle />
              <LanguageSwitcher />
            </div>
          </div>

          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            {dict.auth.loginTitle}
          </h2>
          <p className="mt-2 text-sm text-slate-600">{dict.auth.loginSubtitle}</p>

          {(reason === 'attendance_login' ||
            safeNext.startsWith('/attendance/scan/')) && (
            <div className="mt-5 flex items-start gap-3 rounded-xl border border-brand-200 bg-brand-50 p-3.5 text-sm text-brand-900">
              <QrCode className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" />
              <p className="leading-snug">{dict.auth.attendanceRedirectNotice}</p>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            <div>
              <label htmlFor="email" className="input-label">
                {dict.auth.email}
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  dir="ltr"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="input-field ps-10 text-start"
                  placeholder="member@hu-one.org"
                />
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="password" className="text-sm font-medium text-slate-700">
                  {dict.auth.password}
                </label>
                <Link
                  href="/forgot-password"
                  className="text-xs font-medium text-brand-600 hover:text-brand-700"
                >
                  {dict.auth.forgotPassword}
                </Link>
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  dir="ltr"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input-field pe-10 ps-10 text-start"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute end-3 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-600">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-600"
              />
              <span>{dict.auth.rememberMe}</span>
            </label>

            <button
              type="submit"
              disabled={loading || !isConfigured}
              className="btn-primary w-full py-2.5 text-sm font-semibold"
            >
              {loading ? dict.auth.signingIn : dict.auth.signIn}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-slate-500">
            {dict.auth.noPublicSignup}
          </p>
        </div>
      </div>
    </div>
  );
}
