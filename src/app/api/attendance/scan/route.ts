import { NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth/session';
import { scanAttendanceSchema } from '@/lib/validation/schemas';
import { registerAttendanceWithToken } from '@/lib/attendance/service';
import { enforceRateLimit } from '@/lib/rate-limit';
import { extractAttendanceToken, getClientIp } from '@/lib/utils';

export async function POST(request: Request) {
  const ip = getClientIp(request.headers) || 'unknown';

  const ctx = await getAuthContext();
  if (!ctx) {
    return NextResponse.json({ code: 'UNAUTHENTICATED' }, { status: 401 });
  }

  if (ctx.profile.membership_status !== 'active') {
    return NextResponse.json({ code: 'MEMBER_INACTIVE' }, { status: 403 });
  }

  // Rate limit: 20 scan attempts per minute per authenticated user and 60 per IP
  const [userAllowed, ipAllowed] = await Promise.all([
    enforceRateLimit(`scan:user:${ctx.profile.id}`, 20, 60),
    enforceRateLimit(`scan:ip:${ip}`, 60, 60),
  ]);

  if (!userAllowed || !ipAllowed) {
    return NextResponse.json({ code: 'RATE_LIMITED' }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ code: 'INVALID_TOKEN' }, { status: 400 });
  }

  const parsed = scanAttendanceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ code: 'INVALID_TOKEN' }, { status: 400 });
  }

  const rawToken = extractAttendanceToken(parsed.data.token);
  if (!rawToken) {
    return NextResponse.json({ code: 'INVALID_TOKEN' }, { status: 400 });
  }

  const result = await registerAttendanceWithToken({
    memberId: ctx.profile.id,
    rawToken,
    method: parsed.data.method,
    ipAddress: ip === 'unknown' ? null : ip,
  });

  const statusByCode: Record<string, number> = {
    REGISTERED: 201,
    ALREADY_REGISTERED: 200,
    TOKEN_EXPIRED: 410,
    TOKEN_REVOKED: 410,
    INVALID_TOKEN: 404,
    SESSION_CLOSED: 409,
    SESSION_NOT_STARTED: 409,
    MEMBER_INACTIVE: 403,
    MEMBER_NOT_FOUND: 404,
    UNAUTHENTICATED: 401,
    RATE_LIMITED: 429,
    INVALID_METHOD: 400,
    SERVER_ERROR: 500,
  };

  return NextResponse.json(result, {
    status: statusByCode[result.code] || 400,
    headers: { 'Cache-Control': 'no-store' },
  });
}
