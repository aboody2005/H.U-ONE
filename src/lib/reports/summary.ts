import { createAdminClient } from '@/lib/supabase/admin';
import { calculatePercentage } from '@/lib/utils';
import type { AuthContext } from '@/lib/auth/session';
import type { SessionStatus, UserRole } from '@/types/database';

export interface ReportSummaryData {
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

export async function getReportSummary(
  ctx: AuthContext,
  options?: { from?: string; to?: string }
): Promise<ReportSummaryData> {
  const from = options?.from?.trim() || '';
  const to = options?.to?.trim() || '';

  const admin = createAdminClient();
  let sessionsQuery = admin
    .from('attendance_sessions')
    .select('id, title, activity_name, session_date, location, status, qr_mode, created_at')
    .order('session_date', { ascending: false });

  if (/^\d{4}-\d{2}-\d{2}$/.test(from)) {
    sessionsQuery = sessionsQuery.gte('session_date', from);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(to)) {
    sessionsQuery = sessionsQuery.lte('session_date', to);
  }

  const [{ data: sessions }, { data: members }, { data: records }] =
    await Promise.all([
      sessionsQuery,
      admin
        .from('profiles')
        .select('id, full_name, membership_id, email, role, department, membership_status, joined_at')
        .order('full_name'),
      admin.from('attendance_records').select('session_id, member_id'),
    ]);

  const allowedDepts =
    ctx.profile.role === 'supervisor' ? ctx.permissions.allowed_departments : [];
  const inScope = (dept: string | null | undefined) =>
    allowedDepts.length === 0 || Boolean(dept && allowedDepts.includes(dept));

  const scopedMembers = (members || []).filter((m) => inScope(m.department));
  const activeMembers = scopedMembers.filter((m) => m.membership_status === 'active');
  const activeCount = activeMembers.length;

  const sessionList = sessions || [];
  const sessionIds = new Set(sessionList.map((s) => s.id));
  const memberIds = new Set(scopedMembers.map((m) => m.id));

  const scopedRecords = (records || []).filter(
    (r) => sessionIds.has(r.session_id) && memberIds.has(r.member_id)
  );

  const countBySession = new Map<string, number>();
  const countByMember = new Map<string, number>();
  for (const r of scopedRecords) {
    countBySession.set(r.session_id, (countBySession.get(r.session_id) || 0) + 1);
    countByMember.set(r.member_id, (countByMember.get(r.member_id) || 0) + 1);
  }

  const sessionBreakdown = sessionList.map((s) => {
    const present = countBySession.get(s.id) || 0;
    return {
      id: s.id,
      title: s.title,
      activity_name: s.activity_name,
      session_date: s.session_date,
      status: s.status as SessionStatus,
      present_count: present,
      absent_count: Math.max(0, activeCount - present),
      total_active: activeCount,
      attendance_percentage: calculatePercentage(present, activeCount),
    };
  });

  const memberSummary = activeMembers
    .map((m) => {
      const attended = countByMember.get(m.id) || 0;
      const total = sessionList.length;
      return {
        id: m.id,
        full_name: m.full_name,
        membership_id: m.membership_id,
        email: m.email,
        role: m.role as UserRole,
        department: m.department,
        attended_count: attended,
        absent_count: Math.max(0, total - attended),
        total_sessions: total,
        attendance_percentage: calculatePercentage(attended, total),
      };
    })
    .sort((a, b) => b.attendance_percentage - a.attendance_percentage);

  const totalSessions = sessionList.length;
  const totalCheckIns = scopedRecords.length;

  return {
    overview: {
      total_sessions: totalSessions,
      total_check_ins: totalCheckIns,
      active_members: activeCount,
      total_members: scopedMembers.length,
      average_attendance_rate:
        totalSessions > 0 && activeCount > 0
          ? calculatePercentage(totalCheckIns, totalSessions * activeCount)
          : 0,
    },
    sessions: sessionBreakdown,
    members: memberSummary,
  };
}
