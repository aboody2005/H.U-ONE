'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Plus,
  Megaphone,
  Pin,
  Edit3,
  Trash2,
  Eye,
  EyeOff,
  Calendar,
} from 'lucide-react';
import { useLocale } from '@/components/providers/LocaleProvider';
import { useToast } from '@/components/providers/ToastProvider';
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
import type { Announcement } from '@/types/database';

export function AnnouncementsClient({
  canManage,
  initialItems,
}: {
  canManage: boolean;
  initialItems?: Announcement[];
}) {
  const { dict, locale } = useLocale();
  const toast = useToast();

  const [items, setItems] = useState<Announcement[]>(initialItems ?? []);
  const [loading, setLoading] = useState(initialItems === undefined);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Announcement | null>(null);
  const [viewing, setViewing] = useState<Announcement | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Announcement | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    title: '',
    title_en: '',
    summary: '',
    summary_en: '',
    content: '',
    content_en: '',
    image_url: '' as string | null,
    is_published: true,
    is_pinned: false,
    display_order: 0,
    published_at: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/announcements');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setItems(data.announcements || []);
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
      summary: '',
      summary_en: '',
      content: '',
      content_en: '',
      image_url: null,
      is_published: true,
      is_pinned: false,
      display_order: 0,
      published_at: '',
    });
    setFormOpen(true);
  };

  const openEdit = (a: Announcement) => {
    setEditing(a);
    setForm({
      title: a.title,
      title_en: a.title_en || '',
      summary: a.summary || '',
      summary_en: a.summary_en || '',
      content: a.content,
      content_en: a.content_en || '',
      image_url: a.image_url,
      is_published: a.is_published,
      is_pinned: a.is_pinned,
      display_order: a.display_order,
      published_at: a.published_at ? a.published_at.slice(0, 16) : '',
    });
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editing ? `/api/announcements/${editing.id}` : '/api/announcements';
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

  const togglePublish = async (a: Announcement) => {
    try {
      const res = await fetch(`/api/announcements/${a.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          is_published: !a.is_published,
          published_at: !a.is_published && !a.published_at ? new Date().toISOString() : undefined,
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || dict.common.errorGeneric);
      }
      toast.success(dict.common.savedSuccess);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : dict.common.errorGeneric);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/announcements/${deleteTarget.id}`, {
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
        title={dict.announcements.title}
        subtitle={dict.announcements.subtitle}
        actions={
          canManage ? (
            <button type="button" onClick={openCreate} className="btn-primary">
              <Plus className="h-4 w-4" />
              {dict.announcements.create}
            </button>
          ) : undefined
        }
      />

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-64 rounded-xl" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState icon={Megaphone} title={dict.announcements.noItems} />
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {items.map((a) => {
            const title = localizedText(locale, a.title, a.title_en);
            const summary = localizedText(
              locale,
              a.summary || a.content,
              a.summary_en || a.content_en
            );
            return (
              <article key={a.id} className="card card-hover flex flex-col overflow-hidden">
                {a.image_url ? (
                  <img
                    src={a.image_url}
                    alt={title}
                    className="h-44 w-full border-b border-slate-100 object-cover"
                  />
                ) : (
                  <div className="flex h-36 items-center justify-center border-b border-slate-100 bg-brand-50 text-brand-300">
                    <Megaphone className="h-10 w-10" />
                  </div>
                )}
                <div className="flex flex-1 flex-col p-5">
                  <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
                    {a.is_pinned && (
                      <StatusBadge tone="blue">
                        <Pin className="h-3 w-3" />
                        {dict.public.pinned}
                      </StatusBadge>
                    )}
                    {canManage && (
                      <StatusBadge tone={a.is_published ? 'green' : 'slate'}>
                        {a.is_published
                          ? dict.announcements.published
                          : dict.announcements.draft}
                      </StatusBadge>
                    )}
                    <span className="ms-auto inline-flex items-center gap-1 text-[11px] text-slate-500">
                      <Calendar className="h-3 w-3" />
                      {formatDate(a.published_at || a.created_at, locale)}
                    </span>
                  </div>
                  <h2 className="line-clamp-2 text-base font-bold text-slate-900">
                    {title}
                  </h2>
                  <p className="mt-2 line-clamp-3 flex-1 text-sm leading-relaxed text-slate-600">
                    {summary}
                  </p>
                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      onClick={() => setViewing(a)}
                      className="text-xs font-semibold text-brand-600 hover:text-brand-700"
                    >
                      {dict.public.readMore}
                    </button>
                    {canManage && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => togglePublish(a)}
                          className="btn-ghost btn-sm"
                          title={
                            a.is_published
                              ? dict.announcements.draft
                              : dict.announcements.published
                          }
                        >
                          {a.is_published ? (
                            <EyeOff className="h-3.5 w-3.5" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(a)}
                          className="btn-ghost btn-sm"
                          title={dict.common.edit}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(a)}
                          className="btn-ghost btn-sm text-red-600 hover:bg-red-50"
                          title={dict.common.delete}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* View Modal */}
      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing ? localizedText(locale, viewing.title, viewing.title_en) : ''}
        description={
          viewing ? formatDate(viewing.published_at || viewing.created_at, locale) : ''
        }
        size="lg"
      >
        {viewing && (
          <div className="space-y-4">
            {viewing.image_url && (
              <img
                src={viewing.image_url}
                alt={viewing.title}
                className="max-h-72 w-full rounded-xl object-cover"
              />
            )}
            <div className="whitespace-pre-line text-sm leading-loose text-slate-700">
              {localizedText(locale, viewing.content, viewing.content_en)}
            </div>
          </div>
        )}
      </Modal>

      {/* Create/Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? dict.announcements.edit : dict.announcements.create}
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <ImageUploadField
            label={dict.announcements.image}
            hint="PNG, JPG, WEBP — max 4 MB"
            bucket="announcements"
            previewUrl={form.image_url}
            onUploaded={(res) => setForm({ ...form, image_url: res.url })}
            onClear={() => setForm({ ...form, image_url: null })}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="input-label">{dict.announcements.postTitle} *</label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="input-label">{dict.announcements.postTitleEn}</label>
              <input
                type="text"
                dir="ltr"
                value={form.title_en}
                onChange={(e) => setForm({ ...form, title_en: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="input-label">{dict.announcements.summary}</label>
              <input
                type="text"
                value={form.summary}
                onChange={(e) => setForm({ ...form, summary: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="input-label">{dict.announcements.summaryEn}</label>
              <input
                type="text"
                dir="ltr"
                value={form.summary_en}
                onChange={(e) => setForm({ ...form, summary_en: e.target.value })}
                className="input-field"
              />
            </div>
          </div>
          <div>
            <label className="input-label">{dict.announcements.content} *</label>
            <textarea
              required
              rows={4}
              value={form.content}
              onChange={(e) => setForm({ ...form, content: e.target.value })}
              className="input-field"
            />
          </div>
          <div>
            <label className="input-label">{dict.announcements.contentEn}</label>
            <textarea
              rows={3}
              dir="ltr"
              value={form.content_en}
              onChange={(e) => setForm({ ...form, content_en: e.target.value })}
              className="input-field"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="input-label">{dict.announcements.publishedAt}</label>
              <input
                type="datetime-local"
                value={form.published_at}
                onChange={(e) => setForm({ ...form, published_at: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="input-label">{dict.announcements.displayOrder}</label>
              <input
                type="number"
                min={0}
                value={form.display_order}
                onChange={(e) =>
                  setForm({ ...form, display_order: Number(e.target.value) || 0 })
                }
                className="input-field"
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-6 pt-1 text-sm">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={form.is_published}
                onChange={(e) =>
                  setForm({ ...form, is_published: e.target.checked })
                }
                className="h-4 w-4 rounded border-slate-300 text-brand-600"
              />
              <span>{dict.announcements.isPublished}</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={form.is_pinned}
                onChange={(e) => setForm({ ...form, is_pinned: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-brand-600"
              />
              <span>{dict.announcements.isPinned}</span>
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
        message={dict.announcements.confirmDelete}
      />
    </div>
  );
}
