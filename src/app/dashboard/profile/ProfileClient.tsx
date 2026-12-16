'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Lock, Save } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useLocale } from '@/components/providers/LocaleProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { memberStatusLabels, roleLabels } from '@/lib/i18n/dictionaries';
import { formatDate } from '@/lib/utils';
import {
  ImageUploadField,
  PageHeader,
  StatusBadge,
} from '@/components/ui/primitives';
import type { Profile } from '@/types/database';

export function ProfileClient({
  profile,
  initialAvatarSignedUrl,
}: {
  profile: Profile;
  initialAvatarSignedUrl: string | null;
}) {
  const { dict, locale } = useLocale();
  const toast = useToast();
  const router = useRouter();

  const [fullName, setFullName] = useState(profile.full_name);
  const [phone, setPhone] = useState(profile.phone || '');
  const [department, setDepartment] = useState(profile.department || '');
  const [avatarPath, setAvatarPath] = useState<string | null>(profile.avatar_url);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(
    initialAvatarSignedUrl
  );
  const [saving, setSaving] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: fullName,
          phone,
          department,
          avatar_url: avatarPath,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || dict.common.errorGeneric);
      toast.success(dict.common.savedSuccess);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : dict.common.errorGeneric);
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast.error(dict.auth.passwordTooShort);
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error(dict.auth.passwordsMismatch);
      return;
    }
    setSavingPwd(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      await fetch('/api/auth/complete-password-change', { method: 'POST' });
      toast.success(dict.auth.passwordUpdated);
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : dict.common.errorGeneric);
    } finally {
      setSavingPwd(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={dict.members.myProfileTitle}
        subtitle={dict.members.myProfileSubtitle}
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <form onSubmit={handleSaveProfile} className="card space-y-5 p-6 lg:col-span-2">
          <ImageUploadField
            label={locale === 'ar' ? 'الصورة الشخصية' : 'Profile Picture'}
            hint="PNG, JPG, WEBP — max 3 MB"
            bucket="avatars"
            circular
            previewUrl={avatarPreview}
            onUploaded={(res) => {
              setAvatarPath(res.path);
              setAvatarPreview(res.signedUrl || null);
            }}
            onClear={() => {
              setAvatarPath(null);
              setAvatarPreview(null);
            }}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="input-label">{dict.members.fullName}</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="input-field"
              />
            </div>
            <div>
              <label className="input-label">{dict.members.email}</label>
              <input
                type="email"
                dir="ltr"
                disabled
                value={profile.email}
                className="input-field"
              />
            </div>
            <div>
              <label className="input-label">{dict.members.phone}</label>
              <input
                type="tel"
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="input-field"
              />
            </div>
            <div>
              <label className="input-label">{dict.members.department}</label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="input-field"
              />
            </div>
            <div>
              <label className="input-label">{dict.members.membershipId}</label>
              <input
                type="text"
                dir="ltr"
                disabled
                value={profile.membership_id}
                className="input-field font-mono"
              />
            </div>
            <div>
              <label className="input-label">{dict.members.joinedAt}</label>
              <input
                type="text"
                disabled
                value={formatDate(profile.joined_at, locale)}
                className="input-field"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
            <div className="flex items-center gap-2">
              <StatusBadge tone="navy">{roleLabels[locale][profile.role]}</StatusBadge>
              <StatusBadge tone="green">
                {memberStatusLabels[locale][profile.membership_status]}
              </StatusBadge>
            </div>
            <button type="submit" disabled={saving} className="btn-primary">
              <Save className="h-4 w-4" />
              {saving ? dict.common.saving : dict.common.save}
            </button>
          </div>
        </form>

        <form onSubmit={handleChangePassword} className="card h-fit space-y-4 p-6">
          <div className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Lock className="h-4 w-4 text-brand-600" />
            <h2>{dict.members.changePasswordSection}</h2>
          </div>
          <div>
            <label className="input-label">{dict.auth.newPassword}</label>
            <input
              type="password"
              required
              minLength={8}
              dir="ltr"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="input-field"
            />
          </div>
          <div>
            <label className="input-label">{dict.auth.confirmPassword}</label>
            <input
              type="password"
              required
              minLength={8}
              dir="ltr"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="input-field"
            />
          </div>
          <button type="submit" disabled={savingPwd} className="btn-navy w-full">
            {savingPwd ? dict.common.saving : dict.auth.updatePassword}
          </button>
        </form>
      </div>
    </div>
  );
}
