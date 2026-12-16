'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { usePathname } from 'next/navigation';

export interface BrandingState {
  logoUrl: string | null;
  teamName: string;
  teamNameAr: string;
  shortName: string;
  version: number;
}

interface BrandingContextValue extends BrandingState {
  updateBranding: (next: Partial<Omit<BrandingState, 'version'>>) => void;
}

const DEFAULT_BRANDING: BrandingState = {
  logoUrl: null,
  teamName: 'H.U ONE',
  teamNameAr: 'حدباء ون',
  shortName: 'H.U ONE',
  version: 1,
};

const BrandingContext = createContext<BrandingContextValue>({
  ...DEFAULT_BRANDING,
  updateBranding: () => {},
});

function syncDocumentFavicon(logoUrl: string | null, version: number) {
  if (typeof document === 'undefined') return;
  const href = logoUrl
    ? `/api/favicon?v=${version}`
    : `/brand/hu-one-logo.svg?v=${version}`;
  const appleHref = logoUrl
    ? `/api/favicon?size=180&v=${version}`
    : `/brand/hu-one-logo.svg?v=${version}`;

  const existingIcons = document.querySelectorAll<HTMLLinkElement>('link[rel="icon"]');
  if (
    existingIcons.length === 1 &&
    existingIcons[0].getAttribute('href') === href
  ) {
    return;
  }

  document
    .querySelectorAll(
      'link[rel="icon"], link[rel="shortcut icon"], link[rel="apple-touch-icon"]'
    )
    .forEach((el) => el.remove());

  const defs: Array<{ rel: string; href: string; sizes?: string }> = [
    { rel: 'icon', href, sizes: 'any' },
    { rel: 'shortcut icon', href },
    { rel: 'apple-touch-icon', href: appleHref },
  ];

  for (const def of defs) {
    const link = document.createElement('link');
    link.rel = def.rel;
    link.href = def.href;
    if (def.sizes) link.setAttribute('sizes', def.sizes);
    document.head.appendChild(link);
  }
}

export function BrandingProvider({
  initial,
  children,
}: {
  initial: BrandingState;
  children: React.ReactNode;
}) {
  const [state, setState] = useState<BrandingState>(initial);
  const pathname = usePathname();
  const { logoUrl, teamName, teamNameAr, shortName, version } = initial;

  // Keep client state synced when SSR refreshes branding (e.g. router.refresh())
  useEffect(() => {
    setState({ logoUrl, teamName, teamNameAr, shortName, version });
  }, [logoUrl, teamName, teamNameAr, shortName, version]);

  // Keep the browser tab favicon synced on initial mount, brand update, and SPA navigation
  useEffect(() => {
    syncDocumentFavicon(state.logoUrl, state.version);
  }, [state.logoUrl, state.version, pathname]);

  const updateBranding = useCallback(
    (next: Partial<Omit<BrandingState, 'version'>>) => {
      setState((prev) => ({
        ...prev,
        ...next,
        version: Date.now(),
      }));
    },
    []
  );

  const value = useMemo(
    () => ({ ...state, updateBranding }),
    [state, updateBranding]
  );

  return (
    <BrandingContext.Provider value={value}>
      {children}
    </BrandingContext.Provider>
  );
}

export function useBranding() {
  return useContext(BrandingContext);
}
