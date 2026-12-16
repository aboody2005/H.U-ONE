'use client';

import React from 'react';
import { cn } from '@/lib/utils';

interface BrandLogoProps {
  logoUrl?: string | null;
  teamName?: string;
  teamNameAr?: string;
  showText?: boolean;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  inverted?: boolean;
  className?: string;
}

const sizeMap = {
  sm: { box: 'h-8 w-8', title: 'text-sm', sub: 'text-[11px]' },
  md: { box: 'h-10 w-10', title: 'text-base', sub: 'text-xs' },
  lg: { box: 'h-12 w-12', title: 'text-lg', sub: 'text-xs' },
  xl: { box: 'h-16 w-16', title: 'text-2xl', sub: 'text-sm' },
};

export function BrandLogo({
  logoUrl,
  teamName = 'H.U ONE',
  teamNameAr = 'حدباء ون',
  showText = true,
  size = 'md',
  inverted = false,
  className,
}: BrandLogoProps) {
  const dims = sizeMap[size];

  return (
    <div className={cn('inline-flex items-center gap-3', className)}>
      <div
        className={cn(
          'relative shrink-0 overflow-hidden rounded-xl border',
          inverted
            ? 'border-white/20 bg-white/10'
            : 'border-slate-200 bg-brand-900',
          dims.box
        )}
      >
        {logoUrl ? (
          <img
            src={logoUrl}
            alt={teamName}
            className="qr-surface h-full w-full bg-white object-contain p-0.5"
          />
        ) : (
          <img
            src="/brand/hu-one-logo.svg"
            alt={teamName}
            className="h-full w-full object-cover"
          />
        )}
      </div>
      {showText && (
        <div className="flex flex-col items-start leading-tight">
          <span
            className={cn(
              'font-bold tracking-tight',
              dims.title,
              inverted ? 'text-white' : 'text-brand-950 dark:text-white'
            )}
          >
            {teamNameAr}
          </span>
          <span
            dir="ltr"
            className={cn(
              'inline-block font-latin font-semibold uppercase tracking-wider',
              dims.sub,
              inverted ? 'text-brand-200' : 'text-brand-600 dark:text-brand-300'
            )}
          >
            {teamName}
          </span>
        </div>
      )}
    </div>
  );
}
