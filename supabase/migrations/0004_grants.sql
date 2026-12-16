-- ============================================================================
-- H.U ONE (حدباء ون) – Migration 0004: Explicit Least-Privilege Table Grants
--   Required for Supabase projects without default auto-grants on public.*
--   Also ensures guard_profile_update() recognizes opaque sb_secret_ keys
--   (where current_user = 'service_role').
-- ============================================================================

-- 1. Schema usage
grant usage on schema public to anon, authenticated, service_role;

-- 2. Full privileges for backend service_role (used strictly inside Next.js API routes)
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- 3. Public (anon) read-only grants on public website tables (filtered by RLS)
revoke all on all tables in schema public from anon;
grant select on public.team_settings, public.announcements, public.activities to anon;

-- 4. Signed-in (authenticated) least-privilege grants (filtered by RLS)
revoke all on all tables in schema public from authenticated;
grant select on
  public.team_settings,
  public.announcements,
  public.activities,
  public.activity_supervisors,
  public.profiles,
  public.role_permissions,
  public.supervisor_permissions,
  public.attendance_sessions,
  public.attendance_records,
  public.audit_logs
to authenticated;

-- Allow signed-in members to update ONLY permitted self-service profile columns
grant update (full_name, phone, department, avatar_url, must_change_password)
  on public.profiles to authenticated;

-- Ensure sensitive tables & atomic RPCs stay completely closed to anon/authenticated
revoke all on public.attendance_tokens, public.attendance_token_secrets, public.rate_limits
  from public, anon, authenticated;

revoke all on function public.register_attendance_by_token(uuid, text, text, text)
  from public, anon, authenticated;
grant execute on function public.register_attendance_by_token(uuid, text, text, text)
  to service_role;

revoke all on function public.check_rate_limit(text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.check_rate_limit(text, integer, integer)
  to service_role;

-- 5. Use SECURITY INVOKER so current_user reflects the real caller role
--    ('authenticated', 'service_role', or 'postgres'), never bypassing as owner.
create or replace function public.guard_profile_update()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  if auth.role() = 'service_role'
     or current_user in ('postgres', 'service_role') then
    return new;
  end if;

  if public.is_admin() then
    if old.id = auth.uid() and new.role <> 'admin' then
      raise exception 'Administrators cannot remove their own admin role';
    end if;
    return new;
  end if;

  if new.role is distinct from old.role then
    raise exception 'Permission denied: cannot modify role';
  end if;
  if new.membership_status is distinct from old.membership_status then
    raise exception 'Permission denied: cannot modify membership_status';
  end if;
  if new.membership_id is distinct from old.membership_id then
    raise exception 'Permission denied: cannot modify membership_id';
  end if;
  if new.email is distinct from old.email then
    raise exception 'Permission denied: cannot modify email directly';
  end if;
  if new.joined_at is distinct from old.joined_at then
    raise exception 'Permission denied: cannot modify joined_at';
  end if;
  if new.notes is distinct from old.notes then
    raise exception 'Permission denied: cannot modify administrative notes';
  end if;
  if old.must_change_password = false and new.must_change_password = true then
    raise exception 'Permission denied: cannot modify must_change_password';
  end if;

  return new;
end;
$$;
