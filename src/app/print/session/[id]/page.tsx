import { redirect } from 'next/navigation';
import { hasPermission, requirePageAuth } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { getTeamSettings } from '@/lib/data/public';
import { getServerLocale } from '@/lib/i18n/server';
import {
  attendanceMethodLabels,
  attendanceStatusLabels,
  roleLabels,
} from '@/lib/i18n/dictionaries';
import { calculatePercentage, formatDate, formatDateTime } from '@/lib/utils';
import { PrintToolbar } from '@/components/ui/PrintToolbar';
import type {
  AttendanceMethod,
  AttendanceStatus,
  UserRole,
} from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function PrintSessionSheetPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [{ id }, ctx, settings, locale] = await Promise.all([
    params,
    requirePageAuth(),
    getTeamSettings(),
    getServerLocale(),
  ]);

  if (
    !hasPermission(ctx, 'can_manage_attendance') &&
    !hasPermission(ctx, 'can_view_reports')
  ) {
    redirect('/dashboard');
  }

  const admin = createAdminClient();
  const [{ data: session }, { data: records }, { data: activeMembers }] =
    await Promise.all([
      admin
        .from('attendance_sessions')
        .select('*, creator:profiles!attendance_sessions_created_by_fkey(full_name)')
        .eq('id', id)
        .maybeSingle(),
      admin
        .from('attendance_records')
        .select(
          '*, member:profiles!attendance_records_member_id_fkey(id, full_name, membership_id, role, department)'
        )
        .eq('session_id', id)
        .order('attended_at'),
      admin
        .from('profiles')
        .select('id, full_name, membership_id, role, department')
        .eq('membership_status', 'active')
        .order('full_name'),
    ]);

  if (!session) redirect('/dashboard/attendance');

  const allowedDepts =
    ctx.profile.role === 'supervisor' ? ctx.permissions.allowed_departments : [];
  const inScope = (dept: string | null | undefined) =>
    allowedDepts.length === 0 || Boolean(dept && allowedDepts.includes(dept));

  const scopedRecords = (records || []).filter((r) => inScope(r.member?.department));
  const scopedActive = (activeMembers || []).filter((m) => inScope(m.department));
  const presentIds = new Set(scopedRecords.map((r) => r.member_id));
  const absentMembers = scopedActive.filter((m) => !presentIds.has(m.id));
  const pct = calculatePercentage(scopedRecords.length, scopedActive.length);
  const isAr = locale === 'ar';

  return (
    <div data-force-light="true" className="min-h-screen bg-slate-100 print:bg-white">
      <PrintToolbar backHref={`/dashboard/attendance/${id}`} />

      <div className="mx-auto my-8 max-w-[210mm] rounded-2xl bg-white p-8 shadow-lg print:my-0 print:max-w-none print:rounded-none print:p-0 print:shadow-none">
        <div className="flex items-center justify-between rounded-xl bg-brand-900 px-6 py-4 text-white">
          <div className="flex items-center gap-3">
            <img
              src={settings.logo_url || '/brand/hu-one-logo.svg'}
              alt={settings.team_name}
              className="h-12 w-12 rounded-lg bg-white object-contain p-1"
            />
            <div>
              <p className="text-lg font-bold">{settings.team_name_ar}</p>
              <p className="font-latin text-xs font-semibold text-brand-200">
                <span dir="ltr" className="inline-block">
                  {settings.team_name}
                </span>
              </p>
            </div>
          </div>
          <div className="text-end">
            <h1 className="text-base font-bold">
              {isAr ? 'كشف حضور جلسة' : 'Session Attendance Sheet'}
            </h1>
            <p className="text-xs text-brand-200">{session.title}</p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="text-slate-500">{isAr ? 'النشاط' : 'Activity'}</p>
            <p className="mt-1 font-bold text-slate-900">{session.activity_name}</p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="text-slate-500">{isAr ? 'التاريخ' : 'Date'}</p>
            <p className="mt-1 font-bold text-slate-900">
              {formatDate(session.session_date, locale)}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="text-slate-500">{isAr ? 'الحضور / الغياب' : 'Present / Absent'}</p>
            <p className="mt-1 font-bold text-slate-900 tabular-nums">
              {scopedRecords.length} / {absentMembers.length}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="text-slate-500">{isAr ? 'نسبة الحضور' : 'Rate'}</p>
            <p className="mt-1 font-bold text-brand-700 tabular-nums">{pct}%</p>
          </div>
        </div>

        <table className="mt-6 w-full border-collapse text-xs">
          <thead>
            <tr className="bg-brand-600 text-white">
              <th className="border border-brand-700 px-2.5 py-2 text-center">#</th>
              <th className="border border-brand-700 px-2.5 py-2 text-start">
                {isAr ? 'رقم العضوية' : 'ID'}
              </th>
              <th className="border border-brand-700 px-2.5 py-2 text-start">
                {isAr ? 'الاسم الكامل' : 'Member Name'}
              </th>
              <th className="border border-brand-700 px-2.5 py-2 text-start">
                {isAr ? 'الدور' : 'Role'}
              </th>
              <th className="border border-brand-700 px-2.5 py-2 text-center">
                {isAr ? 'الحالة' : 'Status'}
              </th>
              <th className="border border-brand-700 px-2.5 py-2 text-start">
                {isAr ? 'وقت التسجيل' : 'Timestamp'}
              </th>
              <th className="border border-brand-700 px-2.5 py-2 text-start">
                {isAr ? 'الطريقة' : 'Method'}
              </th>
            </tr>
          </thead>
          <tbody>
            {scopedRecords.map((r, idx) => (
              <tr key={r.id} className={idx % 2 === 1 ? 'bg-slate-50' : ''}>
                <td className="border border-slate-200 px-2.5 py-1.5 text-center tabular-nums">
                  {idx + 1}
                </td>
                <td dir="ltr" className="border border-slate-200 px-2.5 py-1.5 font-mono">
                  {r.member?.membership_id || '—'}
                </td>
                <td className="border border-slate-200 px-2.5 py-1.5 font-medium">
                  {r.member?.full_name || '—'}
                </td>
                <td className="border border-slate-200 px-2.5 py-1.5">
                  {r.member ? roleLabels[locale][r.member.role as UserRole] : '—'}
                </td>
                <td className="border border-slate-200 px-2.5 py-1.5 text-center font-semibold text-emerald-700">
                  {attendanceStatusLabels[locale][r.status as AttendanceStatus]}
                </td>
                <td className="border border-slate-200 px-2.5 py-1.5 tabular-nums">
                  {formatDateTime(r.attended_at, locale)}
                </td>
                <td className="border border-slate-200 px-2.5 py-1.5">
                  {attendanceMethodLabels[locale][r.attendance_method as AttendanceMethod]}
                </td>
              </tr>
            ))}
            {absentMembers.map((m, idx) => (
              <tr key={m.id} className="bg-red-50/30">
                <td className="border border-slate-200 px-2.5 py-1.5 text-center tabular-nums">
                  {scopedRecords.length + idx + 1}
                </td>
                <td dir="ltr" className="border border-slate-200 px-2.5 py-1.5 font-mono">
                  {m.membership_id}
                </td>
                <td className="border border-slate-200 px-2.5 py-1.5">{m.full_name}</td>
                <td className="border border-slate-200 px-2.5 py-1.5">
                  {roleLabels[locale][m.role as UserRole]}
                </td>
                <td className="border border-slate-200 px-2.5 py-1.5 text-center font-semibold text-red-700">
                  {attendanceStatusLabels[locale].absent}
                </td>
                <td className="border border-slate-200 px-2.5 py-1.5">—</td>
                <td className="border border-slate-200 px-2.5 py-1.5">—</td>
              </tr>
            ))}
          </tbody>
        </table>

        <footer className="mt-8 flex items-center justify-between border-t border-slate-200 pt-3 text-[11px] text-slate-500">
          <span>
            {isAr ? 'تاريخ الإصدار' : 'Generated'}:{' '}
            {formatDateTime(new Date(), locale)}
          </span>
          <span>
            {settings.team_name_ar} ({settings.team_name})
          </span>
        </footer>
      </div>
    </div>
  );
}
