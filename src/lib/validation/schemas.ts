import { z } from 'zod';

const optionalString = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null));

const optionalUrl = z
  .string()
  .trim()
  .max(1000)
  .optional()
  .nullable()
  .refine(
    (v) => !v || v.startsWith('https://') || v.startsWith('http://'),
    'Must be a valid http(s) URL'
  )
  .transform((v) => (v && v.length > 0 ? v : ''));

export const createMemberSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(160).toLowerCase(),
  phone: optionalString(30),
  membership_id: optionalString(40),
  role: z.enum(['admin', 'supervisor', 'member']).default('member'),
  membership_status: z.enum(['active', 'inactive']).default('active'),
  department: optionalString(100),
  joined_at: optionalString(20),
  notes: optionalString(1000),
  onboarding_mode: z.enum(['temporary_password', 'invite']).default('temporary_password'),
  initial_password: z
    .string()
    .min(8)
    .max(128)
    .optional()
    .or(z.literal('')),
});

export const updateMemberSchema = z.object({
  full_name: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email().max(160).toLowerCase().optional(),
  phone: optionalString(30),
  membership_id: z.string().trim().min(2).max(40).optional(),
  role: z.enum(['admin', 'supervisor', 'member']).optional(),
  membership_status: z.enum(['active', 'inactive']).optional(),
  department: optionalString(100),
  joined_at: optionalString(20),
  notes: optionalString(1000),
  avatar_url: optionalString(500),
  reset_password: z.string().min(8).max(128).optional().or(z.literal('')),
  must_change_password: z.boolean().optional(),
});

export const updateOwnProfileSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  phone: optionalString(30),
  department: optionalString(100),
  avatar_url: optionalString(500),
});

export const createSessionSchema = z.object({
  activity_id: z.string().uuid().optional().nullable().or(z.literal('')),
  title: z.string().trim().min(2).max(160),
  activity_name: z.string().trim().min(2).max(160),
  description: optionalString(2000),
  location: optionalString(200),
  session_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  starts_at: optionalString(10),
  ends_at: optionalString(10),
  status: z.enum(['scheduled', 'active', 'closed']).default('active'),
  qr_mode: z.enum(['fixed', 'dynamic']).default('fixed'),
  qr_refresh_seconds: z.coerce.number().int().min(15).max(300).default(45),
  qr_expires_at: optionalString(40),
});

export const updateSessionSchema = z.object({
  activity_id: z.string().uuid().optional().nullable().or(z.literal('')),
  title: z.string().trim().min(2).max(160).optional(),
  activity_name: z.string().trim().min(2).max(160).optional(),
  description: optionalString(2000),
  location: optionalString(200),
  session_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  starts_at: optionalString(10),
  ends_at: optionalString(10),
  status: z.enum(['scheduled', 'active', 'closed']).optional(),
  qr_mode: z.enum(['fixed', 'dynamic']).optional(),
  qr_refresh_seconds: z.coerce.number().int().min(15).max(300).optional(),
  qr_expires_at: optionalString(40),
});

export const scanAttendanceSchema = z.object({
  token: z.string().trim().min(16).max(512),
  method: z.enum(['qr_internal', 'qr_external']).default('qr_internal'),
});

export const manualAttendanceSchema = z.object({
  member_id: z.string().uuid(),
  status: z.enum(['present', 'late', 'excused']).default('present'),
  note: optionalString(500),
});

export const updateAttendanceRecordSchema = z.object({
  status: z.enum(['present', 'late', 'excused']),
  note: optionalString(500),
});

export const deleteAttendanceRecordSchema = z.object({
  reason: z.string().trim().min(3).max(500),
});

export const announcementSchema = z.object({
  title: z.string().trim().min(2).max(200),
  title_en: optionalString(200),
  summary: optionalString(500),
  summary_en: optionalString(500),
  content: z.string().trim().min(4).max(15000),
  content_en: optionalString(15000),
  image_url: optionalString(1000),
  is_published: z.boolean().default(false),
  is_pinned: z.boolean().default(false),
  display_order: z.coerce.number().int().min(0).max(9999).default(0),
  published_at: optionalString(40),
});

export const activitySchema = z.object({
  title: z.string().trim().min(2).max(200),
  title_en: optionalString(200),
  description: z.string().trim().max(5000).default(''),
  description_en: optionalString(5000),
  category: z.string().trim().min(1).max(60).default('عام'),
  location: optionalString(200),
  activity_date: optionalString(20),
  starts_at: optionalString(10),
  ends_at: optionalString(10),
  image_url: optionalString(1000),
  status: z.enum(['upcoming', 'ongoing', 'completed', 'cancelled']).default('upcoming'),
  is_featured: z.boolean().default(false),
  is_public: z.boolean().default(true),
  display_order: z.coerce.number().int().min(0).max(9999).default(0),
  supervisor_ids: z.array(z.string().uuid()).optional(),
});

export const teamSettingsSchema = z.object({
  team_name: z.string().trim().min(1).max(100),
  team_name_ar: z.string().trim().min(1).max(100),
  short_name: z.string().trim().min(1).max(40),
  tagline: z.string().trim().max(300).default(''),
  tagline_ar: z.string().trim().max(300).default(''),
  logo_url: optionalString(1000),
  description: z.string().trim().max(4000).default(''),
  description_ar: z.string().trim().max(4000).default(''),
  vision: z.string().trim().max(2000).default(''),
  vision_ar: z.string().trim().max(2000).default(''),
  mission: z.string().trim().max(2000).default(''),
  mission_ar: z.string().trim().max(2000).default(''),
  objectives: z
    .array(
      z.object({
        ar: z.string().trim().min(1).max(500),
        en: z.string().trim().max(500).default(''),
      })
    )
    .max(20)
    .default([]),
  homepage_config: z.object({
    show_about: z.boolean().default(true),
    show_announcements: z.boolean().default(true),
    show_activities: z.boolean().default(true),
    carousel_interval_ms: z.coerce.number().int().min(2000).max(20000).default(6000),
    copyright_ar: z.string().trim().max(300).default(''),
    copyright_en: z.string().trim().max(300).default(''),
  }),
  social_links: z.object({
    instagram: optionalUrl,
    facebook: optionalUrl,
    x: optionalUrl,
    linkedin: optionalUrl,
    youtube: optionalUrl,
    telegram: optionalUrl,
    website: optionalUrl,
  }),
  contact_information: z.object({
    email: z.string().trim().max(160).optional().default(''),
    phone: z.string().trim().max(40).optional().default(''),
    address_ar: z.string().trim().max(300).optional().default(''),
    address_en: z.string().trim().max(300).optional().default(''),
    working_hours_ar: z.string().trim().max(200).optional().default(''),
    working_hours_en: z.string().trim().max(200).optional().default(''),
  }),
});

export const permissionFlagsSchema = z.object({
  can_view_members: z.boolean(),
  can_manage_attendance: z.boolean(),
  can_edit_attendance_records: z.boolean(),
  can_view_reports: z.boolean(),
  can_export_reports: z.boolean(),
  can_manage_announcements: z.boolean(),
  can_manage_activities: z.boolean(),
});

export const supervisorOverrideSchema = permissionFlagsSchema.extend({
  supervisor_id: z.string().uuid(),
  allowed_departments: z.array(z.string().trim().min(1).max(100)).default([]),
  use_default: z.boolean().optional(),
});
