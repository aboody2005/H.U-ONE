export type UserRole = 'admin' | 'supervisor' | 'member';
export type MembershipStatus = 'active' | 'inactive';
export type SessionStatus = 'scheduled' | 'active' | 'closed';
export type QrMode = 'fixed' | 'dynamic';
export type AttendanceStatus = 'present' | 'late' | 'excused';
export type AttendanceMethod = 'qr_internal' | 'qr_external' | 'manual';
export type ActivityStatus = 'upcoming' | 'ongoing' | 'completed' | 'cancelled';
export type Locale = 'ar' | 'en';

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  membership_id: string;
  avatar_url: string | null;
  role: UserRole;
  membership_status: MembershipStatus;
  department: string | null;
  notes: string | null;
  must_change_password: boolean;
  joined_at: string;
  created_at: string;
  updated_at: string;
}

export interface ProfileWithSignedAvatar extends Profile {
  avatar_signed_url?: string | null;
}

export interface EffectivePermissions {
  can_view_members: boolean;
  can_manage_attendance: boolean;
  can_edit_attendance_records: boolean;
  can_view_reports: boolean;
  can_export_reports: boolean;
  can_manage_announcements: boolean;
  can_manage_activities: boolean;
  allowed_departments: string[];
}

export type PermissionFlag = Exclude<keyof EffectivePermissions, 'allowed_departments'>;

export interface RolePermissionsRow {
  role: 'supervisor';
  can_view_members: boolean;
  can_manage_attendance: boolean;
  can_edit_attendance_records: boolean;
  can_view_reports: boolean;
  can_export_reports: boolean;
  can_manage_announcements: boolean;
  can_manage_activities: boolean;
  updated_by: string | null;
  updated_at: string;
}

export interface SupervisorPermissionsRow extends EffectivePermissions {
  supervisor_id: string;
  updated_by: string | null;
  updated_at: string;
}

export interface Activity {
  id: string;
  title: string;
  title_en: string | null;
  description: string;
  description_en: string | null;
  category: string;
  location: string | null;
  activity_date: string | null;
  starts_at: string | null;
  ends_at: string | null;
  image_url: string | null;
  status: ActivityStatus;
  is_featured: boolean;
  is_public: boolean;
  display_order: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface AttendanceSession {
  id: string;
  activity_id: string | null;
  title: string;
  activity_name: string;
  description: string | null;
  location: string | null;
  session_date: string;
  starts_at: string | null;
  ends_at: string | null;
  status: SessionStatus;
  qr_mode: QrMode;
  qr_refresh_seconds: number;
  qr_expires_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  creator?: Pick<Profile, 'id' | 'full_name' | 'membership_id' | 'role'> | null;
  present_count?: number;
  total_active_members?: number;
  attendance_percentage?: number;
}

export interface AttendanceToken {
  id: string;
  session_id: string;
  token_hash: string;
  token_type: QrMode;
  expires_at: string | null;
  revoked_at: string | null;
  created_by: string | null;
  created_at: string;
}

export interface AttendanceRecord {
  id: string;
  session_id: string;
  member_id: string;
  status: AttendanceStatus;
  attended_at: string;
  attendance_method: AttendanceMethod;
  token_id: string | null;
  registered_by: string | null;
  note: string | null;
  created_at: string;
  updated_at: string;
  member?: Pick<Profile, 'id' | 'full_name' | 'membership_id' | 'role' | 'department' | 'email' | 'membership_status' | 'avatar_url'>;
  registrar?: Pick<Profile, 'id' | 'full_name' | 'membership_id'> | null;
  session?: Pick<AttendanceSession, 'id' | 'title' | 'activity_name' | 'session_date' | 'location' | 'status'>;
}

export interface Announcement {
  id: string;
  title: string;
  title_en: string | null;
  summary: string | null;
  summary_en: string | null;
  content: string;
  content_en: string | null;
  image_url: string | null;
  is_published: boolean;
  is_pinned: boolean;
  display_order: number;
  published_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  creator?: Pick<Profile, 'id' | 'full_name'> | null;
}

export interface BilingualObjective {
  ar: string;
  en: string;
}

export interface HomepageConfig {
  show_about: boolean;
  show_announcements: boolean;
  show_activities: boolean;
  carousel_interval_ms: number;
  copyright_ar: string;
  copyright_en: string;
}

export interface SocialLinks {
  instagram?: string;
  facebook?: string;
  x?: string;
  linkedin?: string;
  youtube?: string;
  telegram?: string;
  website?: string;
}

export interface ContactInformation {
  email?: string;
  phone?: string;
  address_ar?: string;
  address_en?: string;
  working_hours_ar?: string;
  working_hours_en?: string;
}

export interface TeamSettings {
  id: number;
  team_name: string;
  team_name_ar: string;
  short_name: string;
  tagline: string;
  tagline_ar: string;
  logo_url: string | null;
  description: string;
  description_ar: string;
  vision: string;
  vision_ar: string;
  mission: string;
  mission_ar: string;
  objectives: BilingualObjective[];
  homepage_config: HomepageConfig;
  social_links: SocialLinks;
  contact_information: ContactInformation;
  updated_by: string | null;
  updated_at: string;
}

export interface AuditLog {
  id: string;
  actor_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  details: Record<string, unknown>;
  ip_address: string | null;
  created_at: string;
  actor?: Pick<Profile, 'id' | 'full_name' | 'membership_id' | 'role'> | null;
}

export type AttendanceRegistrationCode =
  | 'REGISTERED'
  | 'ALREADY_REGISTERED'
  | 'TOKEN_EXPIRED'
  | 'TOKEN_REVOKED'
  | 'INVALID_TOKEN'
  | 'SESSION_CLOSED'
  | 'SESSION_NOT_STARTED'
  | 'MEMBER_INACTIVE'
  | 'MEMBER_NOT_FOUND'
  | 'UNAUTHENTICATED'
  | 'RATE_LIMITED'
  | 'INVALID_METHOD'
  | 'SERVER_ERROR';

export interface AttendanceRegistrationResult {
  code: AttendanceRegistrationCode;
  record?: {
    id: string;
    attended_at: string;
  };
  session?: {
    id: string;
    title: string;
    activity_name: string;
    session_date: string;
    location: string | null;
  };
}
