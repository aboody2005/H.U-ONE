'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Mail, CheckCircle2, AlertCircle } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useLocale } from '@/components/providers/LocaleProvider';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { LanguageSwitcher, ThemeToggle } from '@/components/ui/primitives';

export default function ForgotPasswordPage() {
  const { dict } = useLocale();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const supabase = createClient();
      const redirectTo = `${window.location.origin}/auth/callback?type=recovery&next=/reset-password`;
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        email.trim().toLowerCase(),
        { redirectTo }
      );
      if (resetError) {
        // Avoid user enumeration; only surface obvious client misconfiguration
        console.error(resetError.message);
      }
      setSent(true);
    } catch {
      setError(dict.common.errorGeneric);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-between">
          <Link href="/">
            <BrandLogo size="sm" />
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <LanguageSwitcher />
          </div>
        </div>
        <div className="card p-6 sm:p-8">
          <h1 className="text-xl font-bold text-slate-900">{dict.auth.forgotTitle}</h1>
          <p className="mt-1.5 text-sm text-slate-600">{dict.auth.forgotSubtitle}</p>

          {sent ? (
            <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                <p>{dict.auth.resetSent}</p>
              </div>
              <Link href="/login" className="btn-primary mt-5 w-full">
                {dict.auth.backToLogin}
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {error && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}
              <div>
                <label htmlFor="email" className="input-label">
                  {dict.auth.email}
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="email"
                    type="email"
                    required
                    dir="ltr"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="input-field ps-10"
                    placeholder="member@hu-one.org"
                  />
                </div>
              </div>
              <button type="submit" disabled={loading} className="btn-primary w-full">
                {loading ? dict.auth.sending : dict.auth.sendResetLink}
              </button>
              <Link href="/login" className="btn-ghost w-full">
                {dict.auth.backToLogin}
              </Link>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
