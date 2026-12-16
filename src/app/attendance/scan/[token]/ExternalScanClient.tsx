'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Loader2,
  Calendar,
  MapPin,
  LayoutDashboard,
  CalendarCheck,
} from 'lucide-react';
import { useLocale } from '@/components/providers/LocaleProvider';
import { attendanceCodeMessages } from '@/lib/i18n/dictionaries';
import { formatDate, formatDateTime } from '@/lib/utils';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { LanguageSwitcher, ThemeToggle } from '@/components/ui/primitives';
import type { AttendanceRegistrationResult, TeamSettings } from '@/types/database';

export function ExternalScanClient({
  token,
  memberName,
  membershipId,
  settings,
}: {
  token: string;
  memberName: string;
  membershipId: string;
  settings: TeamSettings;
}) {
  const { dict, locale } = useLocale();
  const [result, setResult] = useState<AttendanceRegistrationResult | null>(null);
  const triggeredRef = useRef(false);

  useEffect(() => {
    if (triggeredRef.current) return;
    triggeredRef.current = true;

    fetch('/api/attendance/scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, method: 'qr_external' }),
    })
      .then((res) => res.json())
      .then((data: AttendanceRegistrationResult) => setResult(data))
      .catch(() => setResult({ code: 'SERVER_ERROR' }));
  }, [token]);

  const msg = result ? attendanceCodeMessages[locale][result.code] : null;

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-between">
          <Link href="/">
            <BrandLogo
              logoUrl={settings.logo_url}
              teamName={settings.team_name}
              teamNameAr={settings.team_name_ar}
              size="sm"
            />
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <LanguageSwitcher />
          </div>
        </div>

        <div className="card p-6 sm:p-8 text-center">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
            <span>{memberName}</span>
            <span className="text-slate-400">·</span>
            <span dir="ltr" className="font-mono font-semibold">
              {membershipId}
            </span>
          </div>

          {!result || !msg ? (
            <div className="py-10">
              <Loader2 className="mx-auto h-10 w-10 animate-spin text-brand-600" />
              <p className="mt-4 text-sm font-medium text-slate-700">
                {dict.attendance.verifying}
              </p>
            </div>
          ) : (
            <div>
              <div
                className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full ${
                  result.code === 'REGISTERED'
                    ? 'bg-emerald-50 text-emerald-600'
                    : result.code === 'ALREADY_REGISTERED'
                      ? 'bg-brand-50 text-brand-600'
                      : 'bg-red-50 text-red-600'
                }`}
              >
                {result.code === 'REGISTERED' ? (
                  <CheckCircle2 className="h-9 w-9" />
                ) : result.code === 'ALREADY_REGISTERED' ? (
                  <AlertTriangle className="h-9 w-9" />
                ) : (
                  <XCircle className="h-9 w-9" />
                )}
              </div>

              <h1 className="mt-4 text-xl font-bold text-slate-900">{msg.title}</h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                {msg.description}
              </p>

              {result.session && (
                <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4 text-start text-sm">
                  <p className="font-bold text-slate-900">{result.session.title}</p>
                  <p className="text-xs text-brand-700">
                    {result.session.activity_name}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      {formatDate(result.session.session_date, locale)}
                    </span>
                    {result.session.location && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" />
                        {result.session.location}
                      </span>
                    )}
                  </div>
                  {result.record?.attended_at && (
                    <p className="mt-2 border-t border-slate-200 pt-2 text-xs text-slate-500 tabular-nums">
                      {dict.attendance.attendedAt}:{' '}
                      {formatDateTime(result.record.attended_at, locale)}
                    </p>
                  )}
                </div>
              )}

              <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
                <Link href="/dashboard/my-attendance" className="btn-primary flex-1">
                  <CalendarCheck className="h-4 w-4" />
                  {dict.nav.myAttendance}
                </Link>
                <Link href="/dashboard" className="btn-secondary flex-1">
                  <LayoutDashboard className="h-4 w-4" />
                  {dict.common.dashboard}
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
