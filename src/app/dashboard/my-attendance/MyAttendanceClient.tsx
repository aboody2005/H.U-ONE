'use client';

import React from 'react';
import Link from 'next/link';
import { CalendarCheck, Calendar, Percent, ScanLine } from 'lucide-react';
import { useLocale } from '@/components/providers/LocaleProvider';
import {
  attendanceMethodLabels,
  attendanceStatusLabels,
} from '@/lib/i18n/dictionaries';
import { formatDate, formatDateTime } from '@/lib/utils';
import {
  EmptyState,
  PageHeader,
  StatCard,
  StatusBadge,
} from '@/components/ui/primitives';
import type { AttendanceRecord } from '@/types/database';

export function MyAttendanceClient({
  records,
  stats,
}: {
  records: AttendanceRecord[];
  stats: {
    attended_count: number;
    total_sessions: number;
    absent_count: number;
    attendance_percentage: number;
  };
}) {
  const { dict, locale } = useLocale();

  return (
    <div className="space-y-6">
      <PageHeader
        title={dict.attendance.myAttendanceTitle}
        subtitle={dict.attendance.myAttendanceSubtitle}
        actions={
          <Link href="/dashboard/scanner" className="btn-primary">
            <ScanLine className="h-4 w-4" />
            {dict.dashboard.scanNow}
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label={dict.dashboard.totalAttendance}
          value={stats.attended_count}
          icon={CalendarCheck}
          accent="green"
        />
        <StatCard
          label={dict.dashboard.totalSessionsAvailable}
          value={stats.total_sessions}
          icon={Calendar}
          accent="blue"
        />
        <StatCard
          label={dict.dashboard.personalRate}
          value={`${stats.attendance_percentage}%`}
          icon={Percent}
          accent="navy"
        />
      </div>

      {records.length === 0 ? (
        <EmptyState
          icon={CalendarCheck}
          title={dict.common.noData}
          action={
            <Link href="/dashboard/scanner" className="btn-primary">
              <ScanLine className="h-4 w-4" />
              {dict.dashboard.scanNow}
            </Link>
          }
        />
      ) : (
        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>{dict.attendance.sessionTitle}</th>
                <th>{dict.attendance.activityName}</th>
                <th>{dict.common.date}</th>
                <th>{dict.common.status}</th>
                <th>{dict.attendance.attendedAt}</th>
                <th>{dict.attendance.method}</th>
              </tr>
            </thead>
            <tbody>
              {records.map((r) => (
                <tr key={r.id}>
                  <td className="font-semibold text-slate-900">
                    {r.session?.title || '—'}
                  </td>
                  <td className="text-slate-600">{r.session?.activity_name || '—'}</td>
                  <td className="whitespace-nowrap text-xs text-slate-600 tabular-nums">
                    {formatDate(r.session?.session_date, locale)}
                  </td>
                  <td>
                    <StatusBadge
                      tone={
                        r.status === 'present'
                          ? 'green'
                          : r.status === 'late'
                            ? 'amber'
                            : 'blue'
                      }
                    >
                      {attendanceStatusLabels[locale][r.status]}
                    </StatusBadge>
                  </td>
                  <td className="whitespace-nowrap text-xs text-slate-500 tabular-nums">
                    {formatDateTime(r.attended_at, locale)}
                  </td>
                  <td className="text-xs text-slate-600">
                    {attendanceMethodLabels[locale][r.attendance_method]}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
