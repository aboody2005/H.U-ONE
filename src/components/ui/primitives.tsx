'use client';

import React, { useEffect } from 'react';
import { X, Globe, Upload, Trash2, Moon, Sun } from 'lucide-react';
import { cn, getInitials } from '@/lib/utils';
import { useLocale } from '@/components/providers/LocaleProvider';
import { useTheme } from '@/components/providers/ThemeProvider';

export function ThemeToggle({
  className,
  variant = 'outline',
}: {
  className?: string;
  variant?: 'outline' | 'ghost' | 'dark';
}) {
  const { locale } = useLocale();
  const { toggleTheme } = useTheme();
  const label = locale === 'ar' ? 'تبديل المظهر الداكن / الفاتح' : 'Toggle dark mode';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className={cn(
        'inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors',
        variant === 'outline' &&
          'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-800',
        variant === 'ghost' &&
          'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white',
        variant === 'dark' &&
          'border border-white/20 bg-white/10 text-white hover:bg-white/20',
        className
      )}
      aria-label={label}
      title={label}
    >
      <Moon className="h-4 w-4 dark:hidden" />
      <Sun className="hidden h-4 w-4 text-amber-300 dark:block" />
    </button>
  );
}

export function LanguageSwitcher({
  className,
  variant = 'outline',
}: {
  className?: string;
  variant?: 'outline' | 'ghost' | 'dark';
}) {
  const { dict, toggleLocale } = useLocale();
  return (
    <button
      type="button"
      onClick={toggleLocale}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors',
        variant === 'outline' &&
          'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-800',
        variant === 'ghost' && 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
        variant === 'dark' &&
          'border border-white/20 bg-white/10 text-white hover:bg-white/20',
        className
      )}
      aria-label="Switch language"
    >
      <Globe className="h-3.5 w-3.5" />
      <span>{dict.common.languageSwitch}</span>
    </button>
  );
}

export function StatusBadge({
  tone,
  children,
  className,
}: {
  tone: 'blue' | 'green' | 'amber' | 'red' | 'slate' | 'navy';
  children: React.ReactNode;
  className?: string;
}) {
  const styles: Record<typeof tone, string> = {
    blue: 'bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-600/20',
    navy: 'bg-brand-900 text-white',
    green: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20',
    amber: 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-600/20',
    red: 'bg-red-50 text-red-700 ring-1 ring-inset ring-red-600/20',
    slate: 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-500/20',
  };
  return <span className={cn('badge', styles[tone], className)}>{children}</span>;
}

