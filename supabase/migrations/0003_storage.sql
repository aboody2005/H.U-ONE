-- ============================================================================
-- H.U ONE (حدباء ون) – Migration 0003: Supabase Storage Buckets & Policies
-- ============================================================================

-- 1. team-assets: Public read (official logo); Admin write only; max 2 MB
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'team-assets',
  'team-assets',
  true,
  2097152,
  array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- 2. announcements: Public read (homepage news & activity images); max 5 MB
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'announcements',
  'announcements',
  true,
  5242880,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- 3. avatars: PRIVATE bucket (protects member privacy); max 3 MB
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars',
  'avatars',
  false,
  3145728,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- 4. generated-documents: PRIVATE bucket (archived PDF/Excel exports); max 20 MB
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'generated-documents',
  'generated-documents',
  false,
  20971520,
  array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ]
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- ----------------------------------------------------------------------------
-- Storage RLS Policies (storage.objects)
-- ----------------------------------------------------------------------------

-- team-assets
drop policy if exists "team_assets_public_read" on storage.objects;
create policy "team_assets_public_read"
  on storage.objects for select
  to public
  using (bucket_id = 'team-assets');

drop policy if exists "team_assets_admin_write" on storage.objects;
create policy "team_assets_admin_write"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'team-assets' and public.is_admin());

drop policy if exists "team_assets_admin_update" on storage.objects;
create policy "team_assets_admin_update"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'team-assets' and public.is_admin());

drop policy if exists "team_assets_admin_delete" on storage.objects;
create policy "team_assets_admin_delete"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'team-assets' and public.is_admin());

-- announcements
drop policy if exists "announcements_public_read" on storage.objects;
create policy "announcements_public_read"
  on storage.objects for select
  to public
  using (bucket_id = 'announcements');

drop policy if exists "announcements_authorized_write" on storage.objects;
create policy "announcements_authorized_write"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'announcements'
    and (
      public.is_admin()
      or public.supervisor_has_permission('can_manage_announcements')
      or public.supervisor_has_permission('can_manage_activities')
    )
  );

drop policy if exists "announcements_authorized_delete" on storage.objects;
create policy "announcements_authorized_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'announcements'
    and (
      public.is_admin()
      or public.supervisor_has_permission('can_manage_announcements')
      or public.supervisor_has_permission('can_manage_activities')
    )
  );

-- avatars (private: owner can read/write own folder <uid>/..., admin/supervisor can read)
drop policy if exists "avatars_authenticated_read" on storage.objects;
create policy "avatars_authenticated_read"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'avatars'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
      or public.supervisor_has_permission('can_view_members')
    )
  );

drop policy if exists "avatars_owner_or_admin_insert" on storage.objects;
create policy "avatars_owner_or_admin_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'avatars'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
    )
  );

drop policy if exists "avatars_owner_or_admin_update" on storage.objects;
create policy "avatars_owner_or_admin_update"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'avatars'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
    )
  );

drop policy if exists "avatars_owner_or_admin_delete" on storage.objects;
create policy "avatars_owner_or_admin_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'avatars'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
    )
  );

-- generated-documents (private: admin & authorized supervisor)
drop policy if exists "generated_docs_authorized_all" on storage.objects;
create policy "generated_docs_authorized_all"
  on storage.objects for all
  to authenticated
  using (
    bucket_id = 'generated-documents'
    and (public.is_admin() or public.supervisor_has_permission('can_export_reports'))
  )
  with check (
    bucket_id = 'generated-documents'
    and (public.is_admin() or public.supervisor_has_permission('can_export_reports'))
  );
