-- ============================================================================
-- H.U ONE (حدباء ون) – Migration 0001: Core Relational Schema
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- Shared trigger function for updated_at timestamps
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- Sequence & helper for auto-generating unique membership IDs (HU-0001, ...)
-- ----------------------------------------------------------------------------
create sequence if not exists public.membership_id_seq start with 1 increment by 1;

create or replace function public.generate_membership_id()
returns text
language plpgsql
as $$
declare
  next_val bigint;
  candidate text;
begin
  loop
    next_val := nextval('public.membership_id_seq');
    candidate := 'HU-' || lpad(next_val::text, 4, '0');
    exit when not exists (
      select 1 from public.profiles where membership_id = candidate
    );
  end loop;
  return candidate;
end;
$$;

-- ----------------------------------------------------------------------------
-- 1. profiles (1:1 with auth.users; NO public registration)
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(trim(full_name)) >= 2),
  email text not null unique,
  phone text,
  membership_id text not null unique default public.generate_membership_id(),
  avatar_url text,
  role text not null default 'member' check (role in ('admin', 'supervisor', 'member')),
  membership_status text not null default 'active' check (membership_status in ('active', 'inactive')),
  department text,
  notes text,
  must_change_password boolean not null default false,
  joined_at date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_role on public.profiles(role);
create index if not exists idx_profiles_status on public.profiles(membership_status);
create index if not exists idx_profiles_department on public.profiles(department);
create index if not exists idx_profiles_membership_id on public.profiles(membership_id);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. role_permissions (default permissions for supervisor role)
-- ----------------------------------------------------------------------------
create table if not exists public.role_permissions (
  role text primary key check (role in ('supervisor')),
  can_view_members boolean not null default true,
  can_manage_attendance boolean not null default true,
  can_edit_attendance_records boolean not null default false,
  can_view_reports boolean not null default true,
  can_export_reports boolean not null default true,
  can_manage_announcements boolean not null default false,
  can_manage_activities boolean not null default false,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_role_permissions_updated_at on public.role_permissions;
create trigger trg_role_permissions_updated_at
  before update on public.role_permissions
  for each row execute function public.set_updated_at();

insert into public.role_permissions (role)
values ('supervisor')
on conflict (role) do nothing;

-- ----------------------------------------------------------------------------
-- 3. supervisor_permissions (optional per-supervisor overrides & dept scope)
-- ----------------------------------------------------------------------------
create table if not exists public.supervisor_permissions (
  supervisor_id uuid primary key references public.profiles(id) on delete cascade,
  can_view_members boolean not null default true,
  can_manage_attendance boolean not null default true,
  can_edit_attendance_records boolean not null default false,
  can_view_reports boolean not null default true,
  can_export_reports boolean not null default true,
  can_manage_announcements boolean not null default false,
  can_manage_activities boolean not null default false,
  allowed_departments text[] not null default '{}',
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_supervisor_permissions_updated_at on public.supervisor_permissions;
create trigger trg_supervisor_permissions_updated_at
  before update on public.supervisor_permissions
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. activities (team activities & events shown on homepage & dashboard)
-- ----------------------------------------------------------------------------
create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) >= 2),
  title_en text,
  description text not null default '',
  description_en text,
  category text not null default 'general',
  location text,
  activity_date date,
  starts_at time,
  ends_at time,
  image_url text,
  status text not null default 'upcoming' check (status in ('upcoming', 'ongoing', 'completed', 'cancelled')),
  is_featured boolean not null default false,
  is_public boolean not null default true,
  display_order integer not null default 0,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_activities_public_featured on public.activities(is_public, is_featured, display_order);
create index if not exists idx_activities_date on public.activities(activity_date desc);
create index if not exists idx_activities_status on public.activities(status);

drop trigger if exists trg_activities_updated_at on public.activities;
create trigger trg_activities_updated_at
  before update on public.activities
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. activity_supervisors (assigned activities per supervisor)
-- ----------------------------------------------------------------------------
create table if not exists public.activity_supervisors (
  activity_id uuid not null references public.activities(id) on delete cascade,
  supervisor_id uuid not null references public.profiles(id) on delete cascade,
  assigned_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (activity_id, supervisor_id)
);

