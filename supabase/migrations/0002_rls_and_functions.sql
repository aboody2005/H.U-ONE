-- ============================================================================
-- H.U ONE (حدباء ون) – Migration 0002: RLS Policies, Guards & Atomic RPCs
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Helper functions (SECURITY DEFINER to avoid recursive RLS lookups)
-- ----------------------------------------------------------------------------
create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select role
  from public.profiles
  where id = auth.uid()
    and membership_status = 'active';
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
      and membership_status = 'active'
  );
$$;

create or replace function public.is_supervisor()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'supervisor'
      and membership_status = 'active'
  );
$$;

create or replace function public.supervisor_has_permission(p_flag text)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_allowed boolean := false;
  v_has_override boolean := false;
begin
  if not public.is_supervisor() then
    return false;
  end if;

  select true into v_has_override
  from public.supervisor_permissions
  where supervisor_id = auth.uid();

  if v_has_override then
    execute format(
      'select %I from public.supervisor_permissions where supervisor_id = $1',
      p_flag
    )
    into v_allowed
    using auth.uid();
  else
    execute format(
      'select %I from public.role_permissions where role = ''supervisor''',
      p_flag
    )
    into v_allowed;
  end if;

  return coalesce(v_allowed, false);
exception
  when undefined_column then
    return false;
end;
$$;

create or replace function public.supervisor_can_view_department(p_department text)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_depts text[];
begin
  if not public.is_supervisor() then
    return false;
  end if;

  select allowed_departments into v_depts
  from public.supervisor_permissions
  where supervisor_id = auth.uid();

  if v_depts is null or cardinality(v_depts) = 0 then
    return true;
  end if;

  return p_department = any(v_depts);
end;
$$;

-- Restrict helper functions to authenticated/service_role execution as appropriate
grant execute on function public.current_user_role() to authenticated, service_role;
grant execute on function public.is_admin() to authenticated, service_role;
grant execute on function public.is_supervisor() to authenticated, service_role;
grant execute on function public.supervisor_has_permission(text) to authenticated, service_role;
grant execute on function public.supervisor_can_view_department(text) to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- Prevent self-privilege escalation on profiles even via direct PostgREST calls
-- ----------------------------------------------------------------------------
create or replace function public.guard_profile_update()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  -- Service role / SQL editor migrations bypass this guard
  if auth.role() = 'service_role' or current_user in ('postgres', 'service_role') then
    return new;
  end if;

  -- Active admins can edit all fields except demoting themselves unintentionally
  if public.is_admin() then
    if old.id = auth.uid() and new.role <> 'admin' then
      raise exception 'Administrators cannot remove their own admin role';
    end if;
    return new;
  end if;

  -- Non-admins may only update permitted self-profile fields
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

drop trigger if exists trg_guard_profile_update on public.profiles;
create trigger trg_guard_profile_update
  before update on public.profiles
  for each row execute function public.guard_profile_update();

-- ----------------------------------------------------------------------------
-- Enable RLS on ALL tables
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.role_permissions enable row level security;
alter table public.supervisor_permissions enable row level security;
alter table public.activities enable row level security;
alter table public.activity_supervisors enable row level security;
alter table public.attendance_sessions enable row level security;
alter table public.attendance_tokens enable row level security;
alter table public.attendance_token_secrets enable row level security;
alter table public.attendance_records enable row level security;
alter table public.announcements enable row level security;
alter table public.team_settings enable row level security;
alter table public.audit_logs enable row level security;
alter table public.rate_limits enable row level security;

-- ----------------------------------------------------------------------------
-- profiles policies
-- ----------------------------------------------------------------------------
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using (id = auth.uid());

drop policy if exists "profiles_select_admin" on public.profiles;
create policy "profiles_select_admin"
  on public.profiles for select
  to authenticated
  using (public.is_admin());

drop policy if exists "profiles_select_supervisor" on public.profiles;
create policy "profiles_select_supervisor"
  on public.profiles for select
  to authenticated
  using (
    public.supervisor_has_permission('can_view_members')
    and public.supervisor_can_view_department(department)
  );

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (id = auth.uid() and membership_status = 'active')
  with check (id = auth.uid());

drop policy if exists "profiles_update_admin" on public.profiles;
create policy "profiles_update_admin"
  on public.profiles for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- No direct INSERT/DELETE policy for anon or authenticated:
-- accounts are created strictly by admins via Next.js server-side service_role API.

