import type { Locale } from '@/types/database';

export const DEFAULT_LOCALE: Locale = 'ar';
export const LOCALE_COOKIE = 'hu_one_locale';
export const SUPPORTED_LOCALES: Locale[] = ['ar', 'en'];

export function isValidLocale(value: string | null | undefined): value is Locale {
  return value === 'ar' || value === 'en';
}

export function getDirection(locale: Locale): 'rtl' | 'ltr' {
  return locale === 'ar' ? 'rtl' : 'ltr';
}
