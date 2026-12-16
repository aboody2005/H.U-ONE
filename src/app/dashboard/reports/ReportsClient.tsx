'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  FileSpreadsheet,
  Download,
  Calendar,
  Users,
  CheckCircle2,
  Percent,
  Printer,
  FileBarChart2,
} from 'lucide-react';
import { useLocale } from '@/components/providers/LocaleProvider';
import { useToast } from '@/components/providers/ToastProvider';
import {
  attendanceMethodLabels,
  attendanceStatusLabels,
  memberStatusLabels,
  roleLabels,
  sessionStatusLabels,
} from '@/lib/i18n/dictionaries';
import { formatDate, formatDateTime } from '@/lib/utils';
import { downloadTablePdf } from '@/lib/export/pdf';
import {
  EmptyState,
  PageHeader,
  Skeleton,
  StatCard,
  StatusBadge,
} from '@/components/ui/primitives';
import type {
  AttendanceMethod,
  AttendanceStatus,
  SessionStatus,
  TeamSettings,
  UserRole,
} from '@/types/database';

interface SummaryResponse {
  overview: {
    total_sessions: number;
    total_check_ins: number;
    active_members: number;
    total_members: number;
    average_attendance_rate: number;
  };
  sessions: Array<{
    id: string;
    title: string;
    activity_name: string;
    session_date: string;
    status: SessionStatus;
    present_count: number;
    absent_count: number;
    total_active: number;
    attendance_percentage: number;
  }>;
  members: Array<{
    id: string;
    full_name: string;
    membership_id: string;
    email: string;
    role: UserRole;
    department: string | null;
    attended_count: number;
    absent_count: number;
    total_sessions: number;
    attendance_percentage: number;
  }>;
}

