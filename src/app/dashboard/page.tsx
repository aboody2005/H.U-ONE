import Link from 'next/link';
import {
  Users,
  QrCode,
  CalendarCheck,
  Percent,
  ScanLine,
  Megaphone,
  CalendarDays,
  ArrowUpLeft,
  ArrowUpRight,
  MapPin,
  Plus,
} from 'lucide-react';
import { hasPermission, requirePageAuth } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { getServerLocale } from '@/lib/i18n/server';
import { getDirection } from '@/lib/i18n/config';
import {
  attendanceStatusLabels,
  getDictionary,
  roleLabels,
  sessionStatusLabels,
} from '@/lib/i18n/dictionaries';
import {
  calculatePercentage,
  formatDate,
  formatDateTime,
  localizedText,
} from '@/lib/utils';
import { PageHeader, StatCard, StatusBadge } from '@/components/ui/static';
import type { AttendanceStatus, SessionStatus } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function DashboardHomePage() {
  const [ctx, locale] = await Promise.all([requirePageAuth(), getServerLocale()]);
  const dict = getDictionary(locale);
  const dir = getDirection(locale);
  const ArrowIcon = dir === 'rtl' ? ArrowUpLeft : ArrowUpRight;
  const admin = createAdminClient();
  const isManager =
    ctx.profile.role === 'admin' || ctx.profile.role === 'supervisor';
  const nowIso = new Date().toISOString();

  const announcementsPromise = admin
    .from('announcements')
    .select('id, title, title_en, summary, summary_en, published_at, created_at, is_pinned')
    .eq('is_published', true)
    .or(`published_at.is.null,published_at.lte.${nowIso}`)
    .order('is_pinned', { ascending: false })
    .order('published_at', { ascending: false, nullsFirst: false })
    .limit(4);

  const upcomingActivitiesPromise = admin
    .from('activities')
    .select('id, title, title_en, activity_date, location, category, status')
    .in('status', ['upcoming', 'ongoing'])
    .order('activity_date', { ascending: true, nullsFirst: false })
    .limit(4);

  if (isManager) {
    const [
      { data: announcements },
      { data: upcomingActivities },
      { count: activeMembers },
      { count: totalMembers },
      { count: activeSessions },
      { count: totalSessions },
      { data: recentSessions },
      { count: totalRecords },
    ] = await Promise.all([
      announcementsPromise,
      upcomingActivitiesPromise,
      admin
        .from('profiles')
        .select('id', { count: 'exact', head: true })
        .eq('membership_status', 'active'),
      admin.from('profiles').select('id', { count: 'exact', head: true }),
      admin
        .from('attendance_sessions')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'active'),
      admin.from('attendance_sessions').select('id', { count: 'exact', head: true }),
      admin
        .from('attendance_sessions')
        .select('id, title, activity_name, session_date, status, qr_mode')
        .order('session_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(6),
      admin.from('attendance_records').select('id', { count: 'exact', head: true }),
    ]);

    const avgRate = calculatePercentage(
      totalRecords || 0,
      (totalSessions || 0) * (activeMembers || 0)
    );

    return (
      <div className="space-y-6">
        <PageHeader
          title={`${dict.dashboard.welcome} ${ctx.profile.full_name}`}
          subtitle={
            ctx.profile.role === 'admin'
              ? dict.dashboard.adminSubtitle
              : dict.dashboard.supervisorSubtitle
          }
          actions={
            <>
              <Link href="/dashboard/scanner" className="btn-secondary btn-sm">
                <ScanLine className="h-4 w-4" />
                {dict.dashboard.scanNow}
              </Link>
              {hasPermission(ctx, 'can_manage_attendance') && (
                <Link href="/dashboard/attendance" className="btn-primary btn-sm">
                  <Plus className="h-4 w-4" />
                  {dict.attendance.createSession}
                </Link>
              )}
            </>
          }
        />

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label={dict.members.activeMembers}
            value={activeMembers || 0}
            hint={`${dict.members.totalMembers}: ${totalMembers || 0}`}
            icon={Users}
            accent="navy"
          />
          <StatCard
            label={dict.dashboard.activeSessions}
            value={activeSessions || 0}
            hint={`${dict.reports.totalSessions}: ${totalSessions || 0}`}
            icon={QrCode}
            accent="green"
          />
          <StatCard
            label={dict.reports.totalCheckIns}
            value={totalRecords || 0}
            icon={CalendarCheck}
            accent="blue"
          />
          <StatCard
            label={dict.reports.averageRate}
            value={`${avgRate}%`}
            icon={Percent}
            accent="amber"
          />
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="card overflow-hidden lg:col-span-7">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="text-sm font-bold text-slate-900">
                {dict.dashboard.recentSessions}
              </h2>
              <Link
                href="/dashboard/attendance"
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700"
              >
                {dict.common.viewAll}
                <ArrowIcon className="h-3.5 w-3.5" />
              </Link>
            </div>
            {(recentSessions || []).length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                {dict.attendance.noSessions}
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {(recentSessions || []).map((s) => (
                  <Link
                    key={s.id}
                    href={`/dashboard/attendance/${s.id}`}
                    className="flex items-center justify-between gap-4 px-5 py-3.5 transition hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {s.title}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {s.activity_name} · {formatDate(s.session_date, locale)}
                      </p>
                    </div>
                    <StatusBadge
                      tone={
                        s.status === 'active'
                          ? 'green'
                          : s.status === 'scheduled'
                            ? 'amber'
                            : 'slate'
                      }
                    >
                      {sessionStatusLabels[locale][s.status as SessionStatus]}
                    </StatusBadge>
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-6 lg:col-span-5">
            <div className="card overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Megaphone className="h-4 w-4 text-brand-600" />
                  {dict.dashboard.latestAnnouncements}
                </h2>
                <Link
                  href="/dashboard/announcements"
                  className="text-xs font-semibold text-brand-600 hover:text-brand-700"
                >
                  {dict.common.viewAll}
                </Link>
              </div>
              <div className="divide-y divide-slate-100">
                {(announcements || []).length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-500">
                    {dict.announcements.noItems}
                  </p>
                ) : (
                  (announcements || []).map((a) => (
                    <div key={a.id} className="px-5 py-3">
                      <p className="line-clamp-1 text-sm font-semibold text-slate-900">
                        {localizedText(locale, a.title, a.title_en)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {formatDate(a.published_at || a.created_at, locale)}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="card overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <CalendarDays className="h-4 w-4 text-brand-600" />
                  {dict.dashboard.upcomingActivities}
                </h2>
              </div>
              <div className="divide-y divide-slate-100">
                {(upcomingActivities || []).length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-500">
                    {dict.activities.noItems}
                  </p>
                ) : (
                  (upcomingActivities || []).map((act) => (
                    <div key={act.id} className="px-5 py-3">
                      <p className="text-sm font-semibold text-slate-900">
                        {localizedText(locale, act.title, act.title_en)}
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                        {act.activity_date && (
                          <span>{formatDate(act.activity_date, locale)}</span>
                        )}
                        {act.location && (
                          <span className="inline-flex items-center gap-0.5">
                            <MapPin className="h-3 w-3" />
                            {act.location}
                          </span>
                        )}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Personal Member Dashboard (single parallel round-trip)
  const [
    { data: announcements },
    { data: upcomingActivities },
    { data: myRecords },
    { count: eligibleSessionsCount },
    { count: totalAttendedCount },
  ] = await Promise.all([
    announcementsPromise,
    upcomingActivitiesPromise,
    admin
      .from('attendance_records')
      .select(
        'id, status, attended_at, session:attendance_sessions(id, title, activity_name, session_date)'
      )
      .eq('member_id', ctx.profile.id)
      .order('attended_at', { ascending: false })
      .limit(6),
    admin
      .from('attendance_sessions')
      .select('id', { count: 'exact', head: true })
      .gte('session_date', ctx.profile.joined_at),
    admin
      .from('attendance_records')
      .select('id', { count: 'exact', head: true })
      .eq('member_id', ctx.profile.id),
  ]);

  const attended = totalAttendedCount || 0;
  const eligible = Math.max(eligibleSessionsCount || 0, attended);
  const rate = calculatePercentage(attended, eligible);

  return (
    <div className="space-y-6">
      {/* Welcome Banner with prominent QR Scanner CTA */}
      <div className="rounded-2xl bg-brand-950 p-6 text-white sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-brand-100">
              <span>{roleLabels[locale][ctx.profile.role]}</span>
              <span>·</span>
              <span dir="ltr" className="font-mono font-bold">
                {ctx.profile.membership_id}
              </span>
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
              {dict.dashboard.welcome} {ctx.profile.full_name}
            </h1>
            <p className="mt-1.5 text-sm text-slate-300">
              {dict.dashboard.memberSubtitle}
            </p>
          </div>
          <Link
            href="/dashboard/scanner"
            className="btn bg-brand-600 px-5 py-3 text-sm font-semibold text-white hover:bg-brand-500 shrink-0"
          >
            <ScanLine className="h-5 w-5" />
            {dict.dashboard.scanNow}
          </Link>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label={dict.dashboard.totalAttendance}
          value={attended}
          icon={CalendarCheck}
          accent="green"
        />
        <StatCard
          label={dict.dashboard.totalSessionsAvailable}
          value={eligible}
          icon={CalendarDays}
          accent="blue"
        />
        <StatCard
          label={dict.dashboard.personalRate}
          value={`${rate}%`}
          icon={Percent}
          accent="navy"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="card overflow-hidden lg:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h2 className="text-sm font-bold text-slate-900">
              {dict.dashboard.recentAttendance}
            </h2>
            <Link
              href="/dashboard/my-attendance"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600"
            >
              {dict.common.viewAll}
              <ArrowIcon className="h-3.5 w-3.5" />
            </Link>
          </div>
          {(myRecords || []).length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">
              {dict.common.noData}
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {(myRecords || []).map((r) => {
                const sess = r.session as unknown as {
                  title?: string;
                  activity_name?: string;
                } | null;
                return (
                  <div
                    key={r.id}
                    className="flex items-center justify-between gap-4 px-5 py-3.5"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {sess?.title || '—'}
                      </p>
                      <p className="text-xs text-slate-500">
                        {formatDateTime(r.attended_at, locale)}
                      </p>
                    </div>
                    <StatusBadge
                      tone={
                        r.status === 'present'
                          ? 'green'
                          : r.status === 'late'
                            ? 'amber'
                            : 'blue'
                      }
                    >
                      {attendanceStatusLabels[locale][r.status as AttendanceStatus]}
                    </StatusBadge>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="space-y-6 lg:col-span-5">
          <div className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="text-sm font-bold text-slate-900">
                {dict.dashboard.latestAnnouncements}
              </h2>
              <Link
                href="/dashboard/announcements"
                className="text-xs font-semibold text-brand-600"
              >
                {dict.common.viewAll}
              </Link>
            </div>
            <div className="divide-y divide-slate-100">
              {(announcements || []).length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-500">
                  {dict.announcements.noItems}
                </p>
              ) : (
                (announcements || []).map((a) => (
                  <div key={a.id} className="px-5 py-3">
                    <p className="text-sm font-semibold text-slate-900">
                      {localizedText(locale, a.title, a.title_en)}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">
                      {localizedText(locale, a.summary, a.summary_en)}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="card overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-sm font-bold text-slate-900">
                {dict.dashboard.upcomingActivities}
              </h2>
            </div>
            <div className="divide-y divide-slate-100">
              {(upcomingActivities || []).length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-500">
                  {dict.activities.noItems}
                </p>
              ) : (
                (upcomingActivities || []).map((act) => (
                  <div key={act.id} className="px-5 py-3">
                    <p className="text-sm font-semibold text-slate-900">
                      {localizedText(locale, act.title, act.title_en)}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {formatDate(act.activity_date, locale)}
                      {act.location ? ` · ${act.location}` : ''}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
