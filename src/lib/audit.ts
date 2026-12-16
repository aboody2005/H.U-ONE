import { createAdminClient } from '@/lib/supabase/admin';
import { isSupabaseAdminConfigured } from '@/lib/supabase/env';

interface AuditLogInput {
  actorId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: Record<string, unknown>;
  ipAddress?: string | null;
}

export async function writeAuditLog(input: AuditLogInput): Promise<void> {
  if (!isSupabaseAdminConfigured()) return;
  try {
    const admin = createAdminClient();
    const { error } = await admin.from('audit_logs').insert({
      actor_id: input.actorId,
      action: input.action,
      entity_type: input.entityType,
      entity_id: input.entityId ?? null,
      details: input.details ?? {},
      ip_address: input.ipAddress ?? null,
    });
    if (error) {
      console.error('[audit_logs] Failed to write entry:', error.message);
    }
  } catch (err) {
    console.error('[audit_logs] Unexpected error:', err);
  }
}
