import { NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';

export async function GET(request: Request) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (ctx.profile.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const action = searchParams.get('action')?.trim() || '';
  const entityType = searchParams.get('entity_type')?.trim() || '';
  const limit = Math.min(200, Math.max(10, Number(searchParams.get('limit') || 100)));

  const admin = createAdminClient();
  let query = admin
    .from('audit_logs')
    .select('*, actor:profiles!audit_logs_actor_id_fkey(id, full_name, membership_id, role)')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (action) query = query.ilike('action', `%${action}%`);
  if (entityType) query = query.eq('entity_type', entityType);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ logs: data || [] });
}
