'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Save, ShieldCheck } from 'lucide-react';
import { useLocale } from '@/components/providers/LocaleProvider';
import { useToast } from '@/components/providers/ToastProvider';
import {
  EmptyState,
  PageHeader,
  Skeleton,
  StatusBadge,
} from '@/components/ui/primitives';
import type {
  PermissionFlag,
  RolePermissionsRow,
  SupervisorPermissionsRow,
} from '@/types/database';

const FLAG_KEYS: PermissionFlag[] = [
  'can_view_members',
  'can_manage_attendance',
  'can_edit_attendance_records',
  'can_view_reports',
  'can_export_reports',
  'can_manage_announcements',
  'can_manage_activities',
];

const EMPTY_FLAGS: Record<PermissionFlag, boolean> = {
  can_view_members: true,
  can_manage_attendance: true,
  can_edit_attendance_records: false,
  can_view_reports: true,
  can_export_reports: true,
  can_manage_announcements: false,
  can_manage_activities: false,
};

interface SupervisorInfo {
  id: string;
  full_name: string;
  email: string;
  membership_id: string;
  department: string | null;
  membership_status: string;
}

export function PermissionsClient({
  initialData,
}: {
  initialData?: {
    defaults: RolePermissionsRow | null;
    supervisors: SupervisorInfo[];
    overrides: SupervisorPermissionsRow[];
  };
}) {
  const { dict } = useLocale();
  const toast = useToast();

  const [loading, setLoading] = useState(initialData === undefined);
  const [defaults, setDefaults] = useState<Record<PermissionFlag, boolean>>(
    initialData?.defaults
      ? {
          can_view_members: initialData.defaults.can_view_members,
          can_manage_attendance: initialData.defaults.can_manage_attendance,
          can_edit_attendance_records: initialData.defaults.can_edit_attendance_records,
          can_view_reports: initialData.defaults.can_view_reports,
          can_export_reports: initialData.defaults.can_export_reports,
          can_manage_announcements: initialData.defaults.can_manage_announcements,
          can_manage_activities: initialData.defaults.can_manage_activities,
        }
      : EMPTY_FLAGS
  );
  const [supervisors, setSupervisors] = useState<SupervisorInfo[]>(
    initialData?.supervisors ?? []
  );
  const [overrides, setOverrides] = useState<SupervisorPermissionsRow[]>(
    initialData?.overrides ?? []
  );
  const [selectedId, setSelectedId] = useState<string>('');
  const [useDefault, setUseDefault] = useState(true);
  const [overrideFlags, setOverrideFlags] =
    useState<Record<PermissionFlag, boolean>>(EMPTY_FLAGS);
  const [deptsText, setDeptsText] = useState('');
  const [savingDefaults, setSavingDefaults] = useState(false);
  const [savingOverride, setSavingOverride] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/permissions');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      if (data.defaults) {
        const d = data.defaults as RolePermissionsRow;
        setDefaults({
          can_view_members: d.can_view_members,
          can_manage_attendance: d.can_manage_attendance,
          can_edit_attendance_records: d.can_edit_attendance_records,
          can_view_reports: d.can_view_reports,
          can_export_reports: d.can_export_reports,
          can_manage_announcements: d.can_manage_announcements,
          can_manage_activities: d.can_manage_activities,
        });
      }
      setSupervisors(data.supervisors || []);
      setOverrides(data.overrides || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : dict.common.errorGeneric);
    } finally {
      setLoading(false);
    }
  }, [toast, dict.common.errorGeneric]);

  useEffect(() => {
    if (initialData === undefined) {
      load();
    }
  }, [initialData, load]);

  const selectSupervisor = (id: string) => {
    setSelectedId(id);
    const existing = overrides.find((o) => o.supervisor_id === id);
    if (existing) {
      setUseDefault(false);
      setOverrideFlags({
        can_view_members: existing.can_view_members,
        can_manage_attendance: existing.can_manage_attendance,
        can_edit_attendance_records: existing.can_edit_attendance_records,
        can_view_reports: existing.can_view_reports,
        can_export_reports: existing.can_export_reports,
        can_manage_announcements: existing.can_manage_announcements,
        can_manage_activities: existing.can_manage_activities,
      });
      setDeptsText((existing.allowed_departments || []).join(', '));
    } else {
      setUseDefault(true);
      setOverrideFlags({ ...defaults });
      setDeptsText('');
    }
  };

  const saveDefaults = async () => {
    setSavingDefaults(true);
    try {
      const res = await fetch('/api/permissions', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scope: 'default', data: defaults }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success(dict.common.savedSuccess);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : dict.common.errorGeneric);
    } finally {
      setSavingDefaults(false);
    }
  };

  const saveOverride = async () => {
    if (!selectedId) return;
    setSavingOverride(true);
    try {
      const allowed_departments = deptsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch('/api/permissions', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scope: 'supervisor',
          data: {
            supervisor_id: selectedId,
            use_default: useDefault,
            ...overrideFlags,
            allowed_departments,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success(dict.common.savedSuccess);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : dict.common.errorGeneric);
    } finally {
      setSavingOverride(false);
    }
  };

  if (loading) return <Skeleton className="h-96 w-full rounded-xl" />;

  return (
    <div className="space-y-6">
      <PageHeader
        title={dict.permissions.title}
        subtitle={dict.permissions.subtitle}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Default Supervisor Role Permissions */}
        <div className="card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              {dict.permissions.defaultsTitle}
            </h2>
            <StatusBadge tone="blue">Supervisor</StatusBadge>
          </div>
          <div className="divide-y divide-slate-100">
            {FLAG_KEYS.map((key) => (
              <label
                key={key}
                className="flex cursor-pointer items-center justify-between gap-4 py-3 text-sm"
              >
                <span className="text-slate-700">{dict.permissions.flags[key]}</span>
                <input
                  type="checkbox"
                  checked={defaults[key]}
                  onChange={(e) =>
                    setDefaults({ ...defaults, [key]: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-600"
                />
              </label>
            ))}
          </div>
          <button
            type="button"
            onClick={saveDefaults}
            disabled={savingDefaults}
            className="btn-primary w-full"
          >
            <Save className="h-4 w-4" />
            {savingDefaults ? dict.common.saving : dict.common.save}
          </button>
        </div>

        {/* Per-Supervisor Overrides */}
        <div className="card p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">
            {dict.permissions.overridesTitle}
          </h2>
          {supervisors.length === 0 ? (
            <EmptyState
              icon={ShieldCheck}
              title={dict.permissions.noSupervisors}
            />
          ) : (
            <>
              <select
                value={selectedId}
                onChange={(e) => selectSupervisor(e.target.value)}
                className="input-field"
              >
                <option value="">— {dict.reports.selectMember} —</option>
                {supervisors.map((s) => {
                  const hasCustom = overrides.some(
                    (o) => o.supervisor_id === s.id
                  );
                  return (
                    <option key={s.id} value={s.id}>
                      {s.full_name} ({s.membership_id}){' '}
                      {hasCustom ? `— ${dict.permissions.customPermissions}` : ''}
                    </option>
                  );
                })}
              </select>

              {selectedId && (
                <div className="space-y-4 pt-2">
                  <label className="flex cursor-pointer items-center gap-2 rounded-lg bg-slate-50 p-3 text-sm font-medium text-slate-800">
                    <input
                      type="checkbox"
                      checked={useDefault}
                      onChange={(e) => setUseDefault(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-brand-600"
                    />
                    <span>{dict.permissions.useDefaults}</span>
                  </label>

                  {!useDefault && (
                    <>
                      <div className="divide-y divide-slate-100">
                        {FLAG_KEYS.map((key) => (
                          <label
                            key={key}
                            className="flex cursor-pointer items-center justify-between gap-4 py-2.5 text-sm"
                          >
                            <span className="text-slate-700">
                              {dict.permissions.flags[key]}
                            </span>
                            <input
                              type="checkbox"
                              checked={overrideFlags[key]}
                              onChange={(e) =>
                                setOverrideFlags({
                                  ...overrideFlags,
                                  [key]: e.target.checked,
                                })
                              }
                              className="h-4 w-4 rounded border-slate-300 text-brand-600"
                            />
                          </label>
                        ))}
                      </div>
                      <div>
                        <label className="input-label text-xs">
                          {dict.permissions.allowedDepartments}
                        </label>
                        <input
                          type="text"
                          value={deptsText}
                          onChange={(e) => setDeptsText(e.target.value)}
                          placeholder="Media, Operations, Technical"
                          className="input-field"
                        />
                      </div>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={saveOverride}
                    disabled={savingOverride}
                    className="btn-navy w-full"
                  >
                    <Save className="h-4 w-4" />
                    {savingOverride ? dict.common.saving : dict.common.save}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
