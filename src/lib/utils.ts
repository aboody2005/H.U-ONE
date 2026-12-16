import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { Locale, TeamSettings } from '@/types/database';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const DEFAULT_TEAM_SETTINGS: TeamSettings = {
  id: 1,
  team_name: 'H.U ONE',
  team_name_ar: 'حدباء ون',
  short_name: 'H.U ONE',
  tagline: 'Organized teamwork, clear execution, measurable impact.',
  tagline_ar: 'عمل جماعي منظم، تنفيذ متقن، وأثر قابل للقياس.',
  logo_url: null,
  description:
    'H.U ONE is an organized, multidisciplinary team dedicated to delivering structured initiatives, projects, and collaborative excellence.',
  description_ar:
    'حدباء ون (H.U ONE) فريق منظم متعدد التخصصات يعمل على تنفيذ المشاريع والمبادرات والأنشطة وفق منهجية احترافية واضحة ومعايير عالية من الجودة والانضباط.',
  vision:
    'To be a leading model of structured, accountable, and high-impact teamwork.',
  vision_ar:
    'أن نكون نموذجاً رائداً للعمل الجماعي المنظم والمستدام القائم على الكفاءة والمسؤولية والأثر الملموس.',
  mission:
    'Empowering our members through clear coordination, transparent operations, and purposeful execution across every project and activity.',
  mission_ar:
    'تمكين أعضاء الفريق عبر التنسيق الفعّال، والإدارة الشفافة، والتنفيذ الاحترافي للمشاريع والأنشطة المشتركة.',
  objectives: [
    {
      ar: 'تعزيز ثقافة التنظيم والانضباط المؤسسي داخل الفريق.',
      en: 'Strengthen organizational discipline and structured coordination.',
    },
    {
      ar: 'تطوير مهارات الأعضاء وبناء قدرات قيادية وتنفيذية فعّالة.',
      en: 'Develop member capabilities across leadership and execution.',
    },
    {
      ar: 'تنفيذ برامج وأنشطة نوعية ذات قيمة حقيقية ومخرجات واضحة.',
      en: 'Deliver high-quality programs and activities with measurable outcomes.',
    },
    {
      ar: 'توثيق العمل ومتابعة الأداء والحضور بشفافية ودقة.',
      en: 'Maintain accurate documentation, attendance tracking, and transparent reporting.',
    },
  ],
  homepage_config: {
    show_about: true,
    show_announcements: true,
    show_activities: true,
    carousel_interval_ms: 6000,
    copyright_ar: 'جميع الحقوق محفوظة لفريق حدباء ون (H.U ONE).',
    copyright_en: 'All rights reserved to H.U ONE Team.',
  },
  social_links: {
    instagram: '',
    facebook: '',
    x: '',
    linkedin: '',
    youtube: '',
    telegram: '',
    website: '',
  },
  contact_information: {
    email: 'contact@hu-one.org',
    phone: '',
    address_ar: 'نينوى – الموصل',
    address_en: 'Mosul, Nineveh',
    working_hours_ar: 'الأحد – الخميس، 9:00 صباحاً – 4:00 مساءً',
    working_hours_en: 'Sunday – Thursday, 9:00 AM – 4:00 PM',
  },
  updated_by: null,
  updated_at: new Date().toISOString(),
};

export function formatDate(value: string | Date | null | undefined, locale: Locale = 'ar'): string {
  if (!value) return '—';
  const date = typeof value === 'string' ? new Date(value.length === 10 ? `${value}T00:00:00` : value) : value;
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-IQ' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    numberingSystem: 'latn',
  }).format(date);
}

export function formatDateTime(value: string | Date | null | undefined, locale: Locale = 'ar'): string {
  if (!value) return '—';
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-IQ' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    numberingSystem: 'latn',
  }).format(date);
}

export function formatTime(value: string | null | undefined, locale: Locale = 'ar'): string {
  if (!value) return '—';
  const parts = value.split(':');
  if (parts.length < 2) return value;
  const d = new Date();
  d.setHours(Number(parts[0]), Number(parts[1]), 0, 0);
  if (Number.isNaN(d.getTime())) return value;
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-IQ' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
    numberingSystem: 'latn',
  }).format(d);
}

export function getInitials(name: string | null | undefined): string {
  if (!name) return 'HU';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'HU';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/**
 * Prevents open-redirect attacks on login `next` query parameters.
 * Only permits single-slash same-origin relative paths.
 */
export function sanitizeRedirectPath(input: string | null | undefined, fallback = '/dashboard'): string {
  if (!input) return fallback;
  const trimmed = input.trim();
  if (!trimmed.startsWith('/')) return fallback;
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return fallback;
  if (/[\r\n\t\0]/.test(trimmed)) return fallback;
  try {
    const parsed = new URL(trimmed, 'http://localhost');
    if (parsed.origin !== 'http://localhost') return fallback;
    if (parsed.pathname === '/login') return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

/**
 * Extracts a raw attendance token from a scanned QR payload.
 * Accepts full URLs (https://domain/attendance/scan/TOKEN), relative paths,
 * or a plain base64url token string.
 */
export function extractAttendanceToken(rawInput: string | null | undefined): string | null {
  if (!rawInput) return null;
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  const tokenRegex = /^[A-Za-z0-9_-]{16,128}$/;

  try {
    const url = new URL(trimmed);
    const match = url.pathname.match(/\/attendance\/scan\/([^/?#]+)/);
    if (match?.[1]) {
      const candidate = decodeURIComponent(match[1]);
      return tokenRegex.test(candidate) ? candidate : null;
    }
  } catch {
    // Not an absolute URL; check relative path or raw token
  }

  const relMatch = trimmed.match(/\/attendance\/scan\/([^/?#]+)/);
  if (relMatch?.[1]) {
    try {
      const candidate = decodeURIComponent(relMatch[1]);
      return tokenRegex.test(candidate) ? candidate : null;
    } catch {
      return null;
    }
  }

  return tokenRegex.test(trimmed) ? trimmed : null;
}

export function getSiteUrl(requestHeaders?: Headers): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, '');
  }
  const vercelUrl = process.env.VERCEL_URL?.trim();
  if (vercelUrl && !requestHeaders) {
    return `https://${vercelUrl.replace(/\/+$/, '')}`;
  }
  if (requestHeaders) {
    const host = requestHeaders.get('x-forwarded-host') || requestHeaders.get('host');
    const proto = requestHeaders.get('x-forwarded-proto') || (host?.includes('localhost') ? 'http' : 'https');
    if (host) {
      return `${proto}://${host}`;
    }
  }
  return 'http://localhost:3000';
}

export function getClientIp(headers: Headers): string | null {
  const forwarded = headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0]?.trim() || null;
  }
  return headers.get('x-real-ip')?.trim() || null;
}

export function calculatePercentage(part: number, total: number): number {
  if (!total || total <= 0) return 0;
  return Math.round((part / total) * 1000) / 10;
}

export function localizedText(
  locale: Locale,
  ar: string | null | undefined,
  en?: string | null | undefined
): string {
  if (locale === 'en' && en && en.trim().length > 0) {
    return en;
  }
  return ar || en || '';
}

export function isValidSafeUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
