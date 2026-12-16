'use client';

import React, { useEffect } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { useLocale } from '@/components/providers/LocaleProvider';

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { dict, locale } = useLocale();

  useEffect(() => {
    console.error('[dashboard error]', error);
  }, [error]);

  return (
    <div className="card mx-auto my-12 max-w-md p-8 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
        <AlertTriangle className="h-6 w-6" />
      </div>
      <h2 className="mt-4 text-lg font-bold text-slate-900">
        {dict.common.errorGeneric}
      </h2>
      <p className="mt-2 text-xs leading-relaxed text-slate-500">
        {error.digest
          ? locale === 'ar'
            ? `Ref: ${error.digest} — تحقق من إعدادات متغيرات البيئة على الخادم في Netlify / Vercel ثم أعد النشر.`
            : `Ref: ${error.digest} — Check your server environment variables in Netlify / Vercel and redeploy.`
          : error.message}
      </p>
      <button type="button" onClick={reset} className="btn-primary mt-6">
        <RefreshCw className="h-4 w-4" />
        {dict.common.refresh}
      </button>
    </div>
  );
}
