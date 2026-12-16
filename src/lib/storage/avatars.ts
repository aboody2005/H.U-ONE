import { createAdminClient } from '@/lib/supabase/admin';
import { isSupabaseAdminConfigured } from '@/lib/supabase/env';

const signedUrlCache = new Map<string, { url: string; expiresAt: number }>();

/**
 * Generates short-lived (1 hour) signed URLs for private member avatar paths,
 * caching entries in memory for half their TTL to avoid redundant Storage calls.
 */
export async function signAvatarUrls(
  paths: Array<string | null | undefined>,
  expiresInSeconds = 3600
): Promise<Record<string, string>> {
  const result: Record<string, string> = {};
  const now = Date.now();
  const toSign: string[] = [];
  const seen = new Set<string>();

  for (const p of paths) {
    if (typeof p !== 'string' || p.trim().length === 0 || seen.has(p)) continue;
    seen.add(p);
    if (p.startsWith('http://') || p.startsWith('https://')) {
      result[p] = p;
      continue;
    }
    const cached = signedUrlCache.get(p);
    if (cached && cached.expiresAt > now) {
      result[p] = cached.url;
    } else {
      toSign.push(p);
    }
  }

  if (toSign.length === 0 || !isSupabaseAdminConfigured()) {
    return result;
  }

  try {
    const admin = createAdminClient();
    const { data, error } = await admin.storage
      .from('avatars')
      .createSignedUrls(toSign, expiresInSeconds);

    if (error || !data) return result;
    const cacheUntil = now + Math.max(60, Math.floor(expiresInSeconds / 2)) * 1000;
    for (const item of data) {
      if (item.path && item.signedUrl) {
        result[item.path] = item.signedUrl;
        signedUrlCache.set(item.path, { url: item.signedUrl, expiresAt: cacheUntil });
      }
    }
    // Bound cache size against unbounded growth
    if (signedUrlCache.size > 1000) {
      for (const [k, v] of signedUrlCache) {
        if (v.expiresAt <= now) signedUrlCache.delete(k);
      }
    }
  } catch (err) {
    console.error('[avatars] Failed to sign URLs:', err);
  }

  return result;
}
