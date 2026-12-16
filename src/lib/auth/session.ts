import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import type {
  EffectivePermissions,
  PermissionFlag,
  Profile,
} from '@/types/database';

export const ADMIN_PERMISSIONS: EffectivePermissions = {
  can_view_members: true,
  can_manage_attendance: true,
  can_edit_attendance_records: true,
  can_view_reports: true,
  can_export_reports: true,
  can_manage_announcements: true,
  can_manage_activities: true,
  allowed_departments: [],
};

export const MEMBER_PERMISSIONS: EffectivePermissions = {
  can_view_members: false,
  can_manage_attendance: false,
  can_edit_attendance_records: false,
  can_view_reports: false,
  can_export_reports: false,
  can_manage_announcements: false,
  can_manage_activities: false,
  allowed_departments: [],
};

export const DEFAULT_SUPERVISOR_PERMISSIONS: EffectivePermissions = {
  can_view_members: true,
  can_manage_attendance: true,
  can_edit_attendance_records: false,
  can_view_reports: true,
  can_export_reports: true,
  can_manage_announcements: false,
  can_manage_activities: false,
  allowed_departments: [],
};

export interface AuthContext {
  user: User;
  profile: Profile;
  permissions: EffectivePermissions;
}

/**
 * Wrapped in React `cache()` so DashboardLayout, nested pages, and helpers
 * share a single verified Supabase Auth + profile lookup per server request.
 */
export const getAuthContext = cache(async (): Promise<AuthContext | null> => {
  if (!isSupabaseConfigured()) return null;

  // Skip remote auth call when visitor has no Supabase auth cookie at all
  const cookieStore = await cookies();
  const hasAuthCookie = cookieStore
    .getAll()
    .some((c) => c.name.startsWith('sb-') && c.name.includes('auth-token') && c.value.length > 0);
  if (!hasAuthCookie) return null;

  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) return null;

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single<Profile>();

  if (profileError || !profile) return null;

  let permissions: EffectivePermissions = MEMBER_PERMISSIONS;

  if (profile.role === 'admin' && profile.membership_status === 'active') {
    permissions = ADMIN_PERMISSIONS;
  } else if (profile.role === 'supervisor' && profile.membership_status === 'active') {
    // Fetch override and default supervisor role permissions in parallel
    const [{ data: override }, { data: defaults }] = await Promise.all([
      supabase
        .from('supervisor_permissions')
        .select('*')
        .eq('supervisor_id', profile.id)
        .maybeSingle(),
      supabase
        .from('role_permissions')
        .select('*')
        .eq('role', 'supervisor')
        .maybeSingle(),
    ]);

    if (override) {
      permissions = {
        can_view_members: Boolean(override.can_view_members),
        can_manage_attendance: Boolean(override.can_manage_attendance),
        can_edit_attendance_records: Boolean(override.can_edit_attendance_records),
        can_view_reports: Boolean(override.can_view_reports),
        can_export_reports: Boolean(override.can_export_reports),
        can_manage_announcements: Boolean(override.can_manage_announcements),
        can_manage_activities: Boolean(override.can_manage_activities),
        allowed_departments: Array.isArray(override.allowed_departments)
          ? override.allowed_departments
          : [],
      };
    } else if (defaults) {
      permissions = {
        can_view_members: Boolean(defaults.can_view_members),
        can_manage_attendance: Boolean(defaults.can_manage_attendance),
        can_edit_attendance_records: Boolean(defaults.can_edit_attendance_records),
        can_view_reports: Boolean(defaults.can_view_reports),
        can_export_reports: Boolean(defaults.can_export_reports),
        can_manage_announcements: Boolean(defaults.can_manage_announcements),
        can_manage_activities: Boolean(defaults.can_manage_activities),
        allowed_departments: [],
      };
    } else {
      permissions = DEFAULT_SUPERVISOR_PERMISSIONS;
    }
  }

  return { user, profile, permissions };
});

export async function requirePageAuth(options?: {
  allowPasswordChangePending?: boolean;
  redirectNext?: string;
}): Promise<AuthContext> {
  const ctx = await getAuthContext();
  if (!ctx) {
    const next = options?.redirectNext
      ? `?next=${encodeURIComponent(options.redirectNext)}`
      : '';
    redirect(`/login${next}`);
  }
  if (ctx.profile.membership_status !== 'active') {
    redirect('/account-inactive');
  }
  if (!options?.allowPasswordChangePending && ctx.profile.must_change_password) {
    redirect('/change-password');
  }
  return ctx;
}

export async function requirePageAdmin(): Promise<AuthContext> {
  const ctx = await requirePageAuth();
  if (ctx.profile.role !== 'admin') {
    redirect('/dashboard');
  }
  return ctx;
}

export async function requirePagePermission(flag: PermissionFlag): Promise<AuthContext> {
  const ctx = await requirePageAuth();
  if (ctx.profile.role === 'admin') return ctx;
  if (!ctx.permissions[flag]) {
    redirect('/dashboard');
  }
  return ctx;
}

export function hasPermission(ctx: AuthContext, flag: PermissionFlag): boolean {
  if (ctx.profile.membership_status !== 'active') return false;
  if (ctx.profile.role === 'admin') return true;
  return Boolean(ctx.permissions[flag]);
}

export function canSupervisorAccessDepartment(
  ctx: AuthContext,
  department: string | null | undefined
): boolean {
  if (ctx.profile.role === 'admin') return true;
  if (ctx.profile.role !== 'supervisor') return false;
  const allowed = ctx.permissions.allowed_departments;
  if (!allowed || allowed.length === 0) return true;
  return Boolean(department && allowed.includes(department));
}