export function Avatar({
  src,
  name,
  size = 'md',
  className,
}: {
  src?: string | null;
  name?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}) {
  const dims = {
    xs: 'h-7 w-7 text-[11px]',
    sm: 'h-8 w-8 text-xs',
    md: 'h-10 w-10 text-sm',
    lg: 'h-14 w-14 text-base',
    xl: 'h-20 w-20 text-xl',
  }[size];

  if (src) {
    return (
      <img
        src={src}
        alt={name || 'Avatar'}
        className={cn(
          'shrink-0 rounded-full border border-slate-200 object-cover bg-slate-100',
          dims,
          className
        )}
      />
    );
  }

  return (
    <div
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full border border-brand-200 bg-brand-50 font-semibold text-brand-800',
        dims,
        className
      )}
    >
      {getInitials(name)}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  accent = 'blue',
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
  accent?: 'blue' | 'navy' | 'green' | 'amber' | 'slate';
}) {
  const iconBg = {
    blue: 'bg-brand-50 text-brand-600',
    navy: 'bg-brand-900 text-white',
    green: 'bg-emerald-50 text-emerald-700',
    amber: 'bg-amber-50 text-amber-700',
    slate: 'bg-slate-100 text-slate-700',
  }[accent];

  return (
    <div className="card p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500">{label}</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
            {value}
          </p>
          {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
        </div>
        <div className={cn('rounded-lg p-2.5 shrink-0', iconBg)}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/50 px-6 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-slate-400 shadow-sm ring-1 ring-slate-200">
        <Icon className="h-6 w-6" />
      </div>
      <h3 className="mt-4 text-sm font-semibold text-slate-900">{title}</h3>
      {description && (
        <p className="mt-1 max-w-sm text-xs text-slate-500">{description}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  description,
  size = 'md',
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  const widthClass = {
    sm: 'max-w-md',
    md: 'max-w-xl',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
  }[size];

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={cn(
          'flex max-h-[90vh] w-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-popover',
          widthClass
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <h2 id="modal-title" className="text-base font-bold text-slate-900">
              {title}
            </h2>
            {description && (
              <p className="mt-0.5 text-xs text-slate-500">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel,
  danger = false,
  loading = false,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  loading?: boolean;
}) {
  const { dict } = useLocale();
  return (
    <Modal open={open} onClose={onClose} title={title} size="sm">
      <p className="text-sm leading-relaxed text-slate-600">{message}</p>
      <div className="mt-6 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          disabled={loading}
          className="btn-secondary"
        >
          {dict.common.cancel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={loading}
          className={danger ? 'btn-danger' : 'btn-primary'}
        >
          {loading ? dict.common.loading : confirmLabel || dict.common.confirm}
        </button>
      </div>
    </Modal>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
          {title}
        </h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>
      )}
    </div>
  );
}

export function ImageUploadField({
  label,
  hint,
  bucket,
  previewUrl,
  onUploaded,
  onClear,
  accept = 'image/png,image/jpeg,image/webp',
  targetUserId,
  circular = false,
}: {
  label: string;
  hint?: string;
  bucket: 'team-assets' | 'announcements' | 'avatars';
  previewUrl?: string | null;
  onUploaded: (result: { url: string; path: string; signedUrl?: string }) => void;
  onClear?: () => void;
  accept?: string;
  targetUserId?: string;
  circular?: boolean;
}) {
  const { dict, locale } = useLocale();
  const [uploading, setUploading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const handleChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);

    const maxMb = bucket === 'team-assets' ? 2 : bucket === 'avatars' ? 3 : 4;
    if (file.size > maxMb * 1024 * 1024) {
      setError(
        locale === 'ar'
          ? `حجم الملف يتجاوز الحد المسموح (${maxMb} MB).`
          : `File exceeds the maximum allowed size (${maxMb} MB).`
      );
      if (inputRef.current) inputRef.current.value = '';
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('bucket', bucket);
      if (targetUserId) formData.append('targetUserId', targetUserId);

      const res = await fetch('/api/upload', { method: 'POST', body: formData });
      const rawText = await res.text();
      let data: { error?: string; url?: string; path?: string; signedUrl?: string } = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        // Non-JSON response (e.g. Vercel 413 payload too large or 500 page)
      }

      if (!res.ok || !data.url || !data.path) {
        if (res.status === 413) {
          throw new Error(
            locale === 'ar'
              ? `حجم الصورة كبير جداً. الحد الأقصى هو ${maxMb} MB.`
              : `Image is too large. Maximum size is ${maxMb} MB.`
          );
        }
        throw new Error(
          data.error || `${dict.common.errorGeneric} (HTTP ${res.status})`
        );
      }
      onUploaded({ url: data.url, path: data.path, signedUrl: data.signedUrl });
    } catch (err) {
      setError(err instanceof Error ? err.message : dict.common.errorGeneric);
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div>
      <label className="input-label">{label}</label>
      <div className="flex flex-wrap items-center gap-4">
        {previewUrl && (
          <img
            src={previewUrl}
            alt={label}
            className={cn(
              'border border-slate-200 bg-slate-50 object-cover',
              circular
                ? 'qr-surface h-16 w-16 rounded-full bg-white object-cover'
                : 'h-20 w-28 rounded-lg object-contain p-1'
            )}
          />
        )}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2">
            <input
              ref={inputRef}
              type="file"
              accept={accept}
              onChange={handleChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={uploading}
              className="btn-secondary btn-sm"
            >
              <Upload className="h-3.5 w-3.5" />
              {uploading ? dict.common.uploading : dict.common.upload}
            </button>
            {previewUrl && onClear && (
              <button
                type="button"
                onClick={onClear}
                className="btn-ghost btn-sm text-red-600 hover:bg-red-50 hover:text-red-700"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {dict.common.remove}
              </button>
            )}
          </div>
          {hint && <p className="text-xs text-slate-500">{hint}</p>}
          {error && <p className="text-xs text-red-600">{error}</p>}
        </div>
      </div>
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-lg bg-slate-200/75', className)} />;
}
