'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type Theme = 'light' | 'dark';

export const THEME_COOKIE = 'hu_one_theme';
const THEME_STORAGE_KEY = 'hu_one_theme';

interface ThemeContextValue {
  theme: Theme;
  setTheme: (next: Theme) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function applyThemeToDom(next: Theme) {
  const root = document.documentElement;
  if (!root.classList.contains('print-light')) {
    root.classList.toggle('dark', next === 'dark');
    root.style.colorScheme = next;
  }
}

function persistTheme(next: Theme) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    // ignore storage restrictions (e.g. private browsing / embedded webviews)
  }
  try {
    const secure = window.location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=${60 * 60 * 24 * 365}; SameSite=Lax${secure}`;
  } catch {
    // ignore cookie errors
  }
}

function readStoredTheme(): Theme | null {
  try {
    const fromStorage = localStorage.getItem(THEME_STORAGE_KEY);
    if (fromStorage === 'dark' || fromStorage === 'light') return fromStorage;
  } catch {
    // ignore
  }
  try {
    const match = document.cookie.match(/(?:^|;\s*)hu_one_theme=(dark|light)/);
    if (match?.[1] === 'dark' || match?.[1] === 'light') return match[1];
  } catch {
    // ignore
  }
  return null;
}

export function ThemeProvider({
  initialTheme = null,
  children,
}: {
  initialTheme?: Theme | null;
  children: React.ReactNode;
}) {
  const [theme, setThemeState] = useState<Theme>(initialTheme ?? 'light');

  useEffect(() => {
    const isPrint = window.location.pathname.startsWith('/print/');
    if (isPrint) return;

    const stored = readStoredTheme() ?? initialTheme;
    const resolved: Theme =
      stored ??
      (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');

    setThemeState(resolved);
    applyThemeToDom(resolved);

    // Ensure cookie stays populated if user previously only had localStorage
    if (stored && !document.cookie.includes(`${THEME_COOKIE}=${stored}`)) {
      persistTheme(stored);
    }
  }, [initialTheme]);

  const setTheme = useCallback((next: Theme) => {
    setThemeState(next);
    applyThemeToDom(next);
    persistTheme(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next: Theme = prev === 'dark' ? 'light' : 'dark';
      applyThemeToDom(next);
      persistTheme(next);
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({ theme, setTheme, toggleTheme }),
    [theme, setTheme, toggleTheme]
  );

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return ctx;
}
