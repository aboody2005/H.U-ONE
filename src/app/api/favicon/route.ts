import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getPublicSupabaseEnv, isSupabaseConfigured } from '@/lib/supabase/env';
import { isValidSafeUrl } from '@/lib/utils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function defaultSvgResponse(request: Request, cacheControl: string) {
  const res = NextResponse.redirect(new URL('/brand/hu-one-logo.svg', request.url), 307);
  res.headers.set('Cache-Control', cacheControl);
  return res;
}

function inferContentType(url: string, headerType: string | null): string {
  const normalized = (headerType || '').split(';')[0].trim().toLowerCase();
  if (
    normalized === 'image/png' ||
    normalized === 'image/jpeg' ||
    normalized === 'image/webp' ||
    normalized === 'image/svg+xml' ||
    normalized === 'image/x-icon'
  ) {
    return normalized;
  }
  const clean = url.split('?')[0].toLowerCase();
  if (clean.endsWith('.png')) return 'image/png';
  if (clean.endsWith('.jpg') || clean.endsWith('.jpeg')) return 'image/jpeg';
  if (clean.endsWith('.webp')) return 'image/webp';
  return 'image/svg+xml';
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const hasVersion = Boolean(searchParams.get('v'));
  const cacheControl = hasVersion
    ? 'public, max-age=3600, s-maxage=300, stale-while-revalidate=60'
    : 'public, max-age=60, must-revalidate';

  if (!isSupabaseConfigured()) {
    return defaultSvgResponse(request, cacheControl);
  }

  try {
    const { url, anonKey } = getPublicSupabaseEnv();
    const supabase = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data } = await supabase
      .from('team_settings')
      .select('logo_url')
      .eq('id', 1)
      .maybeSingle<{ logo_url: string | null }>();

    const logoUrl = data?.logo_url;
    if (!isValidSafeUrl(logoUrl)) {
      return defaultSvgResponse(request, cacheControl);
    }

    // Only proxy images hosted on our configured Supabase project
    const parsedLogo = new URL(logoUrl!);
    const supabaseHost = new URL(url).hostname;
    if (parsedLogo.hostname !== supabaseHost) {
      return defaultSvgResponse(request, cacheControl);
    }

    const upstream = await fetch(logoUrl!, {
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });

    if (!upstream.ok) {
      return defaultSvgResponse(request, 'no-cache');
    }

    const bytes = await upstream.arrayBuffer();
    if (bytes.byteLength === 0 || bytes.byteLength > 3 * 1024 * 1024) {
      return defaultSvgResponse(request, 'no-cache');
    }

    const contentType = inferContentType(logoUrl!, upstream.headers.get('content-type'));
    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': cacheControl,
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return defaultSvgResponse(request, 'no-cache');
  }
}
