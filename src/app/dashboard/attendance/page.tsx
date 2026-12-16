import { redirect } from 'next/navigation';
import { hasPermission, requirePageAuth } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { calculatePercentage } from '@/lib/utils';
import { AttendanceListClient } from './AttendanceListClient';
import type { AttendanceSession } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function AttendancePage() {
  const ctx = await requirePageAuth();
  if (
    !hasPermission(ctx, 'can_manage_attendance') &&
    !hasPermission(ctx, 'can_view_reports')
  ) {
    redirect('/dashboard');
  }

  const admin = createAdminClient();
  const [{ data: activities }, { data: sessions }, { count: totalActive }, { data: recordCounts }] =
    await Promise.all([
      admin
        .from('activities')
        .select('id, title, activity_date, location')
        .order('activity_date', { ascending: false, nullsFirst: false })
        .limit(50),
      admin
        .from('attendance_sessions')
        .select(
          '*, creator:profiles!attendance_sessions_created_by_fkey(id, full_name, membership_id, role)'
        )
        .order('session_date', { ascending: false })
        .order('created_at', { ascending: false }),
      admin
        .from('profiles')
        .select('id', { count: 'exact', head: true })
        .eq('membership_status', 'active'),
      admin.from('attendance_records').select('session_id'),
    ]);

  const countMap = new Map<string, number>();
  for (const row of recordCounts || []) {
    countMap.set(row.session_id, (countMap.get(row.session_id) || 0) + 1);
  }
  const activeMembers = totalActive || 0;
  const initialSessions: AttendanceSession[] = (sessions || []).map((s) => {
    const present = countMap.get(s.id) || 0;
    return {
      ...s,
      present_count: present,
      total_active_members: activeMembers,
      attendance_percentage: calculatePercentage(present, activeMembers),
    } as AttendanceSession;
  });

  return (
    <AttendanceListClient
      canManage={hasPermission(ctx, 'can_manage_attendance')}
      activities={activities || []}
      initialSessions={initialSessions}
    />
  );
}