export function ReportsClient({
  canExport,
  settings,
  initialData,
}: {
  canExport: boolean;
  settings: TeamSettings;
  initialData?: SummaryResponse;
}) {
  const { dict, locale } = useLocale();
  const toast = useToast();

  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [data, setData] = useState<SummaryResponse | null>(initialData ?? null);
  const [loading, setLoading] = useState(initialData === undefined);
  const rangeKey = `${from}|${to}`;
  const lastRangeRef = useRef<string | null>(
    initialData !== undefined ? '|' : null
  );
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (from) params.set('from', from);
      if (to) params.set('to', to);
      const res = await fetch(`/api/reports/summary?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setData(json);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : dict.common.errorGeneric);
    } finally {
      setLoading(false);
    }
  }, [from, to, toast, dict.common.errorGeneric]);

  useEffect(() => {
    if (lastRangeRef.current === rangeKey) return;
    lastRangeRef.current = rangeKey;
    loadSummary();
  }, [rangeKey, loadSummary]);

  const exportOverallPdf = async () => {
    if (!data) return;
    setBusyKey('overall');
    try {
      await downloadTablePdf({
        filename: `hu-one-overall-${new Date().toISOString().slice(0, 10)}.pdf`,
        title: dict.reports.overallReport,
        subtitle: from || to ? `${from || '...'} — ${to || '...'}` : undefined,
        locale,
        settings,
        stats: [
          { label: dict.reports.totalSessions, value: data.overview.total_sessions },
          { label: dict.reports.activeMembers, value: data.overview.active_members },
          { label: dict.reports.totalCheckIns, value: data.overview.total_check_ins },
          { label: dict.reports.averageRate, value: `${data.overview.average_attendance_rate}%` },
        ],
        columns: [
          { header: '#', key: '__idx', width: '6%', align: 'center' },
          { header: dict.members.membershipId, key: 'membership_id', width: '14%', align: 'center' },
          { header: dict.members.fullName, key: 'full_name', width: '28%' },
          { header: dict.members.department, key: 'department', width: '16%' },
          { header: dict.reports.attendedSessions, key: 'attended', width: '12%', align: 'center' },
          { header: dict.reports.missedSessions, key: 'absent', width: '12%', align: 'center' },
          { header: dict.attendance.attendanceRate, key: 'rate', width: '12%', align: 'center' },
        ],
        rows: data.members.map((m) => ({
          membership_id: m.membership_id,
          full_name: m.full_name,
          department: m.department || '—',
          attended: m.attended_count,
          absent: m.absent_count,
          rate: `${m.attendance_percentage}%`,
        })),
      });
    } finally {
      setBusyKey(null);
    }
  };

  const exportMembersPdf = async () => {
    setBusyKey('members');
    try {
      const res = await fetch('/api/members');
      const json = await res.json();
      const list = json.members || [];
      await downloadTablePdf({
        filename: `hu-one-members-${new Date().toISOString().slice(0, 10)}.pdf`,
        title: dict.reports.memberListReport,
        locale,
        settings,
        stats: [
          { label: dict.members.totalMembers, value: list.length },
          {
            label: dict.members.activeMembers,
            value: list.filter((m: { membership_status: string }) => m.membership_status === 'active').length,
          },
        ],
        columns: [
          { header: '#', key: '__idx', width: '5%', align: 'center' },
          { header: dict.members.membershipId, key: 'membership_id', width: '14%', align: 'center' },
          { header: dict.members.fullName, key: 'full_name', width: '25%' },
          { header: dict.members.email, key: 'email', width: '25%' },
          { header: dict.members.role, key: 'role', width: '11%', align: 'center' },
          { header: dict.members.status, key: 'status', width: '10%', align: 'center' },
          { header: dict.members.department, key: 'department', width: '10%' },
        ],
        rows: list.map(
          (m: {
            membership_id: string;
            full_name: string;
            email: string;
            role: UserRole;
            membership_status: 'active' | 'inactive';
            department: string | null;
          }) => ({
            membership_id: m.membership_id,
            full_name: m.full_name,
            email: m.email,
            role: roleLabels[locale][m.role],
            status: memberStatusLabels[locale][m.membership_status],
            department: m.department || '—',
          })
        ),
      });
    } finally {
      setBusyKey(null);
    }
  };

  const exportSessionPdf = async () => {
    if (!selectedSessionId) return;
    setBusyKey('session');
    try {
      const res = await fetch(`/api/attendance/sessions/${selectedSessionId}`);
      const json = await res.json();
      if (!res.ok || !json.session) throw new Error(json.error);
      const s = json.session;
      const rows = [
        ...(json.records || []).map(
          (r: {
            status: AttendanceStatus;
            attended_at: string;
            attendance_method: AttendanceMethod;
            member?: { membership_id: string; full_name: string; role: UserRole };
          }) => ({
            membership_id: r.member?.membership_id || '—',
            full_name: r.member?.full_name || '—',
            role: r.member ? roleLabels[locale][r.member.role] : '—',
            status: attendanceStatusLabels[locale][r.status],
            attended_at: formatDateTime(r.attended_at, locale),
            method: attendanceMethodLabels[locale][r.attendance_method],
          })
        ),
        ...(json.absent_members || []).map(
          (m: { membership_id: string; full_name: string; role: UserRole }) => ({
            membership_id: m.membership_id,
            full_name: m.full_name,
            role: roleLabels[locale][m.role],
            status: attendanceStatusLabels[locale].absent,
            attended_at: '—',
            method: '—',
          })
        ),
      ];
      await downloadTablePdf({
        filename: `hu-one-session-${s.session_date}.pdf`,
        title: `${dict.reports.sessionReport}: ${s.title}`,
        subtitle: `${s.activity_name} — ${formatDate(s.session_date, locale)}`,
        locale,
        settings,
        stats: [
          { label: dict.attendance.totalActive, value: json.stats.total_active },
          { label: dict.attendance.presentCount, value: json.stats.present_count },
          { label: dict.attendance.absentCount, value: json.stats.absent_count },
          { label: dict.attendance.attendanceRate, value: `${json.stats.attendance_percentage}%` },
        ],
        columns: [
          { header: '#', key: '__idx', width: '5%', align: 'center' },
          { header: dict.members.membershipId, key: 'membership_id', width: '14%', align: 'center' },
          { header: dict.members.fullName, key: 'full_name', width: '26%' },
          { header: dict.members.role, key: 'role', width: '12%', align: 'center' },
          { header: dict.common.status, key: 'status', width: '11%', align: 'center' },
          { header: dict.attendance.attendedAt, key: 'attended_at', width: '18%' },
          { header: dict.attendance.method, key: 'method', width: '14%' },
        ],
        rows,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : dict.common.errorGeneric);
    } finally {
      setBusyKey(null);
    }
  };

  const exportIndividualPdf = async () => {
    if (!selectedMemberId) return;
    setBusyKey('member');
    try {
      const res = await fetch(`/api/members/${selectedMemberId}`);
      const json = await res.json();
      if (!res.ok || !json.member) throw new Error(json.error);
      const m = json.member;
      await downloadTablePdf({
        filename: `hu-one-member-${m.membership_id}.pdf`,
        title: `${dict.reports.individualReport}: ${m.full_name}`,
        subtitle: `${m.membership_id} — ${m.email}`,
        locale,
        settings,
        stats: [
          { label: dict.members.membershipId, value: m.membership_id },
          { label: dict.reports.attendedSessions, value: json.stats.attended_count },
          { label: dict.reports.totalSessions, value: json.stats.total_sessions },
          { label: dict.attendance.attendanceRate, value: `${json.stats.attendance_percentage}%` },
        ],
        columns: [
          { header: '#', key: '__idx', width: '6%', align: 'center' },
          { header: dict.attendance.sessionTitle, key: 'title', width: '30%' },
          { header: dict.attendance.activityName, key: 'activity', width: '24%' },
          { header: dict.common.date, key: 'date', width: '14%', align: 'center' },
          { header: dict.common.status, key: 'status', width: '12%', align: 'center' },
          { header: dict.attendance.method, key: 'method', width: '14%' },
        ],
        rows: (json.records || []).map(
          (r: {
            status: AttendanceStatus;
            attendance_method: AttendanceMethod;
            session?: { title: string; activity_name: string; session_date: string };
          }) => ({
            title: r.session?.title || '—',
            activity: r.session?.activity_name || '—',
            date: formatDate(r.session?.session_date, locale),
            status: attendanceStatusLabels[locale][r.status],
            method: attendanceMethodLabels[locale][r.attendance_method],
          })
        ),
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : dict.common.errorGeneric);
    } finally {
      setBusyKey(null);
    }
  };

  const rangeQuery = `&locale=${locale}${from ? `&from=${from}` : ''}${to ? `&to=${to}` : ''}`;

  return (
    <div className="space-y-6">
      <PageHeader title={dict.reports.title} subtitle={dict.reports.subtitle} />

      {/* Date Range */}
      <div className="card flex flex-wrap items-end gap-4 p-4">
        <div>
          <label className="input-label text-xs">{dict.reports.dateFrom}</label>
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="input-field py-2"
          />
        </div>
        <div>
          <label className="input-label text-xs">{dict.reports.dateTo}</label>
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="input-field py-2"
          />
        </div>
        {(from || to) && (
          <button
            type="button"
            onClick={() => {
              setFrom('');
              setTo('');
            }}
            className="btn-ghost btn-sm"
          >
            {dict.common.all}
          </button>
        )}
      </div>

      {/* KPIs */}
      {loading || !data ? (
        <Skeleton className="h-32 w-full rounded-xl" />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label={dict.reports.totalSessions}
              value={data.overview.total_sessions}
              icon={Calendar}
              accent="navy"
            />
            <StatCard
              label={dict.reports.activeMembers}
              value={data.overview.active_members}
              icon={Users}
              accent="blue"
            />
            <StatCard
              label={dict.reports.totalCheckIns}
              value={data.overview.total_check_ins}
              icon={CheckCircle2}
              accent="green"
            />
            <StatCard
              label={dict.reports.averageRate}
              value={`${data.overview.average_attendance_rate}%`}
              icon={Percent}
              accent="amber"
            />
          </div>

          {/* Export Hub */}
          {canExport && (
            <div className="grid gap-4 md:grid-cols-2">
              <div className="card p-5 space-y-3">
                <h2 className="text-sm font-bold text-slate-900">
                  {dict.reports.overallReport}
                </h2>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={`/api/exports/excel?type=overall${rangeQuery}`}
                    className="btn-secondary btn-sm"
                  >
                    <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
                    {dict.common.exportExcel}
                  </a>
                  <button
                    type="button"
                    onClick={exportOverallPdf}
                    disabled={busyKey === 'overall'}
                    className="btn-primary btn-sm"
                  >
                    <Download className="h-4 w-4" />
                    {busyKey === 'overall' ? dict.common.exporting : dict.common.exportPdf}
                  </button>
                </div>
              </div>

              <div className="card p-5 space-y-3">
                <h2 className="text-sm font-bold text-slate-900">
                  {dict.reports.memberListReport}
                </h2>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={`/api/exports/excel?type=members&locale=${locale}`}
                    className="btn-secondary btn-sm"
                  >
                    <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
                    {dict.common.exportExcel}
                  </a>
                  <button
                    type="button"
                    onClick={exportMembersPdf}
                    disabled={busyKey === 'members'}
                    className="btn-primary btn-sm"
                  >
                    <Download className="h-4 w-4" />
                    {busyKey === 'members' ? dict.common.exporting : dict.common.exportPdf}
                  </button>
                </div>
              </div>

              <div className="card p-5 space-y-3">
                <h2 className="text-sm font-bold text-slate-900">
                  {dict.reports.sessionReport}
                </h2>
                <select
                  value={selectedSessionId}
                  onChange={(e) => setSelectedSessionId(e.target.value)}
                  className="input-field py-2 text-xs"
                >
                  <option value="">{dict.reports.selectSession}</option>
                  {data.sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title} ({formatDate(s.session_date, locale)})
                    </option>
                  ))}
                </select>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={
                      selectedSessionId
                        ? `/api/exports/excel?type=session&id=${selectedSessionId}&locale=${locale}`
                        : '#'
                    }
                    className={`btn-secondary btn-sm ${!selectedSessionId ? 'pointer-events-none opacity-50' : ''}`}
                  >
                    <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
                    {dict.common.exportExcel}
                  </a>
                  <button
                    type="button"
                    disabled={!selectedSessionId || busyKey === 'session'}
                    onClick={exportSessionPdf}
                    className="btn-primary btn-sm"
                  >
                    <Download className="h-4 w-4" />
                    {busyKey === 'session' ? dict.common.exporting : dict.common.exportPdf}
                  </button>
                  {selectedSessionId && (
                    <Link
                      href={`/print/session/${selectedSessionId}`}
                      target="_blank"
                      className="btn-secondary btn-sm"
                    >
                      <Printer className="h-4 w-4" />
                      {dict.common.print}
                    </Link>
                  )}
                </div>
              </div>

              <div className="card p-5 space-y-3">
                <h2 className="text-sm font-bold text-slate-900">
                  {dict.reports.individualReport}
                </h2>
                <select
                  value={selectedMemberId}
                  onChange={(e) => setSelectedMemberId(e.target.value)}
                  className="input-field py-2 text-xs"
                >
                  <option value="">{dict.reports.selectMember}</option>
                  {data.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.full_name} ({m.membership_id})
                    </option>
                  ))}
                </select>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={
                      selectedMemberId
                        ? `/api/exports/excel?type=member&id=${selectedMemberId}&locale=${locale}`
                        : '#'
                    }
                    className={`btn-secondary btn-sm ${!selectedMemberId ? 'pointer-events-none opacity-50' : ''}`}
                  >
                    <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
                    {dict.common.exportExcel}
                  </a>
                  <button
                    type="button"
                    disabled={!selectedMemberId || busyKey === 'member'}
                    onClick={exportIndividualPdf}
                    className="btn-primary btn-sm"
                  >
                    <Download className="h-4 w-4" />
                    {busyKey === 'member' ? dict.common.exporting : dict.common.exportPdf}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Session Breakdown */}
          <div className="card overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-sm font-bold text-slate-900">
                {dict.reports.sessionBreakdown}
              </h2>
            </div>
            {data.sessions.length === 0 ? (
              <div className="p-6">
                <EmptyState icon={FileBarChart2} title={dict.common.noData} />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{dict.attendance.sessionTitle}</th>
                      <th>{dict.common.date}</th>
                      <th>{dict.common.status}</th>
                      <th>{dict.attendance.presentCount}</th>
                      <th>{dict.attendance.absentCount}</th>
                      <th>{dict.attendance.attendanceRate}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.sessions.map((s) => (
                      <tr key={s.id}>
                        <td>
                          <Link
                            href={`/dashboard/attendance/${s.id}`}
                            className="font-semibold text-slate-900 hover:text-brand-700"
                          >
                            {s.title}
                          </Link>
                          <p className="text-xs text-slate-500">{s.activity_name}</p>
                        </td>
                        <td className="text-xs text-slate-600 tabular-nums">
                          {formatDate(s.session_date, locale)}
                        </td>
                        <td>
                          <StatusBadge
                            tone={
                              s.status === 'active'
                                ? 'green'
                                : s.status === 'scheduled'
                                  ? 'amber'
                                  : 'slate'
                            }
                          >
                            {sessionStatusLabels[locale][s.status]}
                          </StatusBadge>
                        </td>
                        <td className="font-semibold text-emerald-700 tabular-nums">
                          {s.present_count}
                        </td>
                        <td className="text-slate-600 tabular-nums">{s.absent_count}</td>
                        <td className="tabular-nums">
                          <div className="flex items-center gap-2">
                            <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full bg-brand-600"
                                style={{ width: `${Math.min(100, s.attendance_percentage)}%` }}
                              />
                            </div>
                            <span className="text-xs font-semibold">
                              {s.attendance_percentage}%
                            </span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Member Summary */}
          <div className="card overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-sm font-bold text-slate-900">
                {dict.reports.topMembers}
              </h2>
            </div>
            {data.members.length === 0 ? (
              <div className="p-6">
                <EmptyState icon={Users} title={dict.common.noData} />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{dict.members.fullName}</th>
                      <th>{dict.members.membershipId}</th>
                      <th>{dict.members.department}</th>
                      <th>{dict.reports.attendedSessions}</th>
                      <th>{dict.reports.missedSessions}</th>
                      <th>{dict.attendance.attendanceRate}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.members.map((m) => (
                      <tr key={m.id}>
                        <td>
                          <Link
                            href={`/dashboard/members/${m.id}`}
                            className="font-semibold text-slate-900 hover:text-brand-700"
                          >
                            {m.full_name}
                          </Link>
                        </td>
                        <td>
                          <span dir="ltr" className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs">
                            {m.membership_id}
                          </span>
                        </td>
                        <td className="text-xs text-slate-600">{m.department || '—'}</td>
                        <td className="font-semibold text-emerald-700 tabular-nums">
                          {m.attended_count}
                        </td>
                        <td className="text-slate-600 tabular-nums">{m.absent_count}</td>
                        <td className="font-semibold text-brand-700 tabular-nums">
                          {m.attendance_percentage}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