-- ----------------------------------------------------------------------------
-- role_permissions & supervisor_permissions policies
-- ----------------------------------------------------------------------------
drop policy if exists "role_permissions_select_admin_or_supervisor" on public.role_permissions;
create policy "role_permissions_select_admin_or_supervisor"
  on public.role_permissions for select
  to authenticated
  using (public.is_admin() or public.is_supervisor());

drop policy if exists "role_permissions_write_admin" on public.role_permissions;
create policy "role_permissions_write_admin"
  on public.role_permissions for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "supervisor_permissions_select" on public.supervisor_permissions;
create policy "supervisor_permissions_select"
  on public.supervisor_permissions for select
  to authenticated
  using (public.is_admin() or supervisor_id = auth.uid());

drop policy if exists "supervisor_permissions_write_admin" on public.supervisor_permissions;
create policy "supervisor_permissions_write_admin"
  on public.supervisor_permissions for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- activities & activity_supervisors policies
-- ----------------------------------------------------------------------------
drop policy if exists "activities_select_public" on public.activities;
create policy "activities_select_public"
  on public.activities for select
  to anon
  using (is_public = true);

drop policy if exists "activities_select_authenticated" on public.activities;
create policy "activities_select_authenticated"
  on public.activities for select
  to authenticated
  using (
    is_public = true
    or public.is_admin()
    or public.is_supervisor()
    or exists (
      select 1 from public.profiles
      where id = auth.uid() and membership_status = 'active'
    )
  );

drop policy if exists "activities_write_admin" on public.activities;
create policy "activities_write_admin"
  on public.activities for all
  to authenticated
  using (public.is_admin() or public.supervisor_has_permission('can_manage_activities'))
  with check (public.is_admin() or public.supervisor_has_permission('can_manage_activities'));

drop policy if exists "activity_supervisors_select" on public.activity_supervisors;
create policy "activity_supervisors_select"
  on public.activity_supervisors for select
  to authenticated
  using (public.is_admin() or supervisor_id = auth.uid());

drop policy if exists "activity_supervisors_write_admin" on public.activity_supervisors;
create policy "activity_supervisors_write_admin"
  on public.activity_supervisors for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- attendance_sessions policies
-- ----------------------------------------------------------------------------
drop policy if exists "attendance_sessions_select_admin" on public.attendance_sessions;
create policy "attendance_sessions_select_admin"
  on public.attendance_sessions for select
  to authenticated
  using (public.is_admin());

drop policy if exists "attendance_sessions_select_supervisor" on public.attendance_sessions;
create policy "attendance_sessions_select_supervisor"
  on public.attendance_sessions for select
  to authenticated
  using (
    public.is_supervisor()
    and (
      public.supervisor_has_permission('can_manage_attendance')
      or public.supervisor_has_permission('can_view_reports')
    )
  );

-- Members can read session metadata for sessions they attended (for their history)
drop policy if exists "attendance_sessions_select_member_attended" on public.attendance_sessions;
create policy "attendance_sessions_select_member_attended"
  on public.attendance_sessions for select
  to authenticated
  using (
    exists (
      select 1 from public.attendance_records ar
      where ar.session_id = attendance_sessions.id
        and ar.member_id = auth.uid()
    )
  );

drop policy if exists "attendance_sessions_write_authorized" on public.attendance_sessions;
create policy "attendance_sessions_write_authorized"
  on public.attendance_sessions for all
  to authenticated
  using (public.is_admin() or public.supervisor_has_permission('can_manage_attendance'))
  with check (public.is_admin() or public.supervisor_has_permission('can_manage_attendance'));

-- ----------------------------------------------------------------------------
-- attendance_tokens & attendance_token_secrets policies
--   NEVER exposed to anon or regular members.
--   attendance_token_secrets has ZERO policies (strictly service_role only).
-- ----------------------------------------------------------------------------
drop policy if exists "attendance_tokens_select_admin" on public.attendance_tokens;
create policy "attendance_tokens_select_admin"
  on public.attendance_tokens for select
  to authenticated
  using (public.is_admin() or public.supervisor_has_permission('can_manage_attendance'));

drop policy if exists "attendance_tokens_write_admin" on public.attendance_tokens;
create policy "attendance_tokens_write_admin"
  on public.attendance_tokens for all
  to authenticated
  using (public.is_admin() or public.supervisor_has_permission('can_manage_attendance'))
  with check (public.is_admin() or public.supervisor_has_permission('can_manage_attendance'));

