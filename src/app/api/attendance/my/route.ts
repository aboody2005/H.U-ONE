import { NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { calculatePercentage } from '@/lib/utils';

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const admin = createAdminClient();
  const [{ data: records, error }, { count: totalSessions }] = await Promise.all([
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

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const attended = (records || []).length;
  const eligible = Math.max(totalSessions || 0, attended);

  return NextResponse.json({
    records: records || [],
    stats: {
      attended_count: attended,
      total_sessions: eligible,
      absent_count: Math.max(0, eligible - attended),
      attendance_percentage: calculatePercentage(attended, eligible),
    },
  });
}
