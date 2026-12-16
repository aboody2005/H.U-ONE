import { createAdminClient } from '@/lib/supabase/admin';
import { isSupabaseAdminConfigured } from '@/lib/supabase/env';

const memoryBuckets = new Map<string, { count: number; expiresAt: number }>();

function checkMemoryRateLimit(
  key: string,
  limit: number,
  windowSeconds: number
): boolean {
  const now = Date.now();
  const existing = memoryBuckets.get(key);
  if (!existing || existing.expiresAt < now) {
    memoryBuckets.set(key, { count: 1, expiresAt: now + windowSeconds * 1000 });
    return true;
  }
  existing.count += 1;
  return existing.count <= limit;
}

/**
 * Serverless-safe distributed rate limit backed by PostgreSQL RPC `check_rate_limit`.
 * Falls back to an in-memory bucket only if the DB RPC is temporarily unavailable.
 */
export async function enforceRateLimit(
  key: string,
  limit: number,
  windowSeconds: number
): Promise<boolean> {
  if (!isSupabaseAdminConfigured()) {
    return checkMemoryRateLimit(key, limit, windowSeconds);
  }
  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc('check_rate_limit', {
      p_key: key,
      p_limit: limit,
      p_window_seconds: windowSeconds,
    });
    if (error || typeof data !== 'boolean') {
      return checkMemoryRateLimit(key, limit, windowSeconds);
    }
    return data;
  } catch {
    return checkMemoryRateLimit(key, limit, windowSeconds);
  }
}
