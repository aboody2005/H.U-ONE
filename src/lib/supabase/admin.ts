import { createClient as createSupabaseClient, type SupabaseClient } from '@supabase/supabase-js';
import { getPublicSupabaseEnv, getServiceRoleKey } from './env';

let adminClient: SupabaseClient | null = null;
let cachedKey: string | null = null;

/**
 * SERVER-ONLY Supabase client authenticated with the service_role / secret key.
 * Reused across requests to preserve HTTP keep-alive connection pooling.
 * Bypasses RLS — ALWAYS verify caller authentication & RBAC before calling.
 */
export function createAdminClient(): SupabaseClient {
  if (typeof window !== 'undefined') {
    throw new Error('SECURITY: createAdminClient() must never run in the browser.');
  }
  const { url } = getPublicSupabaseEnv();
  const serviceRoleKey = getServiceRoleKey();
  const cacheKey = `${url}:${serviceRoleKey}`;

  if (!adminClient || cachedKey !== cacheKey) {
    adminClient = createSupabaseClient(url, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
    cachedKey = cacheKey;
  }

  return adminClient;
}
