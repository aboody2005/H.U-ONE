'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  QrCode,
  ScanLine,
  CalendarCheck,
  CalendarDays,
  Megaphone,
  FileBarChart2,
  Settings,
  ShieldCheck,
  ScrollText,
  UserCircle,
  LogOut,
  Menu,
  X,
  ExternalLink,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { createClient } from '@/lib/supabase/client';
import { useLocale } from '@/components/providers/LocaleProvider';
import { roleLabels } from '@/lib/i18n/dictionaries';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { Avatar, LanguageSwitcher, ThemeToggle } from '@/components/ui/primitives';
import type {
  EffectivePermissions,
  Profile,
  TeamSettings,
} from '@/types/database';

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  exact?: boolean;
}

export function DashboardShell({
  profile,
  avatarSignedUrl,
  permissions,
  settings,
  children,
}: {
  profile: Profile;
  avatarSignedUrl?: string | null;
  permissions: EffectivePermissions;
  settings: TeamSettings;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { dict, locale } = useLocale();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const isAdmin = profile.role === 'admin';
  const isSupervisor = profile.role === 'supervisor';

  const mainNav: NavItem[] = [];
  const adminNav: NavItem[] = [];

  if (isAdmin) {
    mainNav.push(
      { href: '/dashboard', label: dict.nav.overview, icon: LayoutDashboard, exact: true },
      { href: '/dashboard/members', label: dict.nav.members, icon: Users },
      { href: '/dashboard/attendance', label: dict.nav.attendance, icon: QrCode },
      { href: '/dashboard/activities', label: dict.nav.activities, icon: CalendarDays },
      { href: '/dashboard/announcements', label: dict.nav.announcements, icon: Megaphone },
      { href: '/dashboard/reports', label: dict.nav.reports, icon: FileBarChart2 }
    );
    adminNav.push(
      { href: '/dashboard/settings', label: dict.nav.settings, icon: Settings },
      { href: '/dashboard/permissions', label: dict.nav.permissions, icon: ShieldCheck },
      { href: '/dashboard/audit-logs', label: dict.nav.auditLogs, icon: ScrollText }
    );
  } else if (isSupervisor) {
    mainNav.push({
      href: '/dashboard',
      label: dict.nav.overview,
      icon: LayoutDashboard,
      exact: true,
    });
    if (permissions.can_view_members) {
      mainNav.push({
        href: '/dashboard/members',
        label: dict.nav.authorizedMembers,
        icon: Users,
      });
    }
    mainNav.push({
      href: '/dashboard/activities',
      label: dict.nav.assignedActivities,
      icon: CalendarDays,
    });
    if (permissions.can_manage_attendance || permissions.can_view_reports) {
      mainNav.push({
        href: '/dashboard/attendance',
        label: dict.nav.attendance,
        icon: QrCode,
      });
    }
    mainNav.push({
      href: '/dashboard/announcements',
      label: dict.nav.announcements,
      icon: Megaphone,
    });
    if (permissions.can_view_reports) {
      mainNav.push({
        href: '/dashboard/reports',
        label: dict.nav.reports,
        icon: FileBarChart2,
      });
    }
  } else {
    mainNav.push(
      { href: '/dashboard', label: dict.nav.myDashboard, icon: LayoutDashboard, exact: true },
      { href: '/dashboard/scanner', label: dict.nav.qrScanner, icon: ScanLine },
      { href: '/dashboard/my-attendance', label: dict.nav.myAttendance, icon: CalendarCheck },
      { href: '/dashboard/announcements', label: dict.nav.announcements, icon: Megaphone },
      { href: '/dashboard/profile', label: dict.nav.myProfile, icon: UserCircle }
    );
  }

  const isActive = (item: NavItem) => {
    if (item.exact) return pathname === item.href;
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  };

  const handleLogout = async () => {
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
    } catch {
      await fetch('/api/auth/logout', { method: 'POST' });
    }
    router.push('/login');
    router.refresh();
  };

  const renderNavLink = (item: NavItem) => {
    const active = isActive(item);
    const Icon = item.icon;
    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={() => setSidebarOpen(false)}
        className={cn(
          'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
          active
            ? 'bg-brand-50 text-brand-700'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
        )}
      >
        <Icon
          className={cn(
            'h-[18px] w-[18px] shrink-0',
            active ? 'text-brand-600' : 'text-slate-400'
          )}
        />
        <span className="truncate">{item.label}</span>
      </Link>
    );
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white">
      <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4">
        <Link href="/dashboard" onClick={() => setSidebarOpen(false)}>
          <BrandLogo
            logoUrl={settings.logo_url}
            teamName={settings.team_name}
            teamNameAr={settings.team_name_ar}
            size="sm"
          />
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
          aria-label={dict.common.closeMenu}
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
        <div>
          <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {dict.nav.mainGroup}
          </p>
          <div className="space-y-1">{mainNav.map(renderNavLink)}</div>
        </div>

        {adminNav.length > 0 && (
          <div>
            <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {dict.nav.adminGroup}
            </p>
            <div className="space-y-1">{adminNav.map(renderNavLink)}</div>
          </div>
        )}

        {(isAdmin || isSupervisor) && (
          <div>
            <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {dict.nav.accountGroup}
            </p>
            <div className="space-y-1">
              {renderNavLink({
                href: '/dashboard/scanner',
                label: dict.nav.qrScanner,
                icon: ScanLine,
              })}
              {renderNavLink({
                href: '/dashboard/profile',
                label: dict.nav.myProfile,
                icon: UserCircle,
              })}
            </div>
          </div>
        )}
      </nav>

      <div className="border-t border-slate-200 p-3">
        <div className="mb-2 flex items-center gap-3 rounded-lg bg-slate-50 px-3 py-2.5">
          <Avatar src={avatarSignedUrl} name={profile.full_name} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-slate-900">
              {profile.full_name}
            </p>
            <p className="truncate text-[11px] text-slate-500">
              {roleLabels[locale][profile.role]} ·{' '}
              <span dir="ltr" className="font-mono">
                {profile.membership_id}
              </span>
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-red-600 transition hover:bg-red-50"
        >
          <LogOut className="h-4 w-4" />
          {dict.common.logout}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden w-64 shrink-0 border-e border-slate-200 bg-white lg:fixed lg:inset-y-0 lg:start-0 lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] border-e border-slate-200 bg-white shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col lg:ps-64">
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label={dict.common.openMenu}
            >
              <Menu className="h-5 w-5" />
            </button>
            <Link href="/dashboard" className="lg:hidden">
              <BrandLogo
                logoUrl={settings.logo_url}
                teamName={settings.team_name}
                teamNameAr={settings.team_name_ar}
                size="sm"
                showText={false}
              />
            </Link>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/dashboard/scanner"
              className="btn-primary btn-sm hidden sm:inline-flex"
            >
              <ScanLine className="h-3.5 w-3.5" />
              {dict.nav.qrScanner}
            </Link>
            <Link
              href="/"
              target="_blank"
              className="btn-ghost btn-sm text-slate-600"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{dict.common.publicWebsite}</span>
            </Link>
            <ThemeToggle />
            <LanguageSwitcher />
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
