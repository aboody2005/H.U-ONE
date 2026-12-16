import { createAdminClient } from '@/lib/supabase/admin';
import {
  decryptToken,
  encryptToken,
  generateSecureToken,
  hashToken,
} from '@/lib/security/tokens';
import type {
  AttendanceMethod,
  AttendanceRegistrationResult,
  QrMode,
} from '@/types/database';

const DYNAMIC_GRACE_SECONDS = 15;

export interface IssuedTokenResult {
  tokenId: string;
  rawToken: string;
  tokenType: QrMode;
  expiresAt: string | null;
}

/**
 * Creates a brand-new cryptographically random QR token for a session.
 * - For `fixed`: stores SHA-256 hash in `attendance_tokens` and AES-256-GCM
 *   ciphertext in `attendance_token_secrets` (service_role-only) so admins can
 *   re-display/download/print the QR code later.
 * - For `dynamic`: stores SHA-256 hash with a short TTL (`refreshSeconds + 15s`
 *   grace window so a member scanning at the rotation boundary isn't dropped).
 */
export async function issueSessionToken(params: {
  sessionId: string;
  mode: QrMode;
  actorId: string;
  refreshSeconds?: number;
  fixedExpiresAt?: string | null;
  revokeExisting?: boolean;
}): Promise<IssuedTokenResult> {
  const admin = createAdminClient();
  const {
    sessionId,
    mode,
    actorId,
    refreshSeconds = 45,
    fixedExpiresAt = null,
    revokeExisting = false,
  } = params;

  if (revokeExisting) {
    await admin
      .from('attendance_tokens')
      .update({ revoked_at: new Date().toISOString() })
      .eq('session_id', sessionId)
      .is('revoked_at', null);
  }

  const rawToken = generateSecureToken(32);
  const tokenHash = hashToken(rawToken);
  const expiresAt =
    mode === 'dynamic'
      ? new Date(
          Date.now() + (refreshSeconds + DYNAMIC_GRACE_SECONDS) * 1000
        ).toISOString()
      : fixedExpiresAt;

  const { data: tokenRow, error: insertError } = await admin
    .from('attendance_tokens')
    .insert({
      session_id: sessionId,
      token_hash: tokenHash,
      token_type: mode,
      expires_at: expiresAt,
      created_by: actorId,
    })
    .select('id, token_type, expires_at')
    .single();

  if (insertError || !tokenRow) {
    throw new Error(insertError?.message || 'Failed to issue attendance token');
  }

  // Persist AES-256-GCM encrypted token for fixed tokens (so admins can reload & export)
  if (mode === 'fixed') {
    const encrypted = encryptToken(rawToken);
    const { error: secretError } = await admin
      .from('attendance_token_secrets')
      .insert({
        token_id: tokenRow.id,
        encrypted_token: encrypted,
      });
    if (secretError) {
      throw new Error(secretError.message || 'Failed to store encrypted token');
    }
  }

  return {
    tokenId: tokenRow.id,
    rawToken,
    tokenType: mode,
    expiresAt: tokenRow.expires_at,
  };
}

/**
 * Retrieves the currently active (unrevoked, unexpired) fixed token for a session,
 * or returns null if none exists / all were revoked.
 */
export async function getActiveFixedToken(
  sessionId: string
): Promise<IssuedTokenResult | null> {
  const admin = createAdminClient();
  const { data: tokenRow } = await admin
    .from('attendance_tokens')
    .select('id, token_type, expires_at, revoked_at')
    .eq('session_id', sessionId)
    .eq('token_type', 'fixed')
    .is('revoked_at', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!tokenRow) return null;
  if (tokenRow.expires_at && new Date(tokenRow.expires_at).getTime() < Date.now()) {
    return null;
  }

  const { data: secretRow } = await admin
    .from('attendance_token_secrets')
    .select('encrypted_token')
    .eq('token_id', tokenRow.id)
    .maybeSingle();

  if (!secretRow?.encrypted_token) return null;
  const rawToken = decryptToken(secretRow.encrypted_token);
  if (!rawToken) return null;

  return {
    tokenId: tokenRow.id,
    rawToken,
    tokenType: 'fixed',
    expiresAt: tokenRow.expires_at,
  };
}

/**
 * Revokes all currently active QR tokens for a session and cleans up encrypted secrets.
 */
export async function revokeAllSessionTokens(sessionId: string): Promise<number> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from('attendance_tokens')
    .update({ revoked_at: new Date().toISOString() })
    .eq('session_id', sessionId)
    .is('revoked_at', null)
    .select('id');

  if (error) {
    throw new Error(error.message);
  }

  const revokedIds = (data || []).map((row) => row.id);
  if (revokedIds.length > 0) {
    await admin
      .from('attendance_token_secrets')
      .delete()
      .in('token_id', revokedIds);
  }

  return revokedIds.length;
}

/**
 * Single authoritative server-side attendance registration flow used by
 * BOTH internal camera scanning and external QR scanner redirects.
 */
export async function registerAttendanceWithToken(params: {
  memberId: string;
  rawToken: string;
  method: Extract<AttendanceMethod, 'qr_internal' | 'qr_external'>;
  ipAddress: string | null;
}): Promise<AttendanceRegistrationResult> {
  const admin = createAdminClient();
  const tokenHash = hashToken(params.rawToken);

  const { data, error } = await admin.rpc('register_attendance_by_token', {
    p_member_id: params.memberId,
    p_token_hash: tokenHash,
    p_method: params.method,
    p_ip: params.ipAddress,
  });

  if (error || !data) {
    console.error('[attendance] RPC register_attendance_by_token failed:', error);
    return { code: 'SERVER_ERROR' };
  }

  return data as AttendanceRegistrationResult;
}
