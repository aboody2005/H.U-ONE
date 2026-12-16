import QRCode from 'qrcode';
import { NextResponse } from 'next/server';
import { getAuthContext, hasPermission } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  getActiveFixedToken,
  issueSessionToken,
  revokeAllSessionTokens,
} from '@/lib/attendance/service';
import { writeAuditLog } from '@/lib/audit';
import { getClientIp, getSiteUrl } from '@/lib/utils';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (
    !hasPermission(ctx, 'can_manage_attendance') &&
    !hasPermission(ctx, 'can_view_reports')
  ) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const format = searchParams.get('format') || 'json';
  const rotate = searchParams.get('rotate') === '1';

  const admin = createAdminClient();
  const { data: session, error } = await admin
    .from('attendance_sessions')
    .select('id, title, qr_mode, qr_refresh_seconds, qr_expires_at, status')
    .eq('id', id)
    .maybeSingle();

  if (error || !session) {
    return NextResponse.json({ error: 'Session not found' }, { status: 404 });
  }

  let issued = null;

  if (session.qr_mode === 'dynamic') {
    if (session.status !== 'closed') {
      // Dynamic mode mints a short-lived rotating token whenever viewed/rotated
      // Keep 15s grace window on immediately prior token (manual revoke uses POST)
      issued = await issueSessionToken({
        sessionId: session.id,
        mode: 'dynamic',
        actorId: ctx.profile.id,
        refreshSeconds: session.qr_refresh_seconds,
        revokeExisting: false,
      });
    }
  } else {
    issued = await getActiveFixedToken(session.id);
    if (!issued && rotate && hasPermission(ctx, 'can_manage_attendance')) {
      issued = await issueSessionToken({
        sessionId: session.id,
        mode: 'fixed',
        actorId: ctx.profile.id,
        fixedExpiresAt: session.qr_expires_at,
        revokeExisting: true,
      });
    }
  }

  if (!issued) {
    if (format === 'json') {
      return NextResponse.json({
        active: false,
        mode: session.qr_mode,
        refresh_seconds: session.qr_refresh_seconds,
        session_status: session.status,
      });
    }
    return NextResponse.json(
      { error: 'No active QR token available for this session.' },
      { status: 404 }
    );
  }

  const siteUrl = getSiteUrl(request.headers);
  const scanUrl = `${siteUrl}/attendance/scan/${issued.rawToken}`;
  const safeFilename = `hu-one-qr-${session.id.slice(0, 8)}`;

  if (format === 'png') {
    const buffer = await QRCode.toBuffer(scanUrl, {
      type: 'png',
      width: 1024,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#0B1933', light: '#FFFFFF' },
    });
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        'Content-Type': 'image/png',
        'Content-Disposition': `attachment; filename="${safeFilename}.png"`,
        'Cache-Control': 'no-store',
      },
    });
  }

  if (format === 'svg') {
    const svg = await QRCode.toString(scanUrl, {
      type: 'svg',
      width: 512,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#0B1933', light: '#FFFFFF' },
    });
    return new NextResponse(svg, {
      headers: {
        'Content-Type': 'image/svg+xml; charset=utf-8',
        'Content-Disposition': `attachment; filename="${safeFilename}.svg"`,
        'Cache-Control': 'no-store',
      },
    });
  }

  const dataUrl = await QRCode.toDataURL(scanUrl, {
    width: 640,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: { dark: '#0B1933', light: '#FFFFFF' },
  });

  return NextResponse.json(
    {
      active: true,
      token_id: issued.tokenId,
      mode: issued.tokenType,
      expires_at: issued.expiresAt,
      refresh_seconds: session.qr_refresh_seconds,
      session_status: session.status,
      scan_url: scanUrl,
      qr_data_url: dataUrl,
      issued_at: new Date().toISOString(),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!hasPermission(ctx, 'can_manage_attendance')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { id } = await context.params;
  let body: { action?: 'regenerate' | 'revoke' };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: session } = await admin
    .from('attendance_sessions')
    .select('id, title, qr_mode, qr_refresh_seconds, qr_expires_at')
    .eq('id', id)
    .maybeSingle();

  if (!session) {
    return NextResponse.json({ error: 'Session not found' }, { status: 404 });
  }

  if (body.action === 'revoke') {
    const revokedCount = await revokeAllSessionTokens(id);
    await writeAuditLog({
      actorId: ctx.profile.id,
      action: 'token.revoked',
      entityType: 'attendance_session',
      entityId: id,
      details: { session_title: session.title, revoked_count: revokedCount },
      ipAddress: getClientIp(request.headers),
    });
    return NextResponse.json({ ok: true, revoked_count: revokedCount });
  }

  if (body.action === 'regenerate') {
    await revokeAllSessionTokens(id);
    const issued = await issueSessionToken({
      sessionId: id,
      mode: session.qr_mode,
      actorId: ctx.profile.id,
      refreshSeconds: session.qr_refresh_seconds,
      fixedExpiresAt: session.qr_expires_at,
    });
    await writeAuditLog({
      actorId: ctx.profile.id,
      action: 'token.regenerated',
      entityType: 'attendance_session',
      entityId: id,
      details: {
        session_title: session.title,
        token_type: issued.tokenType,
        new_token_id: issued.tokenId,
      },
      ipAddress: getClientIp(request.headers),
    });
    return NextResponse.json({ ok: true, token_id: issued.tokenId });
  }

  return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
}
