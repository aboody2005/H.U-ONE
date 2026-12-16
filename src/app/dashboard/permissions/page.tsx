import { requirePageAdmin } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { PermissionsClient } from './PermissionsClient';
import type { RolePermissionsRow, SupervisorPermissionsRow } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function PermissionsPage() {
  await requirePageAdmin();
  const admin = createAdminClient();
  const [{ data: defaults }, { data: supervisors }, { data: overrides }] =
    await Promise.all([
      admin.from('role_permissions').select('*').eq('role', 'supervisor').maybeSingle(),
      admin
        .from('profiles')
        .select('id, full_name, email, membership_id, department, membership_status')
        .eq('role', 'supervisor')
        .order('full_name'),
      admin.from('supervisor_permissions').select('*'),
    ]);

  return (
    <PermissionsClient
      initialData={{
        defaults: (defaults as RolePermissionsRow | null) ?? null,
        supervisors: supervisors || [],
        overrides: (overrides || []) as SupervisorPermissionsRow[],
      }}
    />
  );
}
