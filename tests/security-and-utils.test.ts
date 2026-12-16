import { describe, expect, it, beforeAll } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  calculatePercentage,
  escapeHtml,
  extractAttendanceToken,
  isValidSafeUrl,
  sanitizeRedirectPath,
} from '@/lib/utils';
import {
  decryptToken,
  encryptToken,
  generateSecureToken,
  generateTemporaryPassword,
  hashToken,
} from '@/lib/security/tokens';
import { safeExcelCell, buildStyledExcelReport } from '@/lib/export/excel';
import { DEFAULT_TEAM_SETTINGS } from '@/lib/utils';
import {
  createMemberSchema,
  createSessionSchema,
  deleteAttendanceRecordSchema,
  scanAttendanceSchema,
  updateOwnProfileSchema,
} from '@/lib/validation/schemas';

beforeAll(() => {
  process.env.SUPABASE_SERVICE_ROLE_KEY =
    'test-service-role-key-not-a-real-secret-0123456789abcdef';
});

describe('Security: Redirect Sanitization (Open Redirect Prevention)', () => {
  it('allows safe same-origin attendance scan paths', () => {
    const token = 'AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcd';
    expect(sanitizeRedirectPath(`/attendance/scan/${token}`)).toBe(
      `/attendance/scan/${token}`
    );
    expect(sanitizeRedirectPath('/dashboard/members?role=admin')).toBe(
      '/dashboard/members?role=admin'
    );
  });

  it('rejects external URLs, protocol-relative URLs, backslashes, and CRLF', () => {
    expect(sanitizeRedirectPath('https://evil.com/phish')).toBe('/dashboard');
    expect(sanitizeRedirectPath('//evil.com')).toBe('/dashboard');
    expect(sanitizeRedirectPath('/\\evil.com')).toBe('/dashboard');
    expect(sanitizeRedirectPath('javascript:alert(1)')).toBe('/dashboard');
    expect(sanitizeRedirectPath('/dashboard\r\nSet-Cookie: a=1')).toBe('/dashboard');
    expect(sanitizeRedirectPath('/login')).toBe('/dashboard');
    expect(sanitizeRedirectPath(null)).toBe('/dashboard');
  });
});

describe('Security: QR Token Extraction, Hashing & AES-256-GCM Encryption', () => {
  it('generates unique 256-bit base64url tokens', () => {
    const t1 = generateSecureToken();
    const t2 = generateSecureToken();
    expect(t1).toHaveLength(43);
    expect(t2).toHaveLength(43);
    expect(t1).not.toBe(t2);
    expect(/^[A-Za-z0-9_-]+$/.test(t1)).toBe(true);
  });

  it('hashes tokens deterministically with SHA-256 (64 hex chars)', () => {
    const t = generateSecureToken();
    const h1 = hashToken(t);
    const h2 = hashToken(t);
    expect(h1).toHaveLength(64);
    expect(h1).toBe(h2);
    expect(h1).not.toBe(t);
  });

  it('round-trips AES-256-GCM encryption and rejects tampered ciphertext', () => {
    const raw = generateSecureToken();
    const enc = encryptToken(raw);
    expect(enc).not.toContain(raw);
    expect(decryptToken(enc)).toBe(raw);

    const parts = enc.split('.');
    expect(parts).toHaveLength(3);
    const tampered = `${parts[0]}.${parts[1]}.${parts[2].slice(0, -2)}AA`;
    expect(decryptToken(tampered)).toBeNull();
  });

  it('extracts attendance tokens from full URLs, relative paths, and raw tokens', () => {
    const raw = generateSecureToken();
    expect(
      extractAttendanceToken(`https://hu-one.vercel.app/attendance/scan/${raw}`)
    ).toBe(raw);
    expect(extractAttendanceToken(`/attendance/scan/${raw}?ref=lens`)).toBe(raw);
    expect(extractAttendanceToken(raw)).toBe(raw);
    expect(extractAttendanceToken('https://hu-one.vercel.app/other/path')).toBeNull();
    expect(extractAttendanceToken('too-short')).toBeNull();
    expect(extractAttendanceToken('invalid token with spaces & <script>')).toBeNull();
  });

  it('generates strong temporary passwords containing all character classes', () => {
    const pwd = generateTemporaryPassword(14);
    expect(pwd).toHaveLength(14);
    expect(/[A-Z]/.test(pwd)).toBe(true);
    expect(/[a-z]/.test(pwd)).toBe(true);
    expect(/[0-9]/.test(pwd)).toBe(true);
    expect(/[!@#$%&*]/.test(pwd)).toBe(true);
  });
});

describe('Security: Static Check – No Service Role Key in Client Components', () => {
  function walk(dir: string): string[] {
    const results: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) results.push(...walk(full));
      else if (/\.(ts|tsx)$/.test(entry.name)) results.push(full);
    }
    return results;
  }

  it('never imports admin client or references SUPABASE_SERVICE_ROLE_KEY in "use client" files', () => {
    const files = walk(path.resolve(process.cwd(), 'src'));
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      const isClient = /^['"]use client['"];?/m.test(content.slice(0, 120));
      if (isClient) {
        expect(content, `${file} references SUPABASE_SERVICE_ROLE_KEY`).not.toContain(
          'SUPABASE_SERVICE_ROLE_KEY'
        );
        expect(content, `${file} imports supabase/admin`).not.toContain(
          'supabase/admin'
        );
      }
      expect(content, `${file} must never expose NEXT_PUBLIC_SUPABASE_SERVICE_ROLE`).not.toContain(
        'NEXT_PUBLIC_SUPABASE_SERVICE_ROLE'
      );
    }
  });
});

