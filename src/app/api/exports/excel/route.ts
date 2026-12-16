import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
import { getAuthContext, hasPermission } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { getTeamSettings } from '@/lib/data/public';
import { buildStyledExcelReport } from '@/lib/export/excel';
import { isValidLocale } from '@/lib/i18n/config';
import {
  attendanceMethodLabels,
  attendanceStatusLabels,
  memberStatusLabels,
  roleLabels,
  sessionStatusLabels,
} from '@/lib/i18n/dictionaries';
import { writeAuditLog } from '@/lib/audit';
import {
  calculatePercentage,
  formatDate,
  formatDateTime,
  getClientIp,
} from '@/lib/utils';
import type {
  AttendanceMethod,
  AttendanceStatus,
  Locale,
  MembershipStatus,
  SessionStatus,
  UserRole,
} from '@/types/database';

export async function GET(request: Request) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!hasPermission(ctx, 'can_export_reports')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const type = searchParams.get('type') || 'overall';
  const id = searchParams.get('id') || '';
  const from = searchParams.get('from') || '';
  const to = searchParams.get('to') || '';
  const localeParam = searchParams.get('locale');
  const locale: Locale = isValidLocale(localeParam) ? localeParam : 'ar';
  const isAr = locale === 'ar';

  const [settings, admin] = await Promise.all([
    getTeamSettings(),
    Promise.resolve(createAdminClient()),
  ]);

  const allowedDepts =
    ctx.profile.role === 'supervisor' ? ctx.permissions.allowed_departments : [];
  const inScope = (dept: string | null | undefined) =>
    allowedDepts.length === 0 || Boolean(dept && allowedDepts.includes(dept));

  const dateStamp = new Date().toISOString().slice(0, 10);
  let bytes: Uint8Array;
  let filename = `hu-one-report-${dateStamp}.xlsx`;

  if (type === 'members') {
    const { data: members } = await admin
      .from('profiles')
      .select('*')
      .order('membership_id');

    const scoped = (members || []).filter((m) => inScope(m.department));
    const activeCount = scoped.filter((m) => m.membership_status === 'active').length;

    bytes = await buildStyledExcelReport({
      sheetName: isAr ? 'الأعضاء' : 'Members',
      title: isAr ? 'قائمة أعضاء الفريق' : 'Team Member Directory',
      locale,
      settings,
      meta: [
        { label: isAr ? 'إجمالي الأعضاء' : 'Total Members', value: scoped.length },
        { label: isAr ? 'النشطون' : 'Active', value: activeCount },
        { label: isAr ? 'غير النشطين' : 'Inactive', value: scoped.length - activeCount },
      ],
      columns: [
        { header: '#', key: 'idx', width: 6, align: 'center' },
        { header: isAr ? 'رقم العضوية' : 'Membership ID', key: 'membership_id', width: 16, align: 'center' },
        { header: isAr ? 'الاسم الكامل' : 'Full Name', key: 'full_name', width: 26 },
        { header: isAr ? 'البريد الإلكتروني' : 'Email', key: 'email', width: 28 },
        { header: isAr ? 'الهاتف' : 'Phone', key: 'phone', width: 18 },
        { header: isAr ? 'الدور' : 'Role', key: 'role', width: 16 },
        { header: isAr ? 'الحالة' : 'Status', key: 'status', width: 14, align: 'center' },
        { header: isAr ? 'القسم' : 'Department', key: 'department', width: 18 },
        { header: isAr ? 'تاريخ الانضمام' : 'Joined', key: 'joined_at', width: 15, align: 'center' },
      ],
      rows: scoped.map((m, idx) => ({
        idx: idx + 1,
        membership_id: m.membership_id,
        full_name: m.full_name,
        email: m.email,
        phone: m.phone || '—',
        role: roleLabels[locale][m.role as UserRole] || m.role,
        status: memberStatusLabels[locale][m.membership_status as MembershipStatus] || m.membership_status,
        department: m.department || '—',
        joined_at: formatDate(m.joined_at, locale),
      })),
    });
    filename = `hu-one-members-${dateStamp}.xlsx`;
  } else if (type === 'session' && id) {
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

    if (!session) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 });
    }

    const scopedRecords = (records || []).filter((r) => inScope(r.member?.department));
    const scopedActive = (activeMembers || []).filter((m) => inScope(m.department));
    const presentIds = new Set(scopedRecords.map((r) => r.member_id));
    const absentMembers = scopedActive.filter((m) => !presentIds.has(m.id));
    const pct = calculatePercentage(scopedRecords.length, scopedActive.length);

    const rows = [
      ...scopedRecords.map((r) => ({
        membership_id: r.member?.membership_id || '—',
        full_name: r.member?.full_name || '—',
        role: r.member ? roleLabels[locale][r.member.role as UserRole] : '—',
        department: r.member?.department || '—',
        status: attendanceStatusLabels[locale][r.status as AttendanceStatus] || r.status,
        attended_at: formatDateTime(r.attended_at, locale),
        method: attendanceMethodLabels[locale][r.attendance_method as AttendanceMethod] || r.attendance_method,
        note: r.note || '—',
      })),
      ...absentMembers.map((m) => ({
        membership_id: m.membership_id,
        full_name: m.full_name,
        role: roleLabels[locale][m.role as UserRole],
        department: m.department || '—',
        status: attendanceStatusLabels[locale].absent,
        attended_at: '—',
        method: '—',
        note: '—',
      })),
    ];

    bytes = await buildStyledExcelReport({
      sheetName: isAr ? 'كشف الحضور' : 'Attendance',
      title: `${isAr ? 'تقرير حضور جلسة' : 'Session Attendance'}: ${session.title}`,
      subtitle: `${session.activity_name} — ${formatDate(session.session_date, locale)}`,
      locale,
      settings,
      meta: [
        { label: isAr ? 'النشاط' : 'Activity', value: session.activity_name },
        { label: isAr ? 'التاريخ' : 'Date', value: formatDate(session.session_date, locale) },
        { label: isAr ? 'الموقع' : 'Location', value: session.location || '—' },
        { label: isAr ? 'الحالة' : 'Status', value: sessionStatusLabels[locale][session.status as SessionStatus] },
        { label: isAr ? 'إجمالي النشطين' : 'Active Members', value: scopedActive.length },
        { label: isAr ? 'الحاضرون' : 'Present', value: scopedRecords.length },
        { label: isAr ? 'الغائبون' : 'Absent', value: absentMembers.length },
        { label: isAr ? 'نسبة الحضور' : 'Attendance %', value: `${pct}%` },
      ],
      columns: [
        { header: '#', key: 'idx', width: 6, align: 'center' },
        { header: isAr ? 'رقم العضوية' : 'Membership ID', key: 'membership_id', width: 16, align: 'center' },
        { header: isAr ? 'اسم العضو' : 'Member Name', key: 'full_name', width: 26 },
        { header: isAr ? 'الدور' : 'Role', key: 'role', width: 15 },
        { header: isAr ? 'القسم' : 'Department', key: 'department', width: 16 },
        { header: isAr ? 'حالة الحضور' : 'Status', key: 'status', width: 14, align: 'center' },
        { header: isAr ? 'وقت التسجيل' : 'Checked In At', key: 'attended_at', width: 22 },
        { header: isAr ? 'الطريقة' : 'Method', key: 'method', width: 18 },
        { header: isAr ? 'ملاحظات' : 'Notes', key: 'note', width: 22 },
      ],
      rows: rows.map((r, idx) => ({ idx: idx + 1, ...r })),
    });
    filename = `hu-one-session-${session.session_date}-${session.id.slice(0, 6)}.xlsx`;
  } else if (type === 'member' && id) {
    const [{ data: member }, { data: records }, { count: totalSessions }] =
      await Promise.all([
        admin.from('profiles').select('*').eq('id', id).maybeSingle(),
        admin
          .from('attendance_records')
          .select(
            '*, session:attendance_sessions(title, activity_name, session_date, location)'
          )
          .eq('member_id', id)
          .order('attended_at', { ascending: false }),
        admin
          .from('attendance_sessions')
          .select('id', { count: 'exact', head: true }),
      ]);

    if (!member) {
      return NextResponse.json({ error: 'Member not found' }, { status: 404 });
    }
    if (!inScope(member.department)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const attended = (records || []).length;
    const total = Math.max(totalSessions || 0, attended);

    bytes = await buildStyledExcelReport({
      sheetName: isAr ? 'حضور العضو' : 'Member Report',
      title: `${isAr ? 'تقرير حضور العضو' : 'Individual Attendance'}: ${member.full_name}`,
      subtitle: `${member.membership_id} — ${member.email}`,
      locale,
      settings,
      meta: [
        { label: isAr ? 'رقم العضوية' : 'Membership ID', value: member.membership_id },
        { label: isAr ? 'الدور' : 'Role', value: roleLabels[locale][member.role as UserRole] },
        { label: isAr ? 'القسم' : 'Department', value: member.department || '—' },
        { label: isAr ? 'نسبة الحضور' : 'Attendance %', value: `${calculatePercentage(attended, total)}%` },
        { label: isAr ? 'مرات الحضور' : 'Attended', value: attended },
        { label: isAr ? 'إجمالي الجلسات' : 'Total Sessions', value: total },
      ],
      columns: [
        { header: '#', key: 'idx', width: 6, align: 'center' },
        { header: isAr ? 'الجلسة' : 'Session', key: 'title', width: 28 },
        { header: isAr ? 'النشاط' : 'Activity', key: 'activity', width: 24 },
        { header: isAr ? 'التاريخ' : 'Date', key: 'date', width: 15, align: 'center' },
        { header: isAr ? 'الحالة' : 'Status', key: 'status', width: 14, align: 'center' },
        { header: isAr ? 'وقت التسجيل' : 'Checked In At', key: 'attended_at', width: 22 },
        { header: isAr ? 'الطريقة' : 'Method', key: 'method', width: 18 },
      ],
      rows: (records || []).map((r, idx) => ({
        idx: idx + 1,
        title: r.session?.title || '—',
        activity: r.session?.activity_name || '—',
        date: formatDate(r.session?.session_date, locale),
        status: attendanceStatusLabels[locale][r.status as AttendanceStatus] || r.status,
        attended_at: formatDateTime(r.attended_at, locale),
        method: attendanceMethodLabels[locale][r.attendance_method as AttendanceMethod] || r.attendance_method,
      })),
    });
    filename = `hu-one-member-${member.membership_id}-${dateStamp}.xlsx`;
  } else {
    // Overall team attendance report
    let sQuery = admin
      .from('attendance_sessions')
      .select('id, title, activity_name, session_date, status, qr_mode')
      .order('session_date', { ascending: false });
    if (/^\d{4}-\d{2}-\d{2}$/.test(from)) sQuery = sQuery.gte('session_date', from);
    if (/^\d{4}-\d{2}-\d{2}$/.test(to)) sQuery = sQuery.lte('session_date', to);

    const [{ data: sessions }, { data: members }, { data: records }] =
      await Promise.all([
        sQuery,
        admin
          .from('profiles')
          .select('id, full_name, membership_id, department, membership_status')
          .eq('membership_status', 'active')
          .order('full_name'),
        admin.from('attendance_records').select('session_id, member_id'),
      ]);

    const active = (members || []).filter((m) => inScope(m.department));
    const sList = sessions || [];
    const sIds = new Set(sList.map((s) => s.id));
    const mIds = new Set(active.map((m) => m.id));
    const scopedRecs = (records || []).filter(
      (r) => sIds.has(r.session_id) && mIds.has(r.member_id)
    );

    const countByMember = new Map<string, number>();
    for (const r of scopedRecs) {
      countByMember.set(r.member_id, (countByMember.get(r.member_id) || 0) + 1);
    }

    const avgRate = calculatePercentage(scopedRecs.length, sList.length * active.length);

    bytes = await buildStyledExcelReport({
      sheetName: isAr ? 'التقرير العام' : 'Overall Report',
      title: isAr ? 'التقرير العام لحضور الفريق' : 'Overall Team Attendance Report',
      subtitle:
        from || to
          ? `${from || '...'} — ${to || '...'}`
          : isAr
            ? 'جميع الجلسات المسجلة'
            : 'All recorded sessions',
      locale,
      settings,
      meta: [
        { label: isAr ? 'إجمالي الجلسات' : 'Total Sessions', value: sList.length },
        { label: isAr ? 'الأعضاء النشطون' : 'Active Members', value: active.length },
        { label: isAr ? 'إجمالي الحضور' : 'Total Check-Ins', value: scopedRecs.length },
        { label: isAr ? 'متوسط النسبة' : 'Average Rate', value: `${avgRate}%` },
      ],
      columns: [
        { header: '#', key: 'idx', width: 6, align: 'center' },
        { header: isAr ? 'رقم العضوية' : 'Membership ID', key: 'membership_id', width: 16, align: 'center' },
        { header: isAr ? 'الاسم الكامل' : 'Full Name', key: 'full_name', width: 26 },
        { header: isAr ? 'القسم' : 'Department', key: 'department', width: 18 },
        { header: isAr ? 'الجلسات المحضورة' : 'Attended', key: 'attended', width: 14, align: 'center' },
        { header: isAr ? 'الغائبة' : 'Absent', key: 'absent', width: 14, align: 'center' },
        { header: isAr ? 'الإجمالي' : 'Total', key: 'total', width: 12, align: 'center' },
        { header: isAr ? 'النسبة %' : 'Rate %', key: 'rate', width: 14, align: 'center' },
      ],
      rows: active.map((m, idx) => {
        const att = countByMember.get(m.id) || 0;
        return {
          idx: idx + 1,
          membership_id: m.membership_id,
          full_name: m.full_name,
          department: m.department || '—',
          attended: att,
          absent: Math.max(0, sList.length - att),
          total: sList.length,
          rate: `${calculatePercentage(att, sList.length)}%`,
        };
      }),
    });
    filename = `hu-one-overall-attendance-${dateStamp}.xlsx`;
  }

  await writeAuditLog({
    actorId: ctx.profile.id,
    action: 'export.excel_generated',
    entityType: 'report',
    entityId: id || type,
    details: { type, locale, from, to },
    ipAddress: getClientIp(request.headers),
  });

  return new NextResponse(Buffer.from(bytes), {
    headers: {
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  });
}
