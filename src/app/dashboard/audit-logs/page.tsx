import { requirePageAdmin } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { AuditLogsClient } from './AuditLogsClient';
import type { AuditLog } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function AuditLogsPage() {
  await requirePageAdmin();
  const admin = createAdminClient();
  const { data } = await admin
    .from('audit_logs')
    .select('*, actor:profiles!audit_logs_actor_id_fkey(id, full_name, membership_id, role)')
    .order('created_at', { ascending: false })
    .limit(150);

  return <AuditLogsClient initialLogs={(data || []) as AuditLog[]} />;
}
