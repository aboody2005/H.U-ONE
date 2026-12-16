'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Plus,
  CalendarDays,
  MapPin,
  Edit3,
  Trash2,
  Star,
} from 'lucide-react';
import { useLocale } from '@/components/providers/LocaleProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { activityStatusLabels } from '@/lib/i18n/dictionaries';
import { formatDate, localizedText } from '@/lib/utils';
import {
  ConfirmDialog,
  EmptyState,
  ImageUploadField,
  Modal,
  PageHeader,
  Skeleton,
  StatusBadge,
} from '@/components/ui/primitives';
import type { Activity, ActivityStatus } from '@/types/database';

type ActivityWithSupervisors = Activity & { supervisor_ids: string[] };

export function ActivitiesClient({
  isAdmin,
  canManage,
  supervisors,
  initialItems,
}: {
  isAdmin: boolean;
  canManage: boolean;
  supervisors: Array<{ id: string; full_name: string; membership_id: string }>;
  initialItems?: ActivityWithSupervisors[];
}) {
  const { dict, locale } = useLocale();
  const toast = useToast();

  const [items, setItems] = useState<ActivityWithSupervisors[]>(initialItems ?? []);
  const [loading, setLoading] = useState(initialItems === undefined);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ActivityWithSupervisors | null>(null);
  const [deleteTarget, setDeleteTarget] =
    useState<ActivityWithSupervisors | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    title: '',
    title_en: '',
    description: '',
    description_en: '',
    category: 'اجتماع',
    location: '',
    activity_date: '',
    starts_at: '',
    ends_at: '',
    image_url: null as string | null,
    status: 'upcoming' as ActivityStatus,
    is_featured: true,
    is_public: true,
    display_order: 0,
    supervisor_ids: [] as string[],
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/activities');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setItems(data.activities || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : dict.common.errorGeneric);
    } finally {
      setLoading(false);
    }
  }, [toast, dict.common.errorGeneric]);

  useEffect(() => {
    if (initialItems === undefined) {
      load();
    }
  }, [initialItems, load]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      title: '',
      title_en: '',
      description: '',
      description_en: '',
      category: 'اجتماع',
      location: '',
      activity_date: '',
      starts_at: '',
      ends_at: '',
      image_url: null,
      status: 'upcoming',
      is_featured: true,
      is_public: true,
      display_order: 0,
      supervisor_ids: [],
    });
    setFormOpen(true);
  };

  const openEdit = (a: ActivityWithSupervisors) => {
    setEditing(a);
    setForm({
      title: a.title,
      title_en: a.title_en || '',
      description: a.description,
      description_en: a.description_en || '',
      category: a.category,
      location: a.location || '',
      activity_date: a.activity_date || '',
      starts_at: a.starts_at || '',
      ends_at: a.ends_at || '',
      image_url: a.image_url,
      status: a.status,
      is_featured: a.is_featured,
      is_public: a.is_public,
      display_order: a.display_order,
      supervisor_ids: a.supervisor_ids || [],
    });
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editing ? `/api/activities/${editing.id}` : '/api/activities';
      const method = editing ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success(dict.common.savedSuccess);
      setFormOpen(false);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : dict.common.errorGeneric);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/activities/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || dict.common.errorGeneric);
      }
      toast.success(dict.common.savedSuccess);
      setDeleteTarget(null);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : dict.common.errorGeneric);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title={canManage ? dict.activities.title : dict.activities.assignedTitle}
        subtitle={dict.activities.subtitle}
        actions={
          canManage ? (
            <button type="button" onClick={openCreate} className="btn-primary">
              <Plus className="h-4 w-4" />
              {dict.activities.create}
            </button>
          ) : undefined
        }
      />

      {loading ? (
        <Skeleton className="h-64 w-full rounded-xl" />
      ) : items.length === 0 ? (
        <EmptyState icon={CalendarDays} title={dict.activities.noItems} />
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {items.map((a) => (
            <div key={a.id} className="card flex flex-col overflow-hidden">
              {a.image_url && (
                <img
                  src={a.image_url}
                  alt={a.title}
                  className="h-40 w-full border-b border-slate-100 object-cover"
                />
              )}
              <div className="flex flex-1 flex-col p-5">
                <div className="mb-2 flex flex-wrap items-center gap-1.5">
                  <StatusBadge tone="blue">{a.category}</StatusBadge>
                  <StatusBadge
                    tone={
                      a.status === 'upcoming'
                        ? 'amber'
                        : a.status === 'ongoing'
                          ? 'green'
                          : a.status === 'completed'
                            ? 'slate'
                            : 'red'
                    }
                  >
                    {activityStatusLabels[locale][a.status]}
                  </StatusBadge>
                  {a.is_featured && (
                    <Star className="ms-auto h-4 w-4 fill-amber-400 text-amber-500" />
                  )}
                </div>
                <h2 className="text-base font-bold text-slate-900">
                  {localizedText(locale, a.title, a.title_en)}
                </h2>
                <p className="mt-1.5 line-clamp-3 flex-1 text-sm text-slate-600">
                  {localizedText(locale, a.description, a.description_en)}
                </p>
                <div className="mt-4 space-y-1 text-xs text-slate-500">
                  {a.activity_date && (
                    <p className="flex items-center gap-1.5">
                      <CalendarDays className="h-3.5 w-3.5" />
                      {formatDate(a.activity_date, locale)}
                    </p>
                  )}
                  {a.location && (
                    <p className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5" />
                      {a.location}
                    </p>
                  )}
                </div>
                {canManage && (
                  <div className="mt-4 flex justify-end gap-1 border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      onClick={() => openEdit(a)}
                      className="btn-ghost btn-sm"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(a)}
                        className="btn-ghost btn-sm text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? dict.activities.edit : dict.activities.create}
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <ImageUploadField
            label={dict.announcements.image}
            bucket="announcements"
            previewUrl={form.image_url}
            onUploaded={(res) => setForm({ ...form, image_url: res.url })}
            onClear={() => setForm({ ...form, image_url: null })}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="input-label">{dict.activities.activityTitle} *</label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="input-label">{dict.activities.activityTitleEn}</label>
              <input
                type="text"
                dir="ltr"
                value={form.title_en}
                onChange={(e) => setForm({ ...form, title_en: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="input-label">{dict.activities.category}</label>
              <input
                type="text"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="input-label">{dict.common.status}</label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm({ ...form, status: e.target.value as ActivityStatus })
                }
                className="input-field"
              >
                {(['upcoming', 'ongoing', 'completed', 'cancelled'] as const).map(
                  (st) => (
                    <option key={st} value={st}>
                      {activityStatusLabels[locale][st]}
                    </option>
                  )
                )}
              </select>
            </div>
            <div>
              <label className="input-label">{dict.common.date}</label>
              <input
                type="date"
                value={form.activity_date}
                onChange={(e) =>
                  setForm({ ...form, activity_date: e.target.value })
                }
                className="input-field"
              />
            </div>
            <div>
              <label className="input-label">{dict.common.location}</label>
              <input
                type="text"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                className="input-field"
              />
            </div>
          </div>
          <div>
            <label className="input-label">{dict.attendance.description}</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="input-field"
            />
          </div>
          <div>
            <label className="input-label">Description (English)</label>
            <textarea
              rows={2}
              dir="ltr"
              value={form.description_en}
              onChange={(e) =>
                setForm({ ...form, description_en: e.target.value })
              }
              className="input-field"
            />
          </div>

          {isAdmin && supervisors.length > 0 && (
            <div>
              <label className="input-label">
                {dict.activities.assignedSupervisors}
              </label>
              <div className="grid gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-2">
                {supervisors.map((sup) => (
                  <label
                    key={sup.id}
                    className="flex cursor-pointer items-center gap-2 text-sm"
                  >
                    <input
                      type="checkbox"
                      checked={form.supervisor_ids.includes(sup.id)}
                      onChange={(e) => {
                        setForm((prev) => ({
                          ...prev,
                          supervisor_ids: e.target.checked
                            ? [...prev.supervisor_ids, sup.id]
                            : prev.supervisor_ids.filter((id) => id !== sup.id),
                        }));
                      }}
                    />
                    <span>
                      {sup.full_name}{' '}
                      <span className="font-mono text-xs text-slate-400">
                        ({sup.membership_id})
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-6 text-sm">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={form.is_featured}
                onChange={(e) =>
                  setForm({ ...form, is_featured: e.target.checked })
                }
              />
              <span>{dict.activities.isFeatured}</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={form.is_public}
                onChange={(e) => setForm({ ...form, is_public: e.target.checked })}
              />
              <span>{dict.activities.isPublic}</span>
            </label>
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="btn-secondary"
            >
              {dict.common.cancel}
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? dict.common.saving : dict.common.save}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={saving}
        danger
        title={dict.common.delete}
        message={dict.activities.confirmDelete}
      />
    </div>
  );
}