describe('Validation Schemas & Privilege Escalation Guards', () => {
  it('strips/ignores role and membership_status in self-profile update schema', () => {
    const parsed = updateOwnProfileSchema.parse({
      full_name: 'أحمد علي',
      phone: '+9647700000000',
      department: 'الإعلام',
      avatar_url: null,
      role: 'admin',
      membership_status: 'active',
      membership_id: 'HU-0001',
    } as Record<string, unknown>);
    expect(parsed).not.toHaveProperty('role');
    expect(parsed).not.toHaveProperty('membership_status');
    expect(parsed).not.toHaveProperty('membership_id');
  });

  it('validates session creation & dynamic QR refresh bounds', () => {
    expect(
      createSessionSchema.safeParse({
        title: 'الاجتماع الأسبوعي',
        activity_name: 'التخطيط',
        session_date: '2026-12-20',
        qr_mode: 'dynamic',
        qr_refresh_seconds: 5,
      }).success
    ).toBe(false);

    expect(
      createSessionSchema.safeParse({
        title: 'الاجتماع الأسبوعي',
        activity_name: 'التخطيط',
        session_date: '2026-12-20',
        qr_mode: 'dynamic',
        qr_refresh_seconds: 45,
      }).success
    ).toBe(true);
  });

  it('requires a deletion reason when deleting attendance records', () => {
    expect(deleteAttendanceRecordSchema.safeParse({ reason: '' }).success).toBe(false);
    expect(deleteAttendanceRecordSchema.safeParse({ reason: 'ok' }).success).toBe(false);
    expect(
      deleteAttendanceRecordSchema.safeParse({ reason: 'تسجيل خاطئ من قبل المشرف' })
        .success
    ).toBe(true);
  });

  it('validates scan payload and member creation defaults', () => {
    expect(scanAttendanceSchema.safeParse({ token: 'short' }).success).toBe(false);
    const member = createMemberSchema.parse({
      full_name: 'سارة محمد',
      email: 'SARA@HU-ONE.ORG',
    });
    expect(member.email).toBe('sara@hu-one.org');
    expect(member.role).toBe('member');
    expect(member.membership_status).toBe('active');
  });
});

describe('Exports, URL & HTML Helpers', () => {
  it('neutralizes Excel formula injection payloads', () => {
    expect(safeExcelCell('=CMD("calc")')).toBe("'=CMD(\"calc\")");
    expect(safeExcelCell('+1+1')).toBe("'+1+1");
    expect(safeExcelCell('-2+3')).toBe("'-2+3");
    expect(safeExcelCell('@SUM(A1:A2)')).toBe("'@SUM(A1:A2)");
    expect(safeExcelCell('حدباء ون')).toBe('حدباء ون');
    expect(safeExcelCell(42)).toBe(42);
  });

  it('builds a valid styled Arabic RTL .xlsx workbook buffer', async () => {
    const bytes = await buildStyledExcelReport({
      sheetName: 'كشف الحضور',
      title: 'تقرير جلسة تجريبية',
      locale: 'ar',
      settings: DEFAULT_TEAM_SETTINGS,
      meta: [
        { label: 'الحاضرون', value: 1 },
        { label: 'النسبة', value: '100%' },
      ],
      columns: [
        { header: 'الرقم', key: 'id', width: 14 },
        { header: 'الاسم', key: 'name', width: 24 },
      ],
      rows: [{ id: 'HU-0001', name: 'علي حسن' }],
    });
    expect(bytes.byteLength).toBeGreaterThan(2000);
    // XLSX is a ZIP archive starting with PK\x03\x04
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
  });

  it('escapes HTML and validates safe URLs', () => {
    expect(escapeHtml('<script>"x"</script>')).toBe(
      '&lt;script&gt;&quot;x&quot;&lt;/script&gt;'
    );
    expect(isValidSafeUrl('https://instagram.com/huone')).toBe(true);
    expect(isValidSafeUrl('javascript:alert(1)')).toBe(false);
    expect(calculatePercentage(3, 4)).toBe(75);
    expect(calculatePercentage(0, 0)).toBe(0);
  });
});
