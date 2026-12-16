declare global {
  interface Window {
    __HU_ONE_ENV__?: {
      url?: string;
      anonKey?: string;
    };
  }
}

function readPublicUrl(): string | undefined {
  const buildVal = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (buildVal) return buildVal;
  if (typeof window !== 'undefined') {
    return window.__HU_ONE_ENV__?.url?.trim();
  }
  return process.env['NEXT_PUBLIC_SUPABASE_URL']?.trim();
}

function readPublicAnonKey(): string | undefined {
  const buildVal = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (buildVal) return buildVal;
  if (typeof window !== 'undefined') {
    return window.__HU_ONE_ENV__?.anonKey?.trim();
  }
  return process.env['NEXT_PUBLIC_SUPABASE_ANON_KEY']?.trim();
}

export function isSupabaseConfigured(): boolean {
  return Boolean(readPublicUrl() && readPublicAnonKey());
}

export function isSupabaseAdminConfigured(): boolean {
  return Boolean(
    isSupabaseConfigured() && process.env['SUPABASE_SERVICE_ROLE_KEY']?.trim()
  );
}

export function getPublicSupabaseEnv(): { url: string; anonKey: string } {
  const url = readPublicUrl();
  const anonKey = readPublicAnonKey();
  if (!url || !anonKey) {
    throw new Error(
      'Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY environment variables.'
    );
  }
  return { url, anonKey };
}

export function getServiceRoleKey(): string {
  if (typeof window !== 'undefined') {
    throw new Error('SECURITY: Service role key cannot be accessed on the client.');
  }
  const key = process.env['SUPABASE_SERVICE_ROLE_KEY']?.trim();
  if (!key) {
    throw new Error('Missing SUPABASE_SERVICE_ROLE_KEY environment variable.');
  }
  return key;
}
