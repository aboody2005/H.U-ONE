import { cache } from 'react';
import { cookies } from 'next/headers';
import type { Locale } from '@/types/database';
import { DEFAULT_LOCALE, isValidLocale, LOCALE_COOKIE } from './config';

export const getServerLocale = cache(async (): Promise<Locale> => {
  const store = await cookies();
  const value = store.get(LOCALE_COOKIE)?.value;
  return isValidLocale(value) ? value : DEFAULT_LOCALE;
});
