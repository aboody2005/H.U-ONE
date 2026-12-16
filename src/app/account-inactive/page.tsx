'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { ShieldOff, LogOut } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useLocale } from '@/components/providers/LocaleProvider';
import { BrandLogo } from '@/components/ui/BrandLogo';

export default function AccountInactivePage() {
  const { dict } = useLocale();
  const router = useRouter();

  const handleLogout = async () => {
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
    } catch {
      // ignore
    }
    router.push('/login');
    router.refresh();
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4">
      <div className="card w-full max-w-md p-8 text-center">
        <div className="mb-6 flex justify-center">
          <BrandLogo size="md" />
        </div>
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
          <ShieldOff className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-xl font-bold text-slate-900">
          {dict.auth.inactiveTitle}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          {dict.auth.inactiveSubtitle}
        </p>
        <button onClick={handleLogout} className="btn-secondary mt-6 w-full">
          <LogOut className="h-4 w-4" />
          {dict.common.logout}
        </button>
      </div>
    </div>
  );
}