-- ----------------------------------------------------------------------------
-- attendance_records policies
--   Members can ONLY read their own records.
--   Members CANNOT insert, update, or delete attendance records directly!
-- ----------------------------------------------------------------------------
drop policy if exists "attendance_records_select_own" on public.attendance_records;
create policy "attendance_records_select_own"
  on public.attendance_records for select
  to authenticated
  using (member_id = auth.uid());

drop policy if exists "attendance_records_select_admin" on public.attendance_records;
create policy "attendance_records_select_admin"
  on public.attendance_records for select
  to authenticated
  using (public.is_admin());

drop policy if exists "attendance_records_select_supervisor" on public.attendance_records;
create policy "attendance_records_select_supervisor"
  on public.attendance_records for select
  to authenticated
  using (
    public.is_supervisor()
    and (
      public.supervisor_has_permission('can_manage_attendance')
      or public.supervisor_has_permission('can_view_reports')
    )
  );

drop policy if exists "attendance_records_write_admin" on public.attendance_records;
create policy "attendance_records_write_admin"
  on public.attendance_records for all
  to authenticated
  using (public.is_admin() or public.supervisor_has_permission('can_edit_attendance_records'))
  with check (public.is_admin() or public.supervisor_has_permission('can_edit_attendance_records'));

-- ----------------------------------------------------------------------------
-- announcements policies
-- ----------------------------------------------------------------------------
drop policy if exists "announcements_select_public" on public.announcements;
create policy "announcements_select_public"
  on public.announcements for select
  to anon
  using (
    is_published = true
    and (published_at is null or published_at <= now())
  );

drop policy if exists "announcements_select_authenticated" on public.announcements;
create policy "announcements_select_authenticated"
  on public.announcements for select
  to authenticated
  using (
    (is_published = true and (published_at is null or published_at <= now()))
    or public.is_admin()
    or public.supervisor_has_permission('can_manage_announcements')
  );

drop policy if exists "announcements_write_authorized" on public.announcements;
create policy "announcements_write_authorized"
  on public.announcements for all
  to authenticated
  using (public.is_admin() or public.supervisor_has_permission('can_manage_announcements'))
  with check (public.is_admin() or public.supervisor_has_permission('can_manage_announcements'));

-- ----------------------------------------------------------------------------
-- team_settings policies (public read of official branding/content)
-- ----------------------------------------------------------------------------
drop policy if exists "team_settings_select_all" on public.team_settings;
create policy "team_settings_select_all"
  on public.team_settings for select
  to anon, authenticated
  using (true);

drop policy if exists "team_settings_update_admin" on public.team_settings;
create policy "team_settings_update_admin"
  on public.team_settings for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- audit_logs policies (admin read-only; inserts via service_role/RPC only)
-- ----------------------------------------------------------------------------
drop policy if exists "audit_logs_select_admin" on public.audit_logs;
create policy "audit_logs_select_admin"
  on public.audit_logs for select
  to authenticated
  using (public.is_admin());

-- rate_limits has RLS enabled and ZERO policies (strictly service_role only).

