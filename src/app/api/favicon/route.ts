import React from 'react';
import { ImageResponse } from 'next/og';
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

function circularSvgFallback(dataUri: string, cacheControl: string) {
  const safeUri = dataUri.replace(/"/g, '&quot;');
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">
  <defs>
    <clipPath id="c"><circle cx="64" cy="64" r="64"/></clipPath>
  </defs>
  <circle cx="64" cy="64" r="64" fill="#ffffff"/>
  <image href="${safeUri}" width="128" height="128" preserveAspectRatio="xMidYMid slice" clip-path="url(#c)"/>
</svg>`;
  return new NextResponse(svg, {
    status: 200,
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': cacheControl,
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const hasVersion = Boolean(searchParams.get('v'));
  const rawSize = Number(searchParams.get('size') || 128);
  const size = rawSize === 32 || rawSize === 64 || rawSize === 180 ? rawSize : 128;

  const cacheControl = hasVersion
    ? 'public, max-age=3600, s-maxage=300, stale-while-revalidate=60'
    : 'public, max-age=30, must-revalidate';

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

    const arrayBuf = await upstream.arrayBuffer();
    if (arrayBuf.byteLength === 0 || arrayBuf.byteLength > 3 * 1024 * 1024) {
      return defaultSvgResponse(request, 'no-cache');
    }

    const contentType = inferContentType(logoUrl!, upstream.headers.get('content-type'));
    const dataUri = `data:${contentType};base64,${Buffer.from(arrayBuf).toString('base64')}`;

    // Render a real transparent-corner circular PNG (works in Chrome, Edge, Safari, Firefox, iOS & Android)
    if (
      contentType === 'image/jpeg' ||
      contentType === 'image/png' ||
      contentType === 'image/svg+xml'
    ) {
      try {
        const radius = size / 2;
        const rendered = new ImageResponse(
          React.createElement(
            'div',
            {
              style: {
                width: '100%',
                height: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'transparent',
              },
            },
            React.createElement(
              'div',
              {
                style: {
                  width: size,
                  height: size,
                  borderRadius: radius,
                  overflow: 'hidden',
                  display: 'flex',
                  background: '#ffffff',
                },
              },
              React.createElement('img', {
                src: dataUri,
                width: size,
                height: size,
                style: { objectFit: 'cover' },
              })
            )
          ),
          { width: size, height: size }
        );

        const pngBytes = await rendered.arrayBuffer();
        return new NextResponse(new Uint8Array(pngBytes), {
          status: 200,
          headers: {
            'Content-Type': 'image/png',
            'Cache-Control': cacheControl,
            'X-Content-Type-Options': 'nosniff',
          },
        });
      } catch {
        // Fall through to circular SVG wrapper if WASM renderer is unavailable
      }
    }

    return circularSvgFallback(dataUri, cacheControl);
  } catch {
    return defaultSvgResponse(request, 'no-cache');
  }
}