create index if not exists idx_activity_supervisors_supervisor on public.activity_supervisors(supervisor_id);

-- ----------------------------------------------------------------------------
-- 6. attendance_sessions
-- ----------------------------------------------------------------------------
create table if not exists public.attendance_sessions (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid references public.activities(id) on delete set null,
  title text not null check (char_length(trim(title)) >= 2),
  activity_name text not null check (char_length(trim(activity_name)) >= 2),
  description text,
  location text,
  session_date date not null default current_date,
  starts_at time,
  ends_at time,
  status text not null default 'scheduled' check (status in ('scheduled', 'active', 'closed')),
  qr_mode text not null default 'fixed' check (qr_mode in ('fixed', 'dynamic')),
  qr_refresh_seconds integer not null default 45 check (qr_refresh_seconds between 15 and 300),
  qr_expires_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_attendance_sessions_date on public.attendance_sessions(session_date desc, created_at desc);
create index if not exists idx_attendance_sessions_status on public.attendance_sessions(status);
create index if not exists idx_attendance_sessions_activity on public.attendance_sessions(activity_id);
create index if not exists idx_attendance_sessions_created_by on public.attendance_sessions(created_by);

drop trigger if exists trg_attendance_sessions_updated_at on public.attendance_sessions;
create trigger trg_attendance_sessions_updated_at
  before update on public.attendance_sessions
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 7. attendance_tokens (stores ONLY SHA-256 hashes of CSPRNG tokens)
-- ----------------------------------------------------------------------------
create table if not exists public.attendance_tokens (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.attendance_sessions(id) on delete cascade,
  token_hash text not null unique,
  token_type text not null check (token_type in ('fixed', 'dynamic')),
  expires_at timestamptz,
  revoked_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_attendance_tokens_session on public.attendance_tokens(session_id, created_at desc);
create index if not exists idx_attendance_tokens_active on public.attendance_tokens(session_id)
  where revoked_at is null;

-- ----------------------------------------------------------------------------
-- 8. attendance_token_secrets (AES-256-GCM ciphertext; service_role ONLY)
--    Allows admins to re-display/export a fixed QR without storing plaintext.
-- ----------------------------------------------------------------------------
create table if not exists public.attendance_token_secrets (
  token_id uuid primary key references public.attendance_tokens(id) on delete cascade,
  encrypted_token text not null,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 9. attendance_records (strict UNIQUE on session_id + member_id)
-- ----------------------------------------------------------------------------
create table if not exists public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.attendance_sessions(id) on delete cascade,
  member_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'present' check (status in ('present', 'late', 'excused')),
  attended_at timestamptz not null default now(),
  attendance_method text not null check (attendance_method in ('qr_internal', 'qr_external', 'manual')),
  token_id uuid references public.attendance_tokens(id) on delete set null,
  registered_by uuid references public.profiles(id) on delete set null,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_attendance_session_member unique (session_id, member_id)
);

create index if not exists idx_attendance_records_session on public.attendance_records(session_id);
create index if not exists idx_attendance_records_member on public.attendance_records(member_id, attended_at desc);

drop trigger if exists trg_attendance_records_updated_at on public.attendance_records;
create trigger trg_attendance_records_updated_at
  before update on public.attendance_records
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 10. announcements (CMS posts & homepage carousel)
-- ----------------------------------------------------------------------------
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) >= 2),
  title_en text,
  summary text,
  summary_en text,
  content text not null,
  content_en text,
  image_url text,
  is_published boolean not null default false,
  is_pinned boolean not null default false,
  display_order integer not null default 0,
  published_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_announcements_public
  on public.announcements(is_published, is_pinned desc, display_order asc, published_at desc);

