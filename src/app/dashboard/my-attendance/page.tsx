import { requirePageAuth } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { calculatePercentage } from '@/lib/utils';
import { MyAttendanceClient } from './MyAttendanceClient';
import type { AttendanceRecord } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function MyAttendancePage() {
  const ctx = await requirePageAuth();
  const admin = createAdminClient();

  const [{ data: records }, { count: totalSessions }] = await Promise.all([
    admin
      .from('attendance_records')
      .select(
        '*, session:attendance_sessions(id, title, activity_name, session_date, location, status)'
      )
      .eq('member_id', ctx.profile.id)
      .order('attended_at', { ascending: false }),
    admin
      .from('attendance_sessions')
      .select('id', { count: 'exact', head: true })
      .gte('session_date', ctx.profile.joined_at),
  ]);

  const list = (records || []) as AttendanceRecord[];
  const eligible = Math.max(totalSessions || 0, list.length);

  return (
    <MyAttendanceClient
      records={list}
      stats={{
        attended_count: list.length,
        total_sessions: eligible,
        absent_count: Math.max(0, eligible - list.length),
        attendance_percentage: calculatePercentage(list.length, eligible),
      }}
    />
  );
}
