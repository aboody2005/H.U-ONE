'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Plus,
  QrCode,
  Calendar,
  MapPin,
  Users,
  Eye,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useLocale } from '@/components/providers/LocaleProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { qrModeLabels, sessionStatusLabels } from '@/lib/i18n/dictionaries';
import { formatDate, formatTime } from '@/lib/utils';
import {
  EmptyState,
  Modal,
  PageHeader,
  Skeleton,
  StatusBadge,
} from '@/components/ui/primitives';
import type {
  Activity,
  AttendanceSession,
  QrMode,
  SessionStatus,
} from '@/types/database';

export function AttendanceListClient({
  canManage,
  activities,
  initialSessions,
}: {
  canManage: boolean;
  activities: Pick<Activity, 'id' | 'title' | 'activity_date' | 'location'>[];
  initialSessions?: AttendanceSession[];
}) {
  const { dict, locale } = useLocale();
  const toast = useToast();

  const [sessions, setSessions] = useState<AttendanceSession[]>(
    initialSessions ?? []
  );
  const [loading, setLoading] = useState(initialSessions === undefined);
  const [statusFilter, setStatusFilter] = useState('');
  const lastFilterRef = useRef<string | null>(
    initialSessions !== undefined ? '' : null
  );
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    activity_id: '',
    title: '',
    activity_name: '',
    description: '',
    location: '',
    session_date: new Date().toISOString().slice(0, 10),
    starts_at: '',
    ends_at: '',
    status: 'active' as SessionStatus,
    qr_mode: 'fixed' as QrMode,
    qr_refresh_seconds: 45,
    qr_expires_at: '',
  });

  const loadSessions = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set('status', statusFilter);
      const res = await fetch(`/api/attendance/sessions?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setSessions(data.sessions || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : dict.common.errorGeneric);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, toast, dict.common.errorGeneric]);

  useEffect(() => {
    if (lastFilterRef.current === statusFilter) return;
    lastFilterRef.current = statusFilter;
    loadSessions();
  }, [statusFilter, loadSessions]);

  const handleLinkActivity = (activityId: string) => {
    const act = activities.find((a) => a.id === activityId);
    setForm((prev) => ({
      ...prev,
      activity_id: activityId,
      activity_name: act ? act.title : prev.activity_name,
      location: act?.location || prev.location,
      session_date: act?.activity_date || prev.session_date,
    }));
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/attendance/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || dict.common.errorGeneric);
      toast.success(dict.common.savedSuccess);
      setCreateOpen(false);
      setForm({
        activity_id: '',
        title: '',
        activity_name: '',
        description: '',
        location: '',
        session_date: new Date().toISOString().slice(0, 10),
        starts_at: '',
        ends_at: '',
        status: 'active',
        qr_mode: 'fixed',
        qr_refresh_seconds: 45,
        qr_expires_at: '',
      });
      loadSessions();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : dict.common.errorGeneric);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title={dict.attendance.title}
        subtitle={dict.attendance.subtitle}
        actions={
          canManage ? (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="btn-primary"
            >
              <Plus className="h-4 w-4" />
              {dict.attendance.createSession}
            </button>
          ) : undefined
        }
      />

      {/* Status Filter Tabs */}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        {(['', 'active', 'scheduled', 'closed'] as const).map((st) => (
          <button
            key={st || 'all'}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={
              statusFilter === st
                ? 'btn-navy btn-sm'
                : 'btn-secondary btn-sm'
            }
          >
            {st ? sessionStatusLabels[locale][st] : dict.common.all}
          </button>
        ))}
      </div>

      {loading ? (
        <Skeleton className="h-72 w-full rounded-xl" />
      ) : sessions.length === 0 ? (
        <EmptyState
          icon={QrCode}
          title={dict.attendance.noSessions}
          action={
            canManage ? (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="btn-primary"
              >
                <Plus className="h-4 w-4" />
                {dict.attendance.createSession}
              </button>
            ) : undefined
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
                <th>{dict.attendance.createdBy}</th>
                <th>{dict.attendance.qrMode}</th>
                <th>{dict.common.status}</th>
                <th>{dict.attendance.presentCount}</th>
                <th>{dict.attendance.attendanceRate}</th>
                <th className="text-end">{dict.common.actions}</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => (
                <tr key={s.id}>
                  <td>
                    <Link
                      href={`/dashboard/attendance/${s.id}`}
                      className="font-semibold text-slate-900 hover:text-brand-700"
                    >
                      {s.title}
                    </Link>
                    {s.location && (
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                        <MapPin className="h-3 w-3" />
                        {s.location}
                      </p>
                    )}
                  </td>
                  <td className="text-slate-700">{s.activity_name}</td>
                  <td className="whitespace-nowrap text-xs text-slate-600 tabular-nums">
                    <div className="flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5 text-slate-400" />
                      {formatDate(s.session_date, locale)}
                    </div>
                    {(s.starts_at || s.ends_at) && (
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {formatTime(s.starts_at, locale)} – {formatTime(s.ends_at, locale)}
                      </p>
                    )}
                  </td>
                  <td className="text-xs text-slate-600">
                    {s.creator?.full_name || '—'}
                    <p className="text-[11px] text-slate-400 tabular-nums">
                      {formatDate(s.created_at, locale)}
                    </p>
                  </td>
                  <td>
                    <StatusBadge tone={s.qr_mode === 'dynamic' ? 'blue' : 'slate'}>
                      {s.qr_mode === 'dynamic' ? (
                        <ShieldCheck className="h-3 w-3" />
                      ) : (
                        <QrCode className="h-3 w-3" />
                      )}
                      {s.qr_mode === 'dynamic'
                        ? locale === 'ar'
                          ? 'ديناميكي'
                          : 'Dynamic'
                        : locale === 'ar'
                          ? 'ثابت'
                          : 'Fixed'}
                    </StatusBadge>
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
                  <td className="font-semibold tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5 text-slate-400" />
                      {s.present_count ?? 0} / {s.total_active_members ?? 0}
                    </span>
                  </td>
                  <td className="tabular-nums">
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-16 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-brand-600"
                          style={{ width: `${Math.min(100, s.attendance_percentage || 0)}%` }}
                        />
                      </div>
                      <span className="text-xs font-semibold text-slate-700">
                        {s.attendance_percentage ?? 0}%
                      </span>
                    </div>
                  </td>
                  <td className="text-end">
                    <Link
                      href={`/dashboard/attendance/${s.id}`}
                      className="btn-secondary btn-sm"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      {dict.common.details}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create Session Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={dict.attendance.createSession}
        size="lg"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {activities.length > 0 && (
            <div>
              <label className="input-label">
                {dict.attendance.linkedActivity}
              </label>
              <select
                value={form.activity_id}
                onChange={(e) => handleLinkActivity(e.target.value)}
                className="input-field"
              >
                <option value="">—</option>
                {activities.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="input-label">
                {dict.attendance.sessionTitle} *
              </label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="input-field"
                placeholder={
                  locale === 'ar'
                    ? 'مثال: الاجتماع الأسبوعي الأول'
                    : 'e.g. Weekly Sync #1'
                }
              />
            </div>
            <div>
              <label className="input-label">
                {dict.attendance.activityName} *
              </label>
              <input
                type="text"
                required
                value={form.activity_name}
                onChange={(e) =>
                  setForm({ ...form, activity_name: e.target.value })
                }
                className="input-field"
              />
            </div>
            <div>
              <label className="input-label">
                {dict.attendance.sessionDate} *
              </label>
              <input
                type="date"
                required
                value={form.session_date}
                onChange={(e) =>
                  setForm({ ...form, session_date: e.target.value })
                }
                className="input-field"
              />
            </div>
            <div>
              <label className="input-label">{dict.attendance.location}</label>
              <input
                type="text"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="input-label">{dict.attendance.startsAt}</label>
              <input
                type="time"
                value={form.starts_at}
                onChange={(e) => setForm({ ...form, starts_at: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="input-label">{dict.attendance.endsAt}</label>
              <input
                type="time"
                value={form.ends_at}
                onChange={(e) => setForm({ ...form, ends_at: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="input-label">{dict.attendance.status}</label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm({ ...form, status: e.target.value as SessionStatus })
                }
                className="input-field"
              >
                <option value="active">{sessionStatusLabels[locale].active}</option>
                <option value="scheduled">
                  {sessionStatusLabels[locale].scheduled}
                </option>
                <option value="closed">{sessionStatusLabels[locale].closed}</option>
              </select>
            </div>
            <div>
              <label className="input-label">{dict.attendance.qrMode}</label>
              <select
                value={form.qr_mode}
                onChange={(e) =>
                  setForm({ ...form, qr_mode: e.target.value as QrMode })
                }
                className="input-field"
              >
                <option value="fixed">{qrModeLabels[locale].fixed}</option>
                <option value="dynamic">{qrModeLabels[locale].dynamic}</option>
              </select>
            </div>
          </div>

          {form.qr_mode === 'dynamic' ? (
            <div className="space-y-3 rounded-xl border border-brand-200 bg-brand-50/70 p-4">
              <div className="flex items-start gap-2 text-xs text-brand-900">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                <p>{dict.attendance.dynamicSecurityNote}</p>
              </div>
              <div>
                <label className="input-label">
                  {dict.attendance.qrRefreshSeconds}
                </label>
                <input
                  type="number"
                  min={15}
                  max={300}
                  value={form.qr_refresh_seconds}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      qr_refresh_seconds: Number(e.target.value) || 45,
                    })
                  }
                  className="input-field w-40"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4">
              <div className="flex items-start gap-2 text-xs text-amber-900">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <p>{dict.attendance.fixedSecurityNote}</p>
              </div>
              <div>
                <label className="input-label">
                  {dict.attendance.qrExpiresAt}
                </label>
                <input
                  type="datetime-local"
                  value={form.qr_expires_at}
                  onChange={(e) =>
                    setForm({ ...form, qr_expires_at: e.target.value })
                  }
                  className="input-field w-full sm:w-64"
                />
              </div>
            </div>
          )}

          <div>
            <label className="input-label">{dict.attendance.description}</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="input-field"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="btn-secondary"
            >
              {dict.common.cancel}
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? dict.common.creating : dict.common.create}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