drop trigger if exists trg_announcements_updated_at on public.announcements;
create trigger trg_announcements_updated_at
  before update on public.announcements
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 11. team_settings (singleton row id = 1)
-- ----------------------------------------------------------------------------
create table if not exists public.team_settings (
  id integer primary key default 1 check (id = 1),
  team_name text not null default 'H.U ONE',
  team_name_ar text not null default 'حدباء ون',
  short_name text not null default 'H.U ONE',
  tagline text not null default 'Organized teamwork, clear execution, measurable impact.',
  tagline_ar text not null default 'عمل جماعي منظم، تنفيذ متقن، وأثر قابل للقياس.',
  logo_url text,
  description text not null default 'H.U ONE is an organized, multidisciplinary team dedicated to delivering structured initiatives, projects, and collaborative excellence.',
  description_ar text not null default 'حدباء ون (H.U ONE) فريق منظم متعدد التخصصات يعمل على تنفيذ المشاريع والمبادرات والأنشطة وفق منهجية احترافية واضحة ومعايير عالية من الجودة والانضباط.',
  vision text not null default 'To be a leading model of structured, accountable, and high-impact teamwork.',
  vision_ar text not null default 'أن نكون نموذجاً رائداً للعمل الجماعي المنظم والمستدام القائم على الكفاءة والمسؤولية والأثر الملموس.',
  mission text not null default 'Empowering our members through clear coordination, transparent operations, and purposeful execution across every project and activity.',
  mission_ar text not null default 'تمكين أعضاء الفريق عبر التنسيق الفعّال، والإدارة الشفافة، والتنفيذ الاحترافي للمشاريع والأنشطة المشتركة.',
  objectives jsonb not null default '[
    {"ar": "تعزيز ثقافة التنظيم والانضباط المؤسسي داخل الفريق.", "en": "Strengthen organizational discipline and structured coordination."},
    {"ar": "تطوير مهارات الأعضاء وبناء قدرات قيادية وتنفيذية فعّالة.", "en": "Develop member capabilities across leadership and execution."},
    {"ar": "تنفيذ برامج وأنشطة نوعية ذات قيمة حقيقية ومخرجات واضحة.", "en": "Deliver high-quality programs and activities with measurable outcomes."},
    {"ar": "توثيق العمل ومتابعة الأداء والحضور بشفافية ودقة.", "en": "Maintain accurate documentation, attendance tracking, and transparent reporting."}
  ]'::jsonb,
  homepage_config jsonb not null default '{
    "show_about": true,
    "show_announcements": true,
    "show_activities": true,
    "carousel_interval_ms": 6000,
    "copyright_ar": "جميع الحقوق محفوظة لفريق حدباء ون (H.U ONE).",
    "copyright_en": "All rights reserved to H.U ONE Team."
  }'::jsonb,
  social_links jsonb not null default '{
    "instagram": "",
    "facebook": "",
    "x": "",
    "linkedin": "",
    "youtube": "",
    "telegram": "",
    "website": ""
  }'::jsonb,
  contact_information jsonb not null default '{
    "email": "contact@hu-one.org",
    "phone": "",
    "address_ar": "نينوى – الموصل",
    "address_en": "Mosul, Nineveh",
    "working_hours_ar": "الأحد – الخميس، 9:00 صباحاً – 4:00 مساءً",
    "working_hours_en": "Sunday – Thursday, 9:00 AM – 4:00 PM"
  }'::jsonb,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_team_settings_updated_at on public.team_settings;
create trigger trg_team_settings_updated_at
  before update on public.team_settings
  for each row execute function public.set_updated_at();

insert into public.team_settings (id)
values (1)
on conflict (id) do nothing;

-- ----------------------------------------------------------------------------
-- 12. audit_logs (immutable operational trail; written by server/functions)
-- ----------------------------------------------------------------------------
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  ip_address text,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_created_at on public.audit_logs(created_at desc);
create index if not exists idx_audit_logs_actor on public.audit_logs(actor_id);
create index if not exists idx_audit_logs_entity on public.audit_logs(entity_type, entity_id);
create index if not exists idx_audit_logs_action on public.audit_logs(action);

-- ----------------------------------------------------------------------------
-- 13. rate_limits (serverless-safe distributed rate limiting)
-- ----------------------------------------------------------------------------
create table if not exists public.rate_limits (
  key text primary key,
  count integer not null default 1,
  window_start timestamptz not null default now()
);

create index if not exists idx_rate_limits_window on public.rate_limits(window_start);
