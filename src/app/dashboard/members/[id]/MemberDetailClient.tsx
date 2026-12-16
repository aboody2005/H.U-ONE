'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  CalendarCheck,
  Download,
  FileSpreadsheet,
  Mail,
  Phone,
  Building2,
  Calendar,
} from 'lucide-react';
import { useLocale } from '@/components/providers/LocaleProvider';
import {
  attendanceMethodLabels,
  attendanceStatusLabels,
  memberStatusLabels,
  roleLabels,
} from '@/lib/i18n/dictionaries';
import { formatDate, formatDateTime } from '@/lib/utils';
import { downloadTablePdf } from '@/lib/export/pdf';
import {
  Avatar,
  EmptyState,
  PageHeader,
  Skeleton,
  StatCard,
  StatusBadge,
} from '@/components/ui/primitives';
import type {
  AttendanceRecord,
  ProfileWithSignedAvatar,
  TeamSettings,
} from '@/types/database';

export function MemberDetailClient({
  memberId,
  canExport,
  settings,
}: {
  memberId: string;
  canExport: boolean;
  settings: TeamSettings;
}) {
  const { dict, locale, dir } = useLocale();
  const [member, setMember] = useState<ProfileWithSignedAvatar | null>(null);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [stats, setStats] = useState({
    attended_count: 0,
    total_sessions: 0,
    absent_count: 0,
    attendance_percentage: 0,
  });
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    fetch(`/api/members/${memberId}`)
      .then((r) => r.json())
      .then((data) => {
        setMember(data.member || null);
        setRecords(data.records || []);
        if (data.stats) setStats(data.stats);
      })
      .finally(() => setLoading(false));
  }, [memberId]);

  const BackIcon = dir === 'rtl' ? ArrowRight : ArrowLeft;

  const handleExportPdf = async () => {
    if (!member) return;
    setExporting(true);
    try {
      await downloadTablePdf({
        filename: `hu-one-member-${member.membership_id}.pdf`,
        title: `${dict.members.memberReport}: ${member.full_name}`,
        subtitle: `${member.membership_id} — ${member.email}`,
        locale,
        settings,
        stats: [
          { label: dict.members.membershipId, value: member.membership_id },
          { label: dict.reports.attendedSessions, value: stats.attended_count },
          { label: dict.reports.totalSessions, value: stats.total_sessions },
          { label: dict.attendance.attendanceRate, value: `${stats.attendance_percentage}%` },
        ],
        columns: [
          { header: '#', key: '__idx', width: '6%', align: 'center' },
          { header: dict.attendance.sessionTitle, key: 'title', width: '28%' },
          { header: dict.attendance.activityName, key: 'activity', width: '24%' },
          { header: dict.common.date, key: 'date', width: '14%', align: 'center' },
          { header: dict.common.status, key: 'status', width: '12%', align: 'center' },
          { header: dict.attendance.method, key: 'method', width: '16%' },
        ],
        rows: records.map((r) => ({
          title: r.session?.title || '—',
          activity: r.session?.activity_name || '—',
          date: formatDate(r.session?.session_date, locale),
          status: attendanceStatusLabels[locale][r.status],
          method: attendanceMethodLabels[locale][r.attendance_method],
        })),
      });
    } finally {
      setExporting(false);
    }
  };

  if (loading) return <Skeleton className="h-96 w-full rounded-xl" />;
  if (!member) {
    return (
      <div className="card p-8 text-center">
        <p className="text-sm text-slate-600">{dict.common.noData}</p>
        <Link href="/dashboard/members" className="btn-secondary mt-4">
          {dict.common.back}
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={member.full_name}
        subtitle={`${member.membership_id} · ${roleLabels[locale][member.role]}`}
        actions={
          <>
            <Link href="/dashboard/members" className="btn-ghost btn-sm">
              <BackIcon className="h-4 w-4" />
              {dict.common.back}
            </Link>
            {canExport && (
              <>
                <a
                  href={`/api/exports/excel?type=member&id=${member.id}&locale=${locale}`}
                  className="btn-secondary btn-sm"
                >
                  <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
                  {dict.common.exportExcel}
                </a>
                <button
                  type="button"
                  onClick={handleExportPdf}
                  disabled={exporting}
                  className="btn-secondary btn-sm"
                >
                  <Download className="h-4 w-4 text-brand-700" />
                  {exporting ? dict.common.exporting : dict.common.exportPdf}
                </button>
              </>
            )}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card p-6 lg:col-span-1">
          <div className="flex flex-col items-center text-center">
            <Avatar
              src={member.avatar_signed_url}
              name={member.full_name}
              size="xl"
            />
            <h2 className="mt-4 text-lg font-bold text-slate-900">
              {member.full_name}
            </h2>
            <p dir="ltr" className="mt-0.5 font-mono text-xs font-semibold text-brand-700">
              {member.membership_id}
            </p>
            <div className="mt-3 flex items-center gap-2">
              <StatusBadge tone={member.role === 'admin' ? 'navy' : member.role === 'supervisor' ? 'blue' : 'slate'}>
                {roleLabels[locale][member.role]}
              </StatusBadge>
              <StatusBadge tone={member.membership_status === 'active' ? 'green' : 'red'}>
                {memberStatusLabels[locale][member.membership_status]}
              </StatusBadge>
            </div>
          </div>

          <div className="mt-6 space-y-3 border-t border-slate-200 pt-5 text-sm">
            <div className="flex items-center gap-2.5 text-slate-700">
              <Mail className="h-4 w-4 shrink-0 text-slate-400" />
              <span dir="ltr" className="truncate">{member.email}</span>
            </div>
            <div className="flex items-center gap-2.5 text-slate-700">
              <Phone className="h-4 w-4 shrink-0 text-slate-400" />
              <span dir="ltr">{member.phone || '—'}</span>
            </div>
            <div className="flex items-center gap-2.5 text-slate-700">
              <Building2 className="h-4 w-4 shrink-0 text-slate-400" />
              <span>{member.department || '—'}</span>
            </div>
            <div className="flex items-center gap-2.5 text-slate-700">
              <Calendar className="h-4 w-4 shrink-0 text-slate-400" />
              <span>{formatDate(member.joined_at, locale)}</span>
            </div>
            {member.notes && (
              <div className="mt-4 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                <p className="mb-1 font-semibold text-slate-700">{dict.members.notes}</p>
                <p>{member.notes}</p>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-6 lg:col-span-2">
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard
              label={dict.reports.attendedSessions}
              value={stats.attended_count}
              icon={CalendarCheck}
              accent="green"
            />
            <StatCard
              label={dict.reports.totalSessions}
              value={stats.total_sessions}
              icon={Calendar}
              accent="blue"
            />
            <StatCard
              label={dict.attendance.attendanceRate}
              value={`${stats.attendance_percentage}%`}
              icon={CalendarCheck}
              accent="navy"
            />
          </div>

          <div className="card overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-4">
              <h3 className="text-sm font-bold text-slate-900">
                {dict.members.attendanceHistory}
              </h3>
            </div>
            {records.length === 0 ? (
              <div className="p-6">
                <EmptyState icon={CalendarCheck} title={dict.common.noData} />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{dict.attendance.sessionTitle}</th>
                      <th>{dict.common.date}</th>
                      <th>{dict.common.status}</th>
                      <th>{dict.attendance.attendedAt}</th>
                      <th>{dict.attendance.method}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {records.map((r) => (
                      <tr key={r.id}>
                        <td>
                          {r.session ? (
                            <Link
                              href={`/dashboard/attendance/${r.session.id}`}
                              className="font-semibold text-slate-900 hover:text-brand-700"
                            >
                              {r.session.title}
                            </Link>
                          ) : (
                            '—'
                          )}
                          <p className="text-xs text-slate-500">
                            {r.session?.activity_name}
                          </p>
                        </td>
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
        </div>
      </div>
    </div>
  );
}
