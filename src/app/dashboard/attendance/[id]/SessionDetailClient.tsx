'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Users,
  UserCheck,
  UserX,
  Percent,
  Download,
  FileSpreadsheet,
  Printer,
  Copy,
  Check,
  RefreshCw,
  Ban,
  ShieldAlert,
  ShieldCheck,
  Lock,
  Unlock,
  UserPlus,
  Edit3,
  Trash2,
  Search,
  Calendar,
  MapPin,
  Clock,
  QrCode,
} from 'lucide-react';
import { useLocale } from '@/components/providers/LocaleProvider';
import { useToast } from '@/components/providers/ToastProvider';
import {
  attendanceMethodLabels,
  attendanceStatusLabels,
  qrModeLabels,
  roleLabels,
  sessionStatusLabels,
} from '@/lib/i18n/dictionaries';
import { formatDate, formatDateTime, formatTime } from '@/lib/utils';
import { downloadQrPosterPdf, downloadTablePdf } from '@/lib/export/pdf';
import {
  Avatar,
  ConfirmDialog,
  EmptyState,
  Modal,
  PageHeader,
  Skeleton,
  StatCard,
  StatusBadge,
} from '@/components/ui/primitives';
import type {
  AttendanceRecord,
  AttendanceSession,
  AttendanceStatus,
  ProfileWithSignedAvatar,
  TeamSettings,
  UserRole,
} from '@/types/database';

interface QrPayload {
  active: boolean;
  mode: 'fixed' | 'dynamic';
  expires_at?: string | null;
  refresh_seconds: number;
  session_status: string;
  scan_url?: string;
  qr_data_url?: string;
}

