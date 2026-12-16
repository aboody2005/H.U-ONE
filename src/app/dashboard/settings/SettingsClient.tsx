'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Save, Plus, Trash2 } from 'lucide-react';
import { useLocale } from '@/components/providers/LocaleProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { ImageUploadField, PageHeader } from '@/components/ui/primitives';
import type { TeamSettings } from '@/types/database';

type TabKey = 'branding' | 'about' | 'homepage' | 'contact';

export function SettingsClient({ initial }: { initial: TeamSettings }) {
  const { dict } = useLocale();
  const toast = useToast();
  const router = useRouter();
  const [tab, setTab] = useState<TabKey>('branding');
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    team_name: initial.team_name,
    team_name_ar: initial.team_name_ar,
    short_name: initial.short_name,
    tagline: initial.tagline || '',
    tagline_ar: initial.tagline_ar || '',
    logo_url: initial.logo_url,
    description: initial.description || '',
    description_ar: initial.description_ar || '',
    vision: initial.vision || '',
    vision_ar: initial.vision_ar || '',
    mission: initial.mission || '',
    mission_ar: initial.mission_ar || '',
    objectives: initial.objectives || [],
    homepage_config: initial.homepage_config,
    social_links: {
      instagram: initial.social_links?.instagram || '',
      facebook: initial.social_links?.facebook || '',
      x: initial.social_links?.x || '',
      linkedin: initial.social_links?.linkedin || '',
      youtube: initial.social_links?.youtube || '',
      telegram: initial.social_links?.telegram || '',
      website: initial.social_links?.website || '',
    },
    contact_information: {
      email: initial.contact_information?.email || '',
      phone: initial.contact_information?.phone || '',
      address_ar: initial.contact_information?.address_ar || '',
      address_en: initial.contact_information?.address_en || '',
      working_hours_ar: initial.contact_information?.working_hours_ar || '',
      working_hours_en: initial.contact_information?.working_hours_en || '',
    },
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const cleanedObjectives = form.objectives.filter(
        (o) => o.ar.trim().length > 0
      );
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, objectives: cleanedObjectives }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || dict.common.errorGeneric);

      // Remove and re-insert <link rel="icon"> elements so Chromium/Edge
      // immediately repaint the tab favicon (mutating href alone is often cached).
      if (typeof document !== 'undefined') {
        const nextIcon = form.logo_url
          ? `/api/favicon?v=${Date.now()}`
          : `/brand/hu-one-logo.svg?v=${Date.now()}`;
        document
          .querySelectorAll(
            'link[rel="icon"], link[rel="shortcut icon"], link[rel="apple-touch-icon"]'
          )
          .forEach((el) => el.remove());

        for (const rel of ['icon', 'shortcut icon', 'apple-touch-icon']) {
          const link = document.createElement('link');
          link.rel = rel;
          link.href = nextIcon;
          document.head.appendChild(link);
        }
      }

      toast.success(dict.common.savedSuccess);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : dict.common.errorGeneric);
    } finally {
      setSaving(false);
    }
  };

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: 'branding', label: dict.settings.brandingTab },
    { key: 'about', label: dict.settings.aboutTab },
    { key: 'homepage', label: dict.settings.homepageTab },
    { key: 'contact', label: dict.settings.contactTab },
  ];

  return (
    <form onSubmit={handleSave}>
      <PageHeader
        title={dict.settings.title}
        subtitle={dict.settings.subtitle}
        actions={
          <button type="submit" disabled={saving} className="btn-primary">
            <Save className="h-4 w-4" />
            {saving ? dict.common.saving : dict.common.save}
          </button>
        }
      />

      <div className="mb-5 flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={tab === t.key ? 'btn-navy btn-sm' : 'btn-secondary btn-sm'}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="card p-6 space-y-5">
        {tab === 'branding' && (
          <>
            <ImageUploadField
              label={dict.settings.logo}
              hint={dict.settings.logoHint}
              bucket="team-assets"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              previewUrl={form.logo_url || '/brand/hu-one-logo.svg'}
              onUploaded={(res) => setForm({ ...form, logo_url: res.url })}
              onClear={
                form.logo_url ? () => setForm({ ...form, logo_url: null }) : undefined
              }
            />
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="input-label">{dict.settings.teamNameAr} *</label>
                <input
                  type="text"
                  required
                  value={form.team_name_ar}
                  onChange={(e) =>
                    setForm({ ...form, team_name_ar: e.target.value })
                  }
                  className="input-field"
                />
              </div>
              <div>
                <label className="input-label">{dict.settings.teamNameEn} *</label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={form.team_name}
                  onChange={(e) => setForm({ ...form, team_name: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="input-label">{dict.settings.shortName} *</label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={form.short_name}
                  onChange={(e) =>
                    setForm({ ...form, short_name: e.target.value })
                  }
                  className="input-field"
                />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="input-label">{dict.settings.taglineAr}</label>
                <input
                  type="text"
                  value={form.tagline_ar}
                  onChange={(e) =>
                    setForm({ ...form, tagline_ar: e.target.value })
                  }
                  className="input-field"
                />
              </div>
              <div>
                <label className="input-label">{dict.settings.taglineEn}</label>
                <input
                  type="text"
                  dir="ltr"
                  value={form.tagline}
                  onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                  className="input-field"
                />
              </div>
            </div>
          </>
        )}

        {tab === 'about' && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="input-label">{dict.settings.descriptionAr}</label>
                <textarea
                  rows={4}
                  value={form.description_ar}
                  onChange={(e) =>
                    setForm({ ...form, description_ar: e.target.value })
                  }
                  className="input-field"
                />
              </div>
              <div>
                <label className="input-label">{dict.settings.descriptionEn}</label>
                <textarea
                  rows={4}
                  dir="ltr"
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                  className="input-field"
                />
              </div>
              <div>
                <label className="input-label">{dict.settings.visionAr}</label>
                <textarea
                  rows={3}
                  value={form.vision_ar}
                  onChange={(e) => setForm({ ...form, vision_ar: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="input-label">{dict.settings.visionEn}</label>
                <textarea
                  rows={3}
                  dir="ltr"
                  value={form.vision}
                  onChange={(e) => setForm({ ...form, vision: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="input-label">{dict.settings.missionAr}</label>
                <textarea
                  rows={3}
                  value={form.mission_ar}
                  onChange={(e) =>
                    setForm({ ...form, mission_ar: e.target.value })
                  }
                  className="input-field"
                />
              </div>
              <div>
                <label className="input-label">{dict.settings.missionEn}</label>
                <textarea
                  rows={3}
                  dir="ltr"
                  value={form.mission}
                  onChange={(e) => setForm({ ...form, mission: e.target.value })}
                  className="input-field"
                />
              </div>
            </div>

            <div className="border-t border-slate-200 pt-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">
                  {dict.settings.objectives}
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    setForm({
                      ...form,
                      objectives: [...form.objectives, { ar: '', en: '' }],
                    })
                  }
                  className="btn-secondary btn-sm"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {dict.settings.addObjective}
                </button>
              </div>
              <div className="space-y-3">
                {form.objectives.map((obj, idx) => (
                  <div
                    key={idx}
                    className="grid items-center gap-2 sm:grid-cols-12"
                  >
                    <input
                      type="text"
                      placeholder="الهدف بالعربية"
                      value={obj.ar}
                      onChange={(e) => {
                        const copy = [...form.objectives];
                        copy[idx] = { ...copy[idx], ar: e.target.value };
                        setForm({ ...form, objectives: copy });
                      }}
                      className="input-field sm:col-span-6"
                    />
                    <input
                      type="text"
                      dir="ltr"
                      placeholder="Objective in English"
                      value={obj.en}
                      onChange={(e) => {
                        const copy = [...form.objectives];
                        copy[idx] = { ...copy[idx], en: e.target.value };
                        setForm({ ...form, objectives: copy });
                      }}
                      className="input-field sm:col-span-5"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setForm({
                          ...form,
                          objectives: form.objectives.filter((_, i) => i !== idx),
                        })
                      }
                      className="btn-ghost btn-sm text-red-600 sm:col-span-1"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {tab === 'homepage' && (
          <div className="space-y-5">
            <div className="space-y-3 text-sm">
              <label className="flex cursor-pointer items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={form.homepage_config.show_about}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      homepage_config: {
                        ...form.homepage_config,
                        show_about: e.target.checked,
                      },
                    })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-brand-600"
                />
                <span>{dict.settings.showAbout}</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={form.homepage_config.show_announcements}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      homepage_config: {
                        ...form.homepage_config,
                        show_announcements: e.target.checked,
                      },
                    })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-brand-600"
                />
                <span>{dict.settings.showAnnouncements}</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={form.homepage_config.show_activities}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      homepage_config: {
                        ...form.homepage_config,
                        show_activities: e.target.checked,
                      },
                    })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-brand-600"
                />
                <span>{dict.settings.showActivities}</span>
              </label>
            </div>

            <div className="max-w-xs">
              <label className="input-label">
                {dict.settings.carouselInterval}
              </label>
              <input
                type="number"
                min={2000}
                max={20000}
                step={500}
                value={form.homepage_config.carousel_interval_ms}
                onChange={(e) =>
                  setForm({
                    ...form,
                    homepage_config: {
                      ...form.homepage_config,
                      carousel_interval_ms: Number(e.target.value) || 6000,
                    },
                  })
                }
                className="input-field"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="input-label">{dict.settings.copyrightAr}</label>
                <input
                  type="text"
                  value={form.homepage_config.copyright_ar}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      homepage_config: {
                        ...form.homepage_config,
                        copyright_ar: e.target.value,
                      },
                    })
                  }
                  className="input-field"
                />
              </div>
              <div>
                <label className="input-label">{dict.settings.copyrightEn}</label>
                <input
                  type="text"
                  dir="ltr"
                  value={form.homepage_config.copyright_en}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      homepage_config: {
                        ...form.homepage_config,
                        copyright_en: e.target.value,
                      },
                    })
                  }
                  className="input-field"
                />
              </div>
            </div>
          </div>
        )}

        {tab === 'contact' && (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="input-label">{dict.members.email}</label>
                <input
                  type="email"
                  dir="ltr"
                  value={form.contact_information.email}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      contact_information: {
                        ...form.contact_information,
                        email: e.target.value,
                      },
                    })
                  }
                  className="input-field"
                />
              </div>
              <div>
                <label className="input-label">{dict.members.phone}</label>
                <input
                  type="tel"
                  dir="ltr"
                  value={form.contact_information.phone}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      contact_information: {
                        ...form.contact_information,
                        phone: e.target.value,
                      },
                    })
                  }
                  className="input-field"
                />
              </div>
              <div>
                <label className="input-label">{dict.settings.addressAr}</label>
                <input
                  type="text"
                  value={form.contact_information.address_ar}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      contact_information: {
                        ...form.contact_information,
                        address_ar: e.target.value,
                      },
                    })
                  }
                  className="input-field"
                />
              </div>
              <div>
                <label className="input-label">{dict.settings.addressEn}</label>
                <input
                  type="text"
                  dir="ltr"
                  value={form.contact_information.address_en}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      contact_information: {
                        ...form.contact_information,
                        address_en: e.target.value,
                      },
                    })
                  }
                  className="input-field"
                />
              </div>
              <div>
                <label className="input-label">
                  {dict.settings.workingHoursAr}
                </label>
                <input
                  type="text"
                  value={form.contact_information.working_hours_ar}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      contact_information: {
                        ...form.contact_information,
                        working_hours_ar: e.target.value,
                      },
                    })
                  }
                  className="input-field"
                />
              </div>
              <div>
                <label className="input-label">
                  {dict.settings.workingHoursEn}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={form.contact_information.working_hours_en}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      contact_information: {
                        ...form.contact_information,
                        working_hours_en: e.target.value,
                      },
                    })
                  }
                  className="input-field"
                />
              </div>
            </div>

            <div className="border-t border-slate-200 pt-5">
              <h3 className="mb-3 text-sm font-bold text-slate-900">
                {dict.public.footerFollow}
              </h3>
              <div className="grid gap-4 sm:grid-cols-2">
                {(
                  [
                    ['instagram', 'Instagram'],
                    ['facebook', 'Facebook'],
                    ['x', 'X (Twitter)'],
                    ['linkedin', 'LinkedIn'],
                    ['youtube', 'YouTube'],
                    ['telegram', 'Telegram'],
                    ['website', 'Website'],
                  ] as const
                ).map(([key, label]) => (
                  <div key={key}>
                    <label className="input-label">{label}</label>
                    <input
                      type="url"
                      dir="ltr"
                      placeholder="https://..."
                      value={form.social_links[key]}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          social_links: {
                            ...form.social_links,
                            [key]: e.target.value,
                          },
                        })
                      }
                      className="input-field"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </form>
  );
}