-- ============================================================================
-- Atomic Server-Side RPC: register_attendance_by_token
-- ============================================================================
create or replace function public.register_attendance_by_token(
  p_member_id uuid,
  p_token_hash text,
  p_method text,
  p_ip text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_member record;
  v_token record;
  v_session record;
  v_record_id uuid;
  v_attended_at timestamptz;
begin
  if p_method not in ('qr_internal', 'qr_external') then
    return jsonb_build_object('code', 'INVALID_METHOD');
  end if;

  -- 1. Verify active member account
  select id, full_name, membership_id, membership_status, role
  into v_member
  from public.profiles
  where id = p_member_id
  for share;

  if not found then
    return jsonb_build_object('code', 'MEMBER_NOT_FOUND');
  end if;

  if v_member.membership_status <> 'active' then
    return jsonb_build_object('code', 'MEMBER_INACTIVE');
  end if;

  -- 2. Resolve token by SHA-256 hash
  select id, session_id, token_type, expires_at, revoked_at
  into v_token
  from public.attendance_tokens
  where token_hash = p_token_hash;

  if not found then
    return jsonb_build_object('code', 'INVALID_TOKEN');
  end if;

  if v_token.revoked_at is not null then
    return jsonb_build_object('code', 'TOKEN_REVOKED');
  end if;

  if v_token.expires_at is not null and v_token.expires_at < now() then
    return jsonb_build_object('code', 'TOKEN_EXPIRED');
  end if;

  -- 3. Verify attendance session state
  select id, title, activity_name, location, session_date, status, qr_mode, qr_expires_at
  into v_session
  from public.attendance_sessions
  where id = v_token.session_id
  for share;

  if not found then
    return jsonb_build_object('code', 'INVALID_TOKEN');
  end if;

  if v_session.status = 'closed' then
    return jsonb_build_object(
      'code', 'SESSION_CLOSED',
      'session', jsonb_build_object(
        'id', v_session.id,
        'title', v_session.title,
        'activity_name', v_session.activity_name,
        'session_date', v_session.session_date,
        'location', v_session.location
      )
    );
  end if;

  if v_session.status = 'scheduled' then
    return jsonb_build_object(
      'code', 'SESSION_NOT_STARTED',
      'session', jsonb_build_object(
        'id', v_session.id,
        'title', v_session.title,
        'activity_name', v_session.activity_name,
        'session_date', v_session.session_date,
        'location', v_session.location
      )
    );
  end if;

  if v_session.qr_expires_at is not null and v_session.qr_expires_at < now() then
    return jsonb_build_object('code', 'TOKEN_EXPIRED');
  end if;

  -- 4. Atomic insert enforcing UNIQUE(session_id, member_id)
  insert into public.attendance_records (
    session_id,
    member_id,
    status,
    attended_at,
    attendance_method,
    token_id,
    registered_by
  )
  values (
    v_session.id,
    v_member.id,
    'present',
    now(),
    p_method,
    v_token.id,
    v_member.id
  )
  on conflict (session_id, member_id) do nothing
  returning id, attended_at into v_record_id, v_attended_at;

  if v_record_id is null then
    select id, attended_at
    into v_record_id, v_attended_at
    from public.attendance_records
    where session_id = v_session.id
      and member_id = v_member.id;

    return jsonb_build_object(
      'code', 'ALREADY_REGISTERED',
      'record', jsonb_build_object(
        'id', v_record_id,
        'attended_at', v_attended_at
      ),
      'session', jsonb_build_object(
        'id', v_session.id,
        'title', v_session.title,
        'activity_name', v_session.activity_name,
        'session_date', v_session.session_date,
        'location', v_session.location
      )
    );
  end if;

  -- 5. Append immutable audit log entry
  insert into public.audit_logs (
    actor_id,
    action,
    entity_type,
    entity_id,
    details,
    ip_address
  )
  values (
    v_member.id,
    'attendance.registered_qr',
    'attendance_record',
    v_record_id::text,
    jsonb_build_object(
      'session_id', v_session.id,
      'session_title', v_session.title,
      'method', p_method,
      'token_type', v_token.token_type,
      'membership_id', v_member.membership_id
    ),
    p_ip
  );

  return jsonb_build_object(
    'code', 'REGISTERED',
    'record', jsonb_build_object(
      'id', v_record_id,
      'attended_at', v_attended_at
    ),
    'session', jsonb_build_object(
      'id', v_session.id,
      'title', v_session.title,
      'activity_name', v_session.activity_name,
      'session_date', v_session.session_date,
      'location', v_session.location
    )
  );
end;
$$;

revoke all on function public.register_attendance_by_token(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.register_attendance_by_token(uuid, text, text, text) to service_role;

-- ============================================================================
-- Atomic Distributed Rate Limit RPC (service_role only)
-- ============================================================================
create or replace function public.check_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count integer;
begin
  -- Opportunistic cleanup of expired buckets (> 1 day old)
  delete from public.rate_limits
  where window_start < now() - interval '1 day';

  insert into public.rate_limits (key, count, window_start)
  values (p_key, 1, now())
  on conflict (key) do update
  set
    count = case
      when public.rate_limits.window_start + make_interval(secs => p_window_seconds) < now()
        then 1
      else public.rate_limits.count + 1
    end,
    window_start = case
      when public.rate_limits.window_start + make_interval(secs => p_window_seconds) < now()
        then now()
      else public.rate_limits.window_start
    end
  returning count into v_count;

  return v_count <= p_limit;
end;
$$;

revoke all on function public.check_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.check_rate_limit(text, integer, integer) to service_role;