export function SessionDetailClient({
  sessionId,
  isAdmin,
  canManage,
  canEditRecords,
  canExport,
  settings,
}: {
  sessionId: string;
  isAdmin: boolean;
  canManage: boolean;
  canEditRecords: boolean;
  canExport: boolean;
  settings: TeamSettings;
}) {
  const { dict, locale, dir } = useLocale();
  const toast = useToast();
  const router = useRouter();

  const [session, setSession] = useState<AttendanceSession | null>(null);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [absent, setAbsent] = useState<ProfileWithSignedAvatar[]>([]);
  const [stats, setStats] = useState({
    total_active: 0,
    present_count: 0,
    absent_count: 0,
    late_count: 0,
    excused_count: 0,
    attendance_percentage: 0,
  });
  const [loading, setLoading] = useState(true);

  const [qr, setQr] = useState<QrPayload | null>(null);
  const [qrLoading, setQrLoading] = useState(false);
  const [countdown, setCountdown] = useState<number>(0);
  const [copied, setCopied] = useState(false);

  const [tab, setTab] = useState<'all' | 'present' | 'absent'>('all');
  const [search, setSearch] = useState('');

  const [manualOpen, setManualOpen] = useState(false);
  const [manualMemberId, setManualMemberId] = useState('');
  const [manualStatus, setManualStatus] = useState<AttendanceStatus>('present');
  const [manualNote, setManualNote] = useState('');
  const [manualSaving, setManualSaving] = useState(false);

  const [editRec, setEditRec] = useState<AttendanceRecord | null>(null);
  const [editStatus, setEditStatus] = useState<AttendanceStatus>('present');
  const [editNote, setEditNote] = useState('');

  const [deleteRec, setDeleteRec] = useState<AttendanceRecord | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [mutating, setMutating] = useState(false);

  const [confirmAction, setConfirmAction] = useState<
    'regenerate' | 'revoke' | 'delete_session' | null
  >(null);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingQrPdf, setExportingQrPdf] = useState(false);

  const loadSession = useCallback(async () => {
    try {
      const res = await fetch(`/api/attendance/sessions/${sessionId}`, {
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setSession(data.session);
      setRecords(data.records || []);
      setAbsent(data.absent_members || []);
      if (data.stats) setStats(data.stats);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : dict.common.errorGeneric);
    } finally {
      setLoading(false);
    }
  }, [sessionId, toast, dict.common.errorGeneric]);

  const loadQr = useCallback(async () => {
    setQrLoading(true);
    try {
      const res = await fetch(`/api/attendance/sessions/${sessionId}/qr`, {
        cache: 'no-store',
      });
      const data = (await res.json()) as QrPayload;
      if (res.ok) {
        setQr(data);
        if (data.mode === 'dynamic' && data.active) {
          setCountdown(data.refresh_seconds);
        } else {
          setCountdown(0);
        }
      }
    } finally {
      setQrLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    loadSession();
    loadQr();
  }, [loadSession, loadQr]);

  // Periodic attendance refresh for active sessions (pauses when tab is hidden)
  const sessionStatus = session?.status;
  useEffect(() => {
    if (sessionStatus !== 'active') return;
    const poll = setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadSession();
      }
    }, 15000);
    return () => clearInterval(poll);
  }, [sessionStatus, loadSession]);

  const qrMode = qr?.mode;
  const qrActive = qr?.active;
  const qrRefreshSeconds = qr?.refresh_seconds ?? 45;
  useEffect(() => {
    if (qrMode !== 'dynamic' || !qrActive || sessionStatus === 'closed') {
      return;
    }
    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          if (document.visibilityState === 'visible') {
            loadQr();
          }
          return qrRefreshSeconds;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [qrMode, qrActive, qrRefreshSeconds, sessionStatus, loadQr]);

  const handleToggleSessionStatus = async () => {
    if (!session) return;
    const nextStatus = session.status === 'active' ? 'closed' : 'active';
    setMutating(true);
    try {
      const res = await fetch(`/api/attendance/sessions/${sessionId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success(dict.common.savedSuccess);
      await Promise.all([loadSession(), loadQr()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : dict.common.errorGeneric);
    } finally {
      setMutating(false);
    }
  };

  const handleConfirmedAction = async () => {
    if (!confirmAction) return;
    setMutating(true);
    try {
      if (confirmAction === 'delete_session') {
        const res = await fetch(`/api/attendance/sessions/${sessionId}`, {
          method: 'DELETE',
        });
        if (!res.ok) {
          const d = await res.json();
          throw new Error(d.error);
        }
        toast.success(dict.common.savedSuccess);
        router.push('/dashboard/attendance');
        return;
      }

      const res = await fetch(`/api/attendance/sessions/${sessionId}/qr`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: confirmAction }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success(dict.common.savedSuccess);
      await loadQr();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : dict.common.errorGeneric);
    } finally {
      setMutating(false);
      setConfirmAction(null);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualMemberId) return;
    setManualSaving(true);
    try {
      const res = await fetch(`/api/attendance/sessions/${sessionId}/records`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          member_id: manualMemberId,
          status: manualStatus,
          note: manualNote,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success(dict.common.savedSuccess);
      setManualOpen(false);
      setManualMemberId('');
      setManualNote('');
      setManualStatus('present');
      loadSession();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : dict.common.errorGeneric);
    } finally {
      setManualSaving(false);
    }
  };

  const handleEditRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editRec) return;
    setMutating(true);
    try {
      const res = await fetch(`/api/attendance/records/${editRec.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: editStatus, note: editNote }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success(dict.common.savedSuccess);
      setEditRec(null);
      loadSession();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : dict.common.errorGeneric);
    } finally {
      setMutating(false);
    }
  };

  const handleDeleteRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteRec) return;
    setMutating(true);
    try {
      const res = await fetch(`/api/attendance/records/${deleteRec.id}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: deleteReason }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success(dict.common.savedSuccess);
      setDeleteRec(null);
      setDeleteReason('');
      loadSession();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : dict.common.errorGeneric);
    } finally {
      setMutating(false);
    }
  };

  const handleDownloadQrPdf = async () => {
    if (!session || !qr?.qr_data_url || !qr.scan_url) return;
    setExportingQrPdf(true);
    try {
      await downloadQrPosterPdf({
        filename: `hu-one-qr-${session.session_date}-${session.id.slice(0, 6)}.pdf`,
        locale,
        settings,
        sessionTitle: session.title,
        activityName: session.activity_name,
        sessionDate: session.session_date,
        location: session.location,
        timeRange:
          session.starts_at || session.ends_at
            ? `${formatTime(session.starts_at, locale)} – ${formatTime(session.ends_at, locale)}`
            : undefined,
        qrMode: session.qr_mode,
        qrDataUrl: qr.qr_data_url,
        scanUrl: qr.scan_url,
      });
    } finally {
      setExportingQrPdf(false);
    }
  };

  const handleDownloadAttendancePdf = async () => {
    if (!session) return;
    setExportingPdf(true);
    try {
      const rows = [
        ...records.map((r) => ({
          membership_id: r.member?.membership_id || '—',
          full_name: r.member?.full_name || '—',
          role: r.member ? roleLabels[locale][r.member.role as UserRole] : '—',
          status: attendanceStatusLabels[locale][r.status],
          attended_at: formatDateTime(r.attended_at, locale),
          method: attendanceMethodLabels[locale][r.attendance_method],
        })),
        ...absent.map((m) => ({
          membership_id: m.membership_id,
          full_name: m.full_name,
          role: roleLabels[locale][m.role],
          status: attendanceStatusLabels[locale].absent,
          attended_at: '—',
          method: '—',
        })),
      ];
      await downloadTablePdf({
        filename: `hu-one-attendance-${session.session_date}-${session.id.slice(0, 6)}.pdf`,
        title: `${locale === 'ar' ? 'كشف حضور' : 'Attendance Sheet'}: ${session.title}`,
        subtitle: `${session.activity_name} — ${formatDate(session.session_date, locale)}`,
        locale,
        settings,
        stats: [
          { label: dict.attendance.totalActive, value: stats.total_active },
          { label: dict.attendance.presentCount, value: stats.present_count },
          { label: dict.attendance.absentCount, value: stats.absent_count },
          { label: dict.attendance.attendanceRate, value: `${stats.attendance_percentage}%` },
        ],
        columns: [
          { header: '#', key: '__idx', width: '5%', align: 'center' },
          { header: dict.members.membershipId, key: 'membership_id', width: '14%', align: 'center' },
          { header: dict.members.fullName, key: 'full_name', width: '25%' },
          { header: dict.members.role, key: 'role', width: '13%', align: 'center' },
          { header: dict.common.status, key: 'status', width: '11%', align: 'center' },
          { header: dict.attendance.attendedAt, key: 'attended_at', width: '18%' },
          { header: dict.attendance.method, key: 'method', width: '14%' },
        ],
        rows,
      });
    } finally {
      setExportingPdf(false);
    }
  };

  const BackIcon = dir === 'rtl' ? ArrowRight : ArrowLeft;

  if (loading) return <Skeleton className="h-[520px] w-full rounded-xl" />;
  if (!session) {
    return (
      <div className="card p-8 text-center">
        <p className="text-sm text-slate-600">{dict.common.noData}</p>
        <Link href="/dashboard/attendance" className="btn-secondary mt-4">
          {dict.common.back}
        </Link>
      </div>
    );
  }

  const q = search.trim().toLowerCase();
  const filteredPresent = records.filter((r) => {
    if (!q) return true;
    return (
      r.member?.full_name.toLowerCase().includes(q) ||
      r.member?.membership_id.toLowerCase().includes(q)
    );
  });
  const filteredAbsent = absent.filter((m) => {
    if (!q) return true;
    return (
      m.full_name.toLowerCase().includes(q) ||
      m.membership_id.toLowerCase().includes(q)
    );
  });

  const combinedRows = [
    ...(tab === 'absent'
      ? []
      : filteredPresent.map((r) => ({ type: 'present' as const, record: r }))),
    ...(tab === 'present'
      ? []
      : filteredAbsent.map((m) => ({ type: 'absent' as const, member: m }))),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={session.title}
        subtitle={`${session.activity_name} · ${formatDate(session.session_date, locale)}`}
        actions={
          <>
            <Link href="/dashboard/attendance" className="btn-ghost btn-sm">
              <BackIcon className="h-4 w-4" />
              {dict.common.back}
            </Link>
            {canManage && (
              <button
                type="button"
                onClick={handleToggleSessionStatus}
                disabled={mutating}
                className={
                  session.status === 'active'
                    ? 'btn-secondary btn-sm'
                    : 'btn-primary btn-sm'
                }
              >
                {session.status === 'active' ? (
                  <>
                    <Lock className="h-3.5 w-3.5" />
                    {dict.attendance.closeSession}
                  </>
                ) : (
                  <>
                    <Unlock className="h-3.5 w-3.5" />
                    {dict.attendance.reopenSession}
                  </>
                )}
              </button>
            )}
            {isAdmin && (
              <button
                type="button"
                onClick={() => setConfirmAction('delete_session')}
                className="btn-danger-outline btn-sm"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {dict.attendance.deleteSession}
              </button>
            )}
          </>
        }
      />

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label={dict.attendance.totalActive}
          value={stats.total_active}
          icon={Users}
          accent="navy"
        />
        <StatCard
          label={dict.attendance.presentCount}
          value={stats.present_count}
          icon={UserCheck}
          accent="green"
        />
        <StatCard
          label={dict.attendance.absentCount}
          value={stats.absent_count}
          icon={UserX}
          accent="slate"
        />
        <StatCard
          label={dict.attendance.attendanceRate}
          value={`${stats.attendance_percentage}%`}
          icon={Percent}
          accent="blue"
        />
      </div>

      {/* Top Grid: Session Info + QR Panel */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="card p-6 lg:col-span-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">
              {dict.common.details}
            </h2>
            <div className="flex items-center gap-2">
              <StatusBadge
                tone={
                  session.status === 'active'
                    ? 'green'
                    : session.status === 'scheduled'
                      ? 'amber'
                      : 'slate'
                }
              >
                {sessionStatusLabels[locale][session.status]}
              </StatusBadge>
              <StatusBadge tone={session.qr_mode === 'dynamic' ? 'blue' : 'slate'}>
                {qrModeLabels[locale][session.qr_mode]}
              </StatusBadge>
            </div>
          </div>

          <dl className="space-y-3 text-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <dt className="flex items-center gap-2 text-slate-500">
                <Calendar className="h-4 w-4" />
                {dict.attendance.sessionDate}
              </dt>
              <dd className="font-medium text-slate-900 tabular-nums">
                {formatDate(session.session_date, locale)}
              </dd>
            </div>
            {(session.starts_at || session.ends_at) && (
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <dt className="flex items-center gap-2 text-slate-500">
                  <Clock className="h-4 w-4" />
                  {dict.common.time}
                </dt>
                <dd className="font-medium text-slate-900 tabular-nums">
                  {formatTime(session.starts_at, locale)} –{' '}
                  {formatTime(session.ends_at, locale)}
                </dd>
              </div>
            )}
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <dt className="flex items-center gap-2 text-slate-500">
                <MapPin className="h-4 w-4" />
                {dict.attendance.location}
              </dt>
              <dd className="font-medium text-slate-900">
                {session.location || '—'}
              </dd>
            </div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <dt className="text-slate-500">{dict.attendance.createdBy}</dt>
              <dd className="font-medium text-slate-900">
                {session.creator?.full_name || '—'}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">{dict.attendance.createdAt}</dt>
              <dd className="text-xs text-slate-600 tabular-nums">
                {formatDateTime(session.created_at, locale)}
              </dd>
            </div>
          </dl>

          {session.description && (
            <div className="rounded-lg bg-slate-50 p-3.5 text-sm text-slate-700 leading-relaxed">
              {session.description}
            </div>
          )}

          {/* Export / Print Buttons */}
          {canExport && (
            <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4">
              <a
                href={`/api/exports/excel?type=session&id=${session.id}&locale=${locale}`}
                className="btn-secondary btn-sm"
              >
                <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
                {dict.common.exportExcel}
              </a>
              <button
                type="button"
                onClick={handleDownloadAttendancePdf}
                disabled={exportingPdf}
                className="btn-secondary btn-sm"
              >
                <Download className="h-4 w-4 text-brand-700" />
                {exportingPdf ? dict.common.exporting : dict.common.exportPdf}
              </button>
              <Link
                href={`/print/session/${session.id}`}
                target="_blank"
                className="btn-secondary btn-sm"
              >
                <Printer className="h-4 w-4" />
                {dict.attendance.printSheet}
              </Link>
            </div>
          )}
        </div>

        {/* QR Code Panel */}
        <div className="card p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="text-base font-bold text-slate-900">
              {dict.attendance.qrCardTitle}
            </h2>
            {session.qr_mode === 'dynamic' && qr?.active && session.status !== 'closed' && (
              <span className="badge bg-brand-50 text-brand-700 ring-1 ring-brand-600/20 tabular-nums">
                <RefreshCw className="h-3 w-3 animate-spin" />
                {dict.attendance.nextRefreshIn} {countdown} {dict.attendance.seconds}
              </span>
            )}
          </div>

          <div className="grid gap-6 sm:grid-cols-12 items-center">
            <div className="sm:col-span-5 flex flex-col items-center justify-center">
              {qrLoading && !qr?.qr_data_url ? (
                <Skeleton className="h-52 w-52 rounded-2xl" />
              ) : qr?.active && qr.qr_data_url ? (
                <div className="qr-surface rounded-2xl border-2 border-brand-900 bg-white p-3 shadow-sm dark:border-brand-400/50">
                  <img
                    src={qr.qr_data_url}
                    alt="Attendance QR Code"
                    className="h-48 w-48 sm:h-52 sm:w-52"
                  />
                </div>
              ) : (
                <div className="flex h-52 w-52 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center text-xs text-slate-500">
                  <QrCode className="mb-2 h-8 w-8 text-slate-400" />
                  <p>{dict.attendance.noActiveToken}</p>
                </div>
              )}
            </div>

            <div className="sm:col-span-7 space-y-4">
              <div
                className={`flex items-start gap-2 rounded-xl border p-3 text-xs leading-relaxed ${
                  session.qr_mode === 'dynamic'
                    ? 'border-brand-200 bg-brand-50/70 text-brand-900'
                    : 'border-amber-200 bg-amber-50/70 text-amber-900'
                }`}
              >
                {session.qr_mode === 'dynamic' ? (
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                ) : (
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                )}
                <p>
                  {session.qr_mode === 'dynamic'
                    ? dict.attendance.dynamicSecurityNote
                    : dict.attendance.fixedSecurityNote}
                </p>
              </div>

              {qr?.active && qr.scan_url && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(qr.scan_url!);
                      setCopied(true);
                      toast.success(dict.common.copied);
                      setTimeout(() => setCopied(false), 2000);
                    }}
                    className="btn-secondary btn-sm"
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {dict.attendance.copyLink}
                  </button>
                  <a
                    href={`/api/attendance/sessions/${session.id}/qr?format=png`}
                    className="btn-secondary btn-sm"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {dict.attendance.downloadPng}
                  </a>
                  <a
                    href={`/api/attendance/sessions/${session.id}/qr?format=svg`}
                    className="btn-secondary btn-sm"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {dict.attendance.downloadSvg}
                  </a>
                  <button
                    type="button"
                    onClick={handleDownloadQrPdf}
                    disabled={exportingQrPdf}
                    className="btn-primary btn-sm"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {exportingQrPdf
                      ? dict.common.exporting
                      : dict.attendance.downloadPdf}
                  </button>
                  <Link
                    href={`/print/qr/${session.id}`}
                    target="_blank"
                    className="btn-secondary btn-sm"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    {dict.attendance.printQr}
                  </Link>
                </div>
              )}

              {canManage && (
                <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-3">
                  <button
                    type="button"
                    onClick={() => setConfirmAction('regenerate')}
                    className="btn-secondary btn-sm"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    {dict.attendance.regenerateQr}
                  </button>
                  {qr?.active && (
                    <button
                      type="button"
                      onClick={() => setConfirmAction('revoke')}
                      className="btn-danger-outline btn-sm"
                    >
                      <Ban className="h-3.5 w-3.5" />
                      {dict.attendance.revokeQr}
                    </button>
                  )}
                </div>
              )}
              <p className="text-[11px] text-slate-500">
                {dict.attendance.externalScanHint}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Attendance Table */}
      <div className="card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('all')}
              className={tab === 'all' ? 'btn-navy btn-sm' : 'btn-secondary btn-sm'}
            >
              {dict.attendance.filterAll} ({records.length + absent.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('present')}
              className={
                tab === 'present' ? 'btn-navy btn-sm' : 'btn-secondary btn-sm'
              }
            >
              {dict.attendance.filterPresent} ({records.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('absent')}
              className={
                tab === 'absent' ? 'btn-navy btn-sm' : 'btn-secondary btn-sm'
              }
            >
              {dict.attendance.filterAbsent} ({absent.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={dict.attendance.searchMember}
                className="input-field py-2 ps-9 text-xs"
              />
            </div>
            {canEditRecords && absent.length > 0 && (
              <button
                type="button"
                onClick={() => setManualOpen(true)}
                className="btn-primary btn-sm"
              >
                <UserPlus className="h-3.5 w-3.5" />
                {dict.attendance.manualRegister}
              </button>
            )}
          </div>
        </div>

        {combinedRows.length === 0 ? (
          <div className="p-8">
            <EmptyState icon={Users} title={dict.common.noData} />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{dict.members.fullName}</th>
                  <th>{dict.members.membershipId}</th>
                  <th>{dict.members.role}</th>
                  <th>{dict.common.status}</th>
                  <th>{dict.attendance.attendedAt}</th>
                  <th>{dict.attendance.method}</th>
                  {canEditRecords && (
                    <th className="text-end">{dict.common.actions}</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {combinedRows.map((item) => {
                  if (item.type === 'present') {
                    const r = item.record;
                    const memberWithSigned = r.member as
                      | (NonNullable<AttendanceRecord['member']> & {
                          avatar_signed_url?: string | null;
                        })
                      | undefined;
                    return (
                      <tr key={`rec-${r.id}`}>
                        <td>
                          <div className="flex items-center gap-2.5">
                            <Avatar
                              src={memberWithSigned?.avatar_signed_url}
                              name={r.member?.full_name}
                              size="xs"
                            />
                            <div>
                              <p className="font-semibold text-slate-900">
                                {r.member?.full_name || '—'}
                              </p>
                              {r.note && (
                                <p className="text-[11px] text-slate-500">
                                  {r.note}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td>
                          <span
                            dir="ltr"
                            className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-800"
                          >
                            {r.member?.membership_id || '—'}
                          </span>
                        </td>
                        <td className="text-xs text-slate-600">
                          {r.member ? roleLabels[locale][r.member.role] : '—'}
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
                        <td className="whitespace-nowrap text-xs text-slate-600 tabular-nums">
                          {formatDateTime(r.attended_at, locale)}
                        </td>
                        <td className="text-xs text-slate-600">
                          {attendanceMethodLabels[locale][r.attendance_method]}
                        </td>
                        {canEditRecords && (
                          <td className="text-end">
                            <div className="inline-flex gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditRec(r);
                                  setEditStatus(r.status);
                                  setEditNote(r.note || '');
                                }}
                                className="btn-ghost btn-sm"
                                title={dict.attendance.editRecord}
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setDeleteRec(r);
                                  setDeleteReason('');
                                }}
                                className="btn-ghost btn-sm text-red-600 hover:bg-red-50"
                                title={dict.attendance.deleteRecord}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  }

                  const m = item.member;
                  return (
                    <tr key={`abs-${m.id}`} className="bg-slate-50/40">
                      <td>
                        <div className="flex items-center gap-2.5">
                          <Avatar
                            src={m.avatar_signed_url}
                            name={m.full_name}
                            size="xs"
                          />
                          <span className="font-medium text-slate-700">
                            {m.full_name}
                          </span>
                        </div>
                      </td>
                      <td>
                        <span
                          dir="ltr"
                          className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-700"
                        >
                          {m.membership_id}
                        </span>
                      </td>
                      <td className="text-xs text-slate-600">
                        {roleLabels[locale][m.role]}
                      </td>
                      <td>
                        <StatusBadge tone="red">
                          {attendanceStatusLabels[locale].absent}
                        </StatusBadge>
                      </td>
                      <td className="text-xs text-slate-400">—</td>
                      <td className="text-xs text-slate-400">—</td>
                      {canEditRecords && (
                        <td className="text-end">
                          <button
                            type="button"
                            onClick={() => {
                              setManualMemberId(m.id);
                              setManualStatus('present');
                              setManualNote('');
                              setManualOpen(true);
                            }}
                            className="btn-secondary btn-sm"
                          >
                            <UserPlus className="h-3.5 w-3.5" />
                            {dict.attendance.register}
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Manual Register Modal */}
      <Modal
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        title={dict.attendance.manualRegister}
        size="sm"
      >
        <form onSubmit={handleManualSubmit} className="space-y-4">
          <div>
            <label className="input-label">{dict.attendance.selectMember}</label>
            <select
              required
              value={manualMemberId}
              onChange={(e) => setManualMemberId(e.target.value)}
              className="input-field"
            >
              <option value="">—</option>
              {absent.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.full_name} ({m.membership_id})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="input-label">{dict.common.status}</label>
            <select
              value={manualStatus}
              onChange={(e) =>
                setManualStatus(e.target.value as AttendanceStatus)
              }
              className="input-field"
            >
              <option value="present">{attendanceStatusLabels[locale].present}</option>
              <option value="late">{attendanceStatusLabels[locale].late}</option>
              <option value="excused">{attendanceStatusLabels[locale].excused}</option>
            </select>
          </div>
          <div>
            <label className="input-label">{dict.common.notes}</label>
            <textarea
              rows={2}
              value={manualNote}
              onChange={(e) => setManualNote(e.target.value)}
              className="input-field"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setManualOpen(false)}
              className="btn-secondary"
            >
              {dict.common.cancel}
            </button>
            <button type="submit" disabled={manualSaving} className="btn-primary">
              {manualSaving ? dict.common.saving : dict.attendance.register}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Record Modal */}
      <Modal
        open={Boolean(editRec)}
        onClose={() => setEditRec(null)}
        title={dict.attendance.editRecord}
        size="sm"
      >
        <form onSubmit={handleEditRecord} className="space-y-4">
          <p className="text-sm font-semibold text-slate-900">
            {editRec?.member?.full_name}
          </p>
          <div>
            <label className="input-label">{dict.common.status}</label>
            <select
              value={editStatus}
              onChange={(e) => setEditStatus(e.target.value as AttendanceStatus)}
              className="input-field"
            >
              <option value="present">{attendanceStatusLabels[locale].present}</option>
              <option value="late">{attendanceStatusLabels[locale].late}</option>
              <option value="excused">{attendanceStatusLabels[locale].excused}</option>
            </select>
          </div>
          <div>
            <label className="input-label">{dict.common.notes}</label>
            <textarea
              rows={2}
              value={editNote}
              onChange={(e) => setEditNote(e.target.value)}
              className="input-field"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditRec(null)}
              className="btn-secondary"
            >
              {dict.common.cancel}
            </button>
            <button type="submit" disabled={mutating} className="btn-primary">
              {mutating ? dict.common.saving : dict.common.save}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Record Modal (Mandatory Reason) */}
      <Modal
        open={Boolean(deleteRec)}
        onClose={() => setDeleteRec(null)}
        title={dict.attendance.deleteRecord}
        size="sm"
      >
        <form onSubmit={handleDeleteRecord} className="space-y-4">
          <p className="text-sm text-slate-600">
            {dict.attendance.confirmDeleteRecord}
          </p>
          <div>
            <label className="input-label">{dict.attendance.deleteReason} *</label>
            <textarea
              required
              minLength={3}
              rows={2}
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
              className="input-field"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleteRec(null)}
              className="btn-secondary"
            >
              {dict.common.cancel}
            </button>
            <button type="submit" disabled={mutating} className="btn-danger">
              {mutating ? dict.common.loading : dict.common.delete}
            </button>
          </div>
        </form>
      </Modal>

      {/* Confirm Regenerate / Revoke / Delete Session */}
      <ConfirmDialog
        open={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        onConfirm={handleConfirmedAction}
        loading={mutating}
        danger
        title={
          confirmAction === 'regenerate'
            ? dict.attendance.regenerateQr
            : confirmAction === 'revoke'
              ? dict.attendance.revokeQr
              : dict.attendance.deleteSession
        }
        message={
          confirmAction === 'regenerate'
            ? dict.attendance.confirmRegenerate
            : confirmAction === 'revoke'
              ? dict.attendance.confirmRevoke
              : dict.attendance.confirmDeleteSession
        }
      />
    </div>
  );
}
