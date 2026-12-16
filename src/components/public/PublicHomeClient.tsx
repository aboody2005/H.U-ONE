'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ChevronLeft,
  ChevronRight,
  Target,
  Compass,
  CheckCircle2,
  Calendar,
  MapPin,
  Mail,
  Phone,
  Clock,
  LogIn,
  LayoutDashboard,
  Menu,
  X,
  Megaphone,
  Pin,
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Info,
} from 'lucide-react';
import { useLocale } from '@/components/providers/LocaleProvider';
import { activityStatusLabels } from '@/lib/i18n/dictionaries';
import { formatDate, isValidSafeUrl, localizedText } from '@/lib/utils';
import { BrandLogo } from '@/components/ui/BrandLogo';
import {
  LanguageSwitcher,
  Modal,
  StatusBadge,
  ThemeToggle,
} from '@/components/ui/primitives';
import type { Activity, Announcement, TeamSettings } from '@/types/database';

export function PublicHomeClient({
  settings,
  announcements,
  activities,
  isAuthenticated,
  isConfigured,
}: {
  settings: TeamSettings;
  announcements: Announcement[];
  activities: Activity[];
  isAuthenticated: boolean;
  isConfigured: boolean;
}) {
  const { dict, locale, dir } = useLocale();
  const [mobileMenu, setMobileMenu] = useState(false);
  const [slideIndex, setSlideIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [activePost, setActivePost] = useState<Announcement | null>(null);

  const count = announcements.length;
  const intervalMs = settings.homepage_config.carousel_interval_ms || 6000;

  useEffect(() => {
    if (count <= 1 || paused) return;
    const timer = setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % count);
    }, intervalMs);
    return () => clearInterval(timer);
  }, [count, paused, intervalMs]);

  const goPrev = () => setSlideIndex((prev) => (prev - 1 + count) % count);
  const goNext = () => setSlideIndex((prev) => (prev + 1) % count);

  const PrevIcon = dir === 'rtl' ? ChevronRight : ChevronLeft;
  const NextIcon = dir === 'rtl' ? ChevronLeft : ChevronRight;
  const ForwardArrow = dir === 'rtl' ? ArrowLeft : ArrowRight;

  const socialEntries = (
    [
      ['instagram', 'Instagram'],
      ['facebook', 'Facebook'],
      ['x', 'X'],
      ['linkedin', 'LinkedIn'],
      ['youtube', 'YouTube'],
      ['telegram', 'Telegram'],
      ['website', 'Website'],
    ] as const
  ).filter(([k]) => isValidSafeUrl(settings.social_links?.[k]));

  const currentPost = count > 0 ? announcements[slideIndex % count] : null;

  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900">
      {!isConfigured && (
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs font-medium text-amber-900">
          <Info className="me-1.5 inline h-3.5 w-3.5" />
          {dict.public.setupNotice}
        </div>
      )}

      {/* Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/">
            <BrandLogo
              logoUrl={settings.logo_url}
              teamName={settings.team_name}
              teamNameAr={settings.team_name_ar}
              size="md"
            />
          </Link>

          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex">
            {settings.homepage_config.show_about && (
              <a href="#about" className="transition hover:text-brand-700">
                {dict.common.about}
              </a>
            )}
            {settings.homepage_config.show_announcements && (
              <a href="#announcements" className="transition hover:text-brand-700">
                {dict.common.announcements}
              </a>
            )}
            {settings.homepage_config.show_activities && (
              <a href="#activities" className="transition hover:text-brand-700">
                {dict.common.activities}
              </a>
            )}
            <a href="#contact" className="transition hover:text-brand-700">
              {dict.common.contact}
            </a>
          </nav>

          <div className="hidden items-center gap-2.5 md:flex">
            <ThemeToggle />
            <LanguageSwitcher />
            <Link
              href={isAuthenticated ? '/dashboard' : '/login'}
              className="btn-primary btn-sm px-4 py-2"
            >
              {isAuthenticated ? (
                <>
                  <LayoutDashboard className="h-4 w-4" />
                  {dict.common.dashboard}
                </>
              ) : (
                <>
                  <LogIn className="h-4 w-4" />
                  {dict.common.memberPortal}
                </>
              )}
            </Link>
          </div>

          <div className="flex items-center gap-2 md:hidden">
            <ThemeToggle />
            <LanguageSwitcher />
            <button
              type="button"
              onClick={() => setMobileMenu((v) => !v)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
              aria-label={dict.common.openMenu}
            >
              {mobileMenu ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileMenu && (
          <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden">
            <div className="flex flex-col space-y-2 text-sm font-medium">
              {settings.homepage_config.show_about && (
                <a
                  href="#about"
                  onClick={() => setMobileMenu(false)}
                  className="rounded-lg px-3 py-2 text-slate-700 hover:bg-slate-50"
                >
                  {dict.common.about}
                </a>
              )}
              {settings.homepage_config.show_announcements && (
                <a
                  href="#announcements"
                  onClick={() => setMobileMenu(false)}
                  className="rounded-lg px-3 py-2 text-slate-700 hover:bg-slate-50"
                >
                  {dict.common.announcements}
                </a>
              )}
              {settings.homepage_config.show_activities && (
                <a
                  href="#activities"
                  onClick={() => setMobileMenu(false)}
                  className="rounded-lg px-3 py-2 text-slate-700 hover:bg-slate-50"
                >
                  {dict.common.activities}
                </a>
              )}
              <a
                href="#contact"
                onClick={() => setMobileMenu(false)}
                className="rounded-lg px-3 py-2 text-slate-700 hover:bg-slate-50"
              >
                {dict.common.contact}
              </a>
              <Link
                href={isAuthenticated ? '/dashboard' : '/login'}
                className="btn-primary mt-2 w-full"
              >
                {isAuthenticated ? dict.common.dashboard : dict.common.memberPortal}
              </Link>
            </div>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-200 bg-brand-950 text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'radial-gradient(#60a5fa 1px, transparent 1px)',
            backgroundSize: '28px 28px',
          }}
        />
        <div className="relative mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-28 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <div className="inline-flex items-center gap-2 rounded-full border border-brand-400/30 bg-brand-900 px-3.5 py-1 text-xs font-semibold text-brand-200">
                <span className="h-1.5 w-1.5 rounded-full bg-brand-400" />
                {dict.public.heroBadge}
              </div>
              <h1 className="mt-6 text-4xl font-bold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
                {locale === 'ar' ? settings.team_name_ar : settings.team_name}
                <span className="mt-2 block text-xl font-semibold sm:text-2xl">
                  <span
                    dir={locale === 'ar' ? 'ltr' : 'rtl'}
                    className={
                      locale === 'ar'
                        ? 'inline-block font-latin tracking-widest text-brand-300'
                        : 'inline-block font-arabic text-brand-300'
                    }
                  >
                    {locale === 'ar' ? settings.team_name : settings.team_name_ar}
                  </span>
                </span>
              </h1>
              <p className="mt-6 max-w-2xl text-base leading-relaxed text-slate-200 sm:text-lg">
                {localizedText(locale, settings.tagline_ar, settings.tagline)}
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  href={isAuthenticated ? '/dashboard' : '/login'}
                  className="btn bg-brand-600 px-6 py-3 text-sm font-semibold text-white hover:bg-brand-500"
                >
                  {isAuthenticated
                    ? dict.common.dashboard
                    : dict.public.heroPrimaryCta}
                  <ForwardArrow className="h-4 w-4" />
                </Link>
                {settings.homepage_config.show_about && (
                  <a
                    href="#about"
                    className="btn border border-white/25 bg-transparent px-6 py-3 text-sm font-semibold text-white hover:bg-white/10"
                  >
                    {dict.public.heroSecondaryCta}
                  </a>
                )}
              </div>
              <p className="mt-6 text-xs text-slate-400">
                {dict.public.privatePortalNote}
              </p>
            </div>

            <div className="flex justify-center lg:col-span-4 lg:justify-end">
              <div
                className={`flex h-52 w-52 items-center justify-center overflow-hidden rounded-full border-4 shadow-2xl ring-8 ring-brand-900/60 sm:h-64 sm:w-64 ${
                  settings.logo_url
                    ? 'qr-surface border-brand-400/35 bg-white'
                    : 'border-brand-400/25 bg-brand-900'
                }`}
              >
                <img
                  src={settings.logo_url || '/brand/hu-one-logo.svg'}
                  alt={settings.team_name}
                  className="h-full w-full rounded-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* About Section */}
      {settings.homepage_config.show_about && (
        <section id="about" className="border-b border-slate-200 bg-white py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-3xl">
              <p className="text-xs font-bold uppercase tracking-wider text-brand-600">
                {settings.short_name}
              </p>
              <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
                {dict.public.aboutTitle}
              </h2>
              <p className="mt-4 text-base leading-relaxed text-slate-600">
                {localizedText(
                  locale,
                  settings.description_ar,
                  settings.description
                )}
              </p>
            </div>

            <div className="mt-12 grid gap-6 md:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-7">
                <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-brand-900 text-white">
                  <Compass className="h-5 w-5" />
                </div>
                <h3 className="mt-5 text-lg font-bold text-slate-900">
                  {dict.public.vision}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                  {localizedText(locale, settings.vision_ar, settings.vision)}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-7">
                <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-brand-600 text-white">
                  <Target className="h-5 w-5" />
                </div>
                <h3 className="mt-5 text-lg font-bold text-slate-900">
                  {dict.public.mission}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                  {localizedText(locale, settings.mission_ar, settings.mission)}
                </p>
              </div>
            </div>

            {settings.objectives && settings.objectives.length > 0 && (
              <div className="mt-10 rounded-2xl border border-slate-200 bg-white p-7">
                <h3 className="text-lg font-bold text-slate-900">
                  {dict.public.objectives}
                </h3>
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  {settings.objectives.map((obj, idx) => (
                    <div
                      key={idx}
                      className="flex items-start gap-3 rounded-xl bg-slate-50 p-4"
                    >
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" />
                      <p className="text-sm leading-relaxed text-slate-700">
                        {localizedText(locale, obj.ar, obj.en)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Announcements Horizontal Carousel */}
      {settings.homepage_config.show_announcements && (
        <section
          id="announcements"
          className="border-b border-slate-200 bg-slate-50 py-20"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-3xl font-bold tracking-tight text-slate-900">
                  {dict.public.announcementsTitle}
                </h2>
                <p className="mt-2 text-sm text-slate-600">
                  {dict.public.announcementsSubtitle}
                </p>
              </div>
              {count > 1 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={goPrev}
                    className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-700 transition hover:border-brand-600 hover:text-brand-700"
                    aria-label="Previous announcement"
                  >
                    <PrevIcon className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={goNext}
                    className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-700 transition hover:border-brand-600 hover:text-brand-700"
                    aria-label="Next announcement"
                  >
                    <NextIcon className="h-5 w-5" />
                  </button>
                </div>
              )}
            </div>

            {!currentPost ? (
              <div className="mt-10 rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
                {dict.public.noAnnouncements}
              </div>
            ) : (
              <div
                className="mt-10"
                onMouseEnter={() => setPaused(true)}
                onMouseLeave={() => setPaused(false)}
              >
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
                  <div className="grid lg:grid-cols-12">
                    <div className="lg:col-span-5">
                      {currentPost.image_url ? (
                        <img
                          src={currentPost.image_url}
                          alt={localizedText(
                            locale,
                            currentPost.title,
                            currentPost.title_en
                          )}
                          loading="lazy"
                          decoding="async"
                          className="h-64 w-full object-cover lg:h-full lg:min-h-[340px]"
                        />
                      ) : (
                        <div className="flex h-64 w-full flex-col items-center justify-center bg-brand-900 p-8 text-center text-white lg:h-full lg:min-h-[340px]">
                          <Megaphone className="h-12 w-12 text-brand-300" />
                          <p className="mt-4 text-sm font-semibold text-brand-100">
                            {settings.team_name_ar} — {settings.team_name}
                          </p>
                        </div>
                      )}
                    </div>
                    <div className="flex flex-col justify-between p-7 sm:p-10 lg:col-span-7">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          {currentPost.is_pinned && (
                            <StatusBadge tone="blue">
                              <Pin className="h-3 w-3" />
                              {dict.public.pinned}
                            </StatusBadge>
                          )}
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                            <Calendar className="h-3.5 w-3.5" />
                            {formatDate(
                              currentPost.published_at || currentPost.created_at,
                              locale
                            )}
                          </span>
                        </div>
                        <h3 className="mt-4 text-2xl font-bold leading-snug text-slate-900">
                          {localizedText(
                            locale,
                            currentPost.title,
                            currentPost.title_en
                          )}
                        </h3>
                        <p className="mt-4 line-clamp-4 text-sm leading-loose text-slate-600 sm:text-base">
                          {localizedText(
                            locale,
                            currentPost.summary || currentPost.content,
                            currentPost.summary_en || currentPost.content_en
                          )}
                        </p>
                      </div>
                      <div className="mt-8 flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => setActivePost(currentPost)}
                          className="btn-navy btn-sm px-5 py-2.5"
                        >
                          {dict.public.readMore}
                          <ForwardArrow className="h-4 w-4" />
                        </button>
                        {count > 1 && (
                          <div className="flex items-center gap-1.5">
                            {announcements.map((item, idx) => (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => setSlideIndex(idx)}
                                aria-label={`Slide ${idx + 1}`}
                                className={`h-2 rounded-full transition-all ${
                                  idx === slideIndex % count
                                    ? 'w-7 bg-brand-600'
                                    : 'w-2 bg-slate-300 hover:bg-slate-400'
                                }`}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Activities Section */}
      {settings.homepage_config.show_activities && (
        <section id="activities" className="bg-white py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <h2 className="text-3xl font-bold tracking-tight text-slate-900">
              {dict.public.activitiesTitle}
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              {dict.public.activitiesSubtitle}
            </p>

            {activities.length === 0 ? (
              <div className="mt-10 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-12 text-center text-sm text-slate-500">
                {dict.public.noActivities}
              </div>
            ) : (
              <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {activities.map((act) => (
                  <article
                    key={act.id}
                    className="card card-hover flex flex-col overflow-hidden"
                  >
                    {act.image_url && (
                      <img
                        src={act.image_url}
                        alt={localizedText(locale, act.title, act.title_en)}
                        loading="lazy"
                        decoding="async"
                        className="h-48 w-full border-b border-slate-100 object-cover"
                      />
                    )}
                    <div className="flex flex-1 flex-col p-6">
                      <div className="flex items-center gap-2">
                        <StatusBadge tone="blue">{act.category}</StatusBadge>
                        <StatusBadge
                          tone={
                            act.status === 'upcoming'
                              ? 'amber'
                              : act.status === 'ongoing'
                                ? 'green'
                                : 'slate'
                          }
                        >
                          {activityStatusLabels[locale][act.status]}
                        </StatusBadge>
                      </div>
                      <h3 className="mt-4 text-lg font-bold text-slate-900">
                        {localizedText(locale, act.title, act.title_en)}
                      </h3>
                      <p className="mt-2 line-clamp-3 flex-1 text-sm leading-relaxed text-slate-600">
                        {localizedText(
                          locale,
                          act.description,
                          act.description_en
                        )}
                      </p>
                      <div className="mt-5 space-y-1.5 border-t border-slate-100 pt-4 text-xs text-slate-500">
                        {act.activity_date && (
                          <p className="flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5 text-brand-600" />
                            {formatDate(act.activity_date, locale)}
                          </p>
                        )}
                        {act.location && (
                          <p className="flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-brand-600" />
                            {act.location}
                          </p>
                        )}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Footer */}
      <footer id="contact" className="mt-auto bg-brand-950 text-slate-300">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="grid gap-10 md:grid-cols-12">
            <div className="md:col-span-5">
              <BrandLogo
                logoUrl={settings.logo_url}
                teamName={settings.team_name}
                teamNameAr={settings.team_name_ar}
                size="md"
                inverted
              />
              <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-400">
                {localizedText(locale, settings.tagline_ar, settings.tagline)}
              </p>
            </div>

            <div className="md:col-span-3">
              <h3 className="text-sm font-bold text-white">
                {dict.public.footerQuickLinks}
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li>
                  <a href="#about" className="hover:text-white">
                    {dict.common.about}
                  </a>
                </li>
                <li>
                  <a href="#announcements" className="hover:text-white">
                    {dict.common.announcements}
                  </a>
                </li>
                <li>
                  <a href="#activities" className="hover:text-white">
                    {dict.common.activities}
                  </a>
                </li>
                <li>
                  <Link href="/login" className="hover:text-white">
                    {dict.common.memberPortal}
                  </Link>
                </li>
              </ul>
            </div>

            <div className="md:col-span-4">
              <h3 className="text-sm font-bold text-white">
                {dict.public.footerContact}
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                {settings.contact_information?.email && (
                  <li className="flex items-center gap-2">
                    <Mail className="h-4 w-4 text-brand-400" />
                    <a
                      href={`mailto:${settings.contact_information.email}`}
                      dir="ltr"
                      className="hover:text-white"
                    >
                      {settings.contact_information.email}
                    </a>
                  </li>
                )}
                {settings.contact_information?.phone && (
                  <li className="flex items-center gap-2">
                    <Phone className="h-4 w-4 text-brand-400" />
                    <span dir="ltr">{settings.contact_information.phone}</span>
                  </li>
                )}
                {(settings.contact_information?.address_ar ||
                  settings.contact_information?.address_en) && (
                  <li className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-brand-400" />
                    <span>
                      {localizedText(
                        locale,
                        settings.contact_information.address_ar,
                        settings.contact_information.address_en
                      )}
                    </span>
                  </li>
                )}
                {(settings.contact_information?.working_hours_ar ||
                  settings.contact_information?.working_hours_en) && (
                  <li className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-brand-400" />
                    <span>
                      {localizedText(
                        locale,
                        settings.contact_information.working_hours_ar,
                        settings.contact_information.working_hours_en
                      )}
                    </span>
                  </li>
                )}
              </ul>

              {socialEntries.length > 0 && (
                <div className="mt-5 flex flex-wrap gap-2">
                  {socialEntries.map(([key, label]) => (
                    <a
                      key={key}
                      href={settings.social_links[key]}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/15"
                    >
                      {label}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="mt-10 border-t border-white/10 pt-6 text-center text-xs text-slate-400 sm:flex sm:items-center sm:justify-between">
            <p>
              © {new Date().getFullYear()}{' '}
              {localizedText(
                locale,
                settings.homepage_config.copyright_ar,
                settings.homepage_config.copyright_en
              )}
            </p>
            <p className="mt-2 sm:mt-0">{dict.public.privatePortalNote}</p>
          </div>
        </div>
      </footer>

      {/* Announcement Reader Modal */}
      <Modal
        open={Boolean(activePost)}
        onClose={() => setActivePost(null)}
        title={
          activePost
            ? localizedText(locale, activePost.title, activePost.title_en)
            : ''
        }
        description={
          activePost
            ? formatDate(
                activePost.published_at || activePost.created_at,
                locale
              )
            : ''
        }
        size="lg"
      >
        {activePost && (
          <div className="space-y-4">
            {activePost.image_url && (
              <img
                src={activePost.image_url}
                alt={activePost.title}
                className="max-h-80 w-full rounded-xl object-cover"
              />
            )}
            <div className="whitespace-pre-line text-sm leading-loose text-slate-700">
              {localizedText(locale, activePost.content, activePost.content_en)}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
