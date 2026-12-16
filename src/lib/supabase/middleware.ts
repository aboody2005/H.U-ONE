import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { getPublicSupabaseEnv, isSupabaseConfigured } from './env';

const PROTECTED_PREFIXES = ['/dashboard', '/change-password', '/print'];
const AUTH_ROUTES = ['/login'];

function hasSupabaseAuthCookie(request: NextRequest): boolean {
  return request.cookies
    .getAll()
    .some((c) => c.name.startsWith('sb-') && c.name.includes('auth-token') && c.value.length > 0);
}

/**
 * Reads the unverified JWT `exp` purely as a cookie-refresh hint (never for
 * authorization). Every protected layout, page, and API route still runs full
 * server-side `supabase.auth.getUser()` verification.
 */
function tokenNeedsRefreshHint(request: NextRequest, bufferSeconds = 300): boolean {
  try {
    const authCookies = request.cookies
      .getAll()
      .filter((c) => c.name.startsWith('sb-') && c.name.includes('auth-token'))
      .sort((a, b) => a.name.localeCompare(b.name));

    if (authCookies.length === 0) return true;
    const combined = authCookies.map((c) => c.value).join('');
    let jsonStr = combined;
    if (combined.startsWith('base64-')) {
      const rawB64 = combined.slice(7).replace(/-/g, '+').replace(/_/g, '/');
      const padded = rawB64 + '='.repeat((4 - (rawB64.length % 4)) % 4);
      const bin = atob(padded);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      jsonStr = new TextDecoder().decode(bytes);
    } else if (combined.startsWith('%7B') || combined.startsWith('{')) {
      jsonStr = decodeURIComponent(combined);
    }
    const parsed = JSON.parse(jsonStr) as {
      access_token?: string;
      expires_at?: number;
    };
    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof parsed.expires_at === 'number') {
      return parsed.expires_at - nowSec < bufferSeconds;
    }
    if (typeof parsed.access_token === 'string') {
      const parts = parsed.access_token.split('.');
      if (parts.length === 3) {
        const rawPayload = parts[1].replace(/-/g, '+').replace(/_/g, '/');
        const payloadB64 = rawPayload + '='.repeat((4 - (rawPayload.length % 4)) % 4);
        const payload = JSON.parse(atob(payloadB64)) as { exp?: number };
        if (typeof payload.exp === 'number') {
          return payload.exp - nowSec < bufferSeconds;
        }
      }
    }
    return true;
  } catch {
    return true;
  }
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const { pathname, search } = request.nextUrl;

  if (!isSupabaseConfigured()) {
    if (
      pathname.startsWith('/dashboard') ||
      pathname.startsWith('/change-password') ||
      pathname.startsWith('/print')
    ) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = '/login';
      loginUrl.searchParams.set('error', 'not_configured');
      return NextResponse.redirect(loginUrl);
    }
    return supabaseResponse;
  }

  const isProtected = PROTECTED_PREFIXES.some((prefix) =>
    pathname.startsWith(prefix)
  );
  const isExternalScan = pathname.startsWith('/attendance/scan/');
  const isAuthRoute = AUTH_ROUTES.includes(pathname);
  const hasCookie = hasSupabaseAuthCookie(request);

  // Fast path: no auth cookie at all (0ms, zero remote calls)
  if (!hasCookie) {
    if (isProtected || isExternalScan) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = '/login';
      loginUrl.search = '';
      loginUrl.searchParams.set('next', `${pathname}${search}`);
      if (isExternalScan) {
        loginUrl.searchParams.set('reason', 'attendance_login');
      }
      return NextResponse.redirect(loginUrl);
    }
    return supabaseResponse;
  }

  // Skip remote auth checks on Next.js router prefetches (they only fetch static
  // loading shells; real page renders enforce requirePageAuth).
  if (request.headers.get('next-router-prefetch') === '1') {
    return supabaseResponse;
  }

  // Only hit Supabase Auth in middleware when the access token is near expiry
  // (so middleware can write refreshed Set-Cookie headers) or on /login redirect.
  // Protected pages themselves still perform full `getUser()` verification.
  if (!isAuthRoute && !tokenNeedsRefreshHint(request)) {
    return supabaseResponse;
  }

  const { url: supabaseUrl, anonKey: supabaseAnonKey } = getPublicSupabaseEnv();
  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(
          cookiesToSet: Array<{
            name: string;
            value: string;
            options: CookieOptions;
          }>
        ) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // IMPORTANT: Always use getUser() on the server rather than getSession()
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && (isProtected || isExternalScan)) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/login';
    loginUrl.search = '';
    loginUrl.searchParams.set('next', `${pathname}${search}`);
    if (isExternalScan) {
      loginUrl.searchParams.set('reason', 'attendance_login');
    }
    const redirectResponse = NextResponse.redirect(loginUrl);
    supabaseResponse.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie);
    });
    return redirectResponse;
  }

  if (user && isAuthRoute) {
    const nextParam = request.nextUrl.searchParams.get('next');
    const safeNext =
      nextParam &&
      nextParam.startsWith('/') &&
      !nextParam.startsWith('//') &&
      nextParam !== '/login'
        ? nextParam
        : '/dashboard';
    const destUrl = new URL(safeNext, request.url);
    const redirectResponse = NextResponse.redirect(destUrl);
    supabaseResponse.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie);
    });
    return redirectResponse;
  }

  return supabaseResponse;
}
