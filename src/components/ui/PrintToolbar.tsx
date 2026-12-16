'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { Printer, ArrowLeft, ArrowRight } from 'lucide-react';
import { useLocale } from '@/components/providers/LocaleProvider';

export function PrintToolbar({ backHref }: { backHref: string }) {
  const { dict, dir } = useLocale();
  const BackIcon = dir === 'rtl' ? ArrowRight : ArrowLeft;

  useEffect(() => {
    document.documentElement.classList.add('print-light');
    return () => {
      document.documentElement.classList.remove('print-light');
    };
  }, []);

  return (
    <div className="no-print sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-3 shadow-sm">
      <Link href={backHref} className="btn-secondary btn-sm">
        <BackIcon className="h-4 w-4" />
        {dict.common.back}
      </Link>
      <button
        type="button"
        onClick={() => window.print()}
        className="btn-primary btn-sm"
      >
        <Printer className="h-4 w-4" />
        {dict.common.print}
      </button>
    </div>
  );
}
