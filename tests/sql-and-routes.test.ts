import { describe, expect, it } from 'vitest';
import fs from 'fs';
import path from 'path';

const root = process.cwd();
const m1 = fs.readFileSync(
  path.join(root, 'supabase/migrations/0001_initial_schema.sql'),
  'utf8'
);
const m2 = fs.readFileSync(
  path.join(root, 'supabase/migrations/0002_rls_and_functions.sql'),
  'utf8'
);
const m3 = fs.readFileSync(
  path.join(root, 'supabase/migrations/0003_storage.sql'),
  'utf8'
);

describe('Supabase Migrations Integrity', () => {
  const requiredTables = [
    'profiles',
    'role_permissions',
    'supervisor_permissions',
    'activities',
    'activity_supervisors',
    'attendance_sessions',
    'attendance_tokens',
    'attendance_token_secrets',
    'attendance_records',
    'announcements',
    'team_settings',
    'audit_logs',
    'rate_limits',
  ];

  it('defines all required tables in 0001_initial_schema.sql', () => {
    for (const table of requiredTables) {
      expect(m1).toMatch(
        new RegExp(`create table if not exists public\\.${table}\\b`, 'i')
      );
    }
  });

  it('enforces UNIQUE (session_id, member_id) on attendance_records', () => {
    expect(m1).toMatch(/unique\s*\(\s*session_id\s*,\s*member_id\s*\)/i);
  });

  it('enables Row Level Security on every table', () => {
    for (const table of requiredTables) {
      expect(m2).toMatch(
        new RegExp(
          `alter table public\\.${table}\\s+enable row level security`,
          'i'
        )
      );
    }
  });

  it('includes anti-privilege-escalation trigger and restricts sensitive RPCs to service_role', () => {
    expect(m2).toContain('guard_profile_update');
    expect(m2).toContain('trg_guard_profile_update');
    expect(m2).toMatch(
      /revoke all on function public\.register_attendance_by_token[\s\S]*from public, anon, authenticated/i
    );
    expect(m2).toMatch(
      /grant execute on function public\.register_attendance_by_token[\s\S]*to service_role/i
    );
    expect(m2).toMatch(
      /revoke all on function public\.check_rate_limit[\s\S]*from public, anon, authenticated/i
    );
    // Keep attendance_token_secrets & rate_limits locked down with zero client policies
    expect(m2).not.toMatch(/for\s+\w+[\s\S]{0,40}on public\.attendance_token_secrets/i);
    expect(m2).not.toMatch(/create policy[^\n]+\n\s*on public\.attendance_token_secrets/i);
    expect(m2).not.toMatch(/create policy[^\n]+\n\s*on public\.rate_limits/i);
  });

  it('creates all 4 storage buckets with avatars and generated-documents kept private', () => {
    for (const bucket of [
      'team-assets',
      'announcements',
      'avatars',
      'generated-documents',
    ]) {
      expect(m3).toContain(`'${bucket}'`);
    }
    expect(m3).toMatch(/'avatars',\s*'avatars',\s*false/);
    expect(m3).toMatch(/'generated-documents',\s*'generated-documents',\s*false/);
  });

  it('has NO public registration / signup routes in src/app', () => {
    expect(fs.existsSync(path.join(root, 'src/app/signup'))).toBe(false);
    expect(fs.existsSync(path.join(root, 'src/app/register'))).toBe(false);
  });
});
