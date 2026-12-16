'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  UserPlus,
  Search,
  Users,
  UserCheck,
  UserX,
  Download,
  FileSpreadsheet,
  Copy,
  Check,
  Edit3,
  Eye,
  Power,
  PowerOff,
} from 'lucide-react';
import { useLocale } from '@/components/providers/LocaleProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { memberStatusLabels, roleLabels } from '@/lib/i18n/dictionaries';
import { formatDate } from '@/lib/utils';
import { downloadTablePdf } from '@/lib/export/pdf';
import {
  Avatar,
  ConfirmDialog,
  EmptyState,
  Modal,
  PageHeader,
  Skeleton,
  StatCard,
  StatusBadge,
} from '@/components/ui/primitives';
import type {
  ProfileWithSignedAvatar,
  TeamSettings,
  UserRole,
} from '@/types/database';

export function MembersClient({
  isAdmin,
  canExport,
  currentUserId,
  settings,
  initialMembers,
}: {
  isAdmin: boolean;
  canExport: boolean;
  currentUserId: string;
  settings: TeamSettings;
  initialMembers?: ProfileWithSignedAvatar[];
}) {
  const { dict, locale } = useLocale();
  const toast = useToast();

  const [members, setMembers] = useState<ProfileWithSignedAvatar[]>(
    initialMembers ?? []
  );
  const [loading, setLoading] = useState(initialMembers === undefined);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const filterKey = `${search}|${roleFilter}|${statusFilter}`;
  const lastFetchedFilterRef = useRef<string | null>(
    initialMembers !== undefined ? '' + '|' + '' + '|' + '' : null
  );
  const [exportingPdf, setExportingPdf] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ProfileWithSignedAvatar | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    membership_id: '',
    role: 'member' as UserRole,
    membership_status: 'active' as 'active' | 'inactive',
    department: '',
    joined_at: new Date().toISOString().slice(0, 10),
    notes: '',
    onboarding_mode: 'temporary_password' as 'temporary_password' | 'invite',
    initial_password: '',
    reset_password: '',
    must_change_password: false,
  });

  const [createdCreds, setCreatedCreds] = useState<{
    email: string;
    membership_id: string;
    password: string | null;
    invited: boolean;
  } | null>(null);
  const [copiedPwd, setCopiedPwd] = useState(false);

  const [toggleTarget, setToggleTarget] =
    useState<ProfileWithSignedAvatar | null>(null);
  const [toggling, setToggling] = useState(false);

  const fetchMembers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('q', search.trim());
      if (roleFilter) params.set('role', roleFilter);
      if (statusFilter) params.set('status', statusFilter);
      const res = await fetch(`/api/members?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setMembers(data.members || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : dict.common.errorGeneric);
    } finally {
      setLoading(false);
    }
  }, [search, roleFilter, statusFilter, toast, dict.common.errorGeneric]);

  useEffect(() => {
    if (lastFetchedFilterRef.current === filterKey) return;
    lastFetchedFilterRef.current = filterKey;
    const timer = setTimeout(() => {
      fetchMembers();
    }, 180);
    return () => clearTimeout(timer);
  }, [filterKey, fetchMembers]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      full_name: '',
      email: '',
      phone: '',
      membership_id: '',
      role: 'member',
      membership_status: 'active',
      department: '',
      joined_at: new Date().toISOString().slice(0, 10),
      notes: '',
      onboarding_mode: 'temporary_password',
      initial_password: '',
      reset_password: '',
      must_change_password: false,
    });
    setFormOpen(true);
  };

  const openEdit = (m: ProfileWithSignedAvatar) => {
    setEditing(m);
    setForm({
      full_name: m.full_name,
      email: m.email,
      phone: m.phone || '',
      membership_id: m.membership_id,
      role: m.role,
      membership_status: m.membership_status,
      department: m.department || '',
      joined_at: m.joined_at,
      notes: m.notes || '',
      onboarding_mode: 'temporary_password',
      initial_password: '',
      reset_password: '',
      must_change_password: m.must_change_password,
    });
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        const res = await fetch(`/api/members/${editing.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            full_name: form.full_name,
            email: form.email,
            phone: form.phone,
            membership_id: form.membership_id,
            role: form.role,
            membership_status: form.membership_status,
            department: form.department,
            joined_at: form.joined_at,
            notes: form.notes,
            reset_password: form.reset_password || undefined,
            must_change_password: form.must_change_password,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || dict.common.errorGeneric);
        toast.success(dict.members.profileUpdated);
        setFormOpen(false);
        fetchMembers();
      } else {
        const res = await fetch('/api/members', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            full_name: form.full_name,
            email: form.email,
            phone: form.phone,
            membership_id: form.membership_id,
            role: form.role,
            membership_status: form.membership_status,
            department: form.department,
            joined_at: form.joined_at,
            notes: form.notes,
            onboarding_mode: form.onboarding_mode,
            initial_password: form.initial_password || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || dict.common.errorGeneric);
        setFormOpen(false);
        setCreatedCreds({
          email: data.member.email,
          membership_id: data.member.membership_id,
          password: data.temporary_password,
          invited: Boolean(data.invited),
        });
        fetchMembers();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : dict.common.errorGeneric);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!toggleTarget) return;
    setToggling(true);
    try {
      const nextStatus =
        toggleTarget.membership_status === 'active' ? 'inactive' : 'active';
      const res = await fetch(`/api/members/${toggleTarget.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ membership_status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || dict.common.errorGeneric);
      toast.success(dict.common.savedSuccess);
      setToggleTarget(null);
      fetchMembers();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : dict.common.errorGeneric);
    } finally {
      setToggling(false);
    }
  };

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      const activeCount = members.filter((m) => m.membership_status === 'active').length;
      await downloadTablePdf({
        filename: `hu-one-members-${new Date().toISOString().slice(0, 10)}.pdf`,
        title: dict.reports.memberListReport,
        locale,
        settings,
        stats: [
          { label: dict.members.totalMembers, value: members.length },
          { label: dict.members.activeMembers, value: activeCount },
          { label: dict.members.inactiveMembers, value: members.length - activeCount },
        ],
        columns: [
          { header: '#', key: '__idx', width: '5%', align: 'center' },
          { header: dict.members.membershipId, key: 'membership_id', width: '14%', align: 'center' },
          { header: dict.members.fullName, key: 'full_name', width: '24%' },
          { header: dict.members.email, key: 'email', width: '23%' },
          { header: dict.members.role, key: 'role', width: '11%', align: 'center' },
          { header: dict.members.status, key: 'status', width: '10%', align: 'center' },
          { header: dict.members.department, key: 'department', width: '13%' },
        ],
        rows: members.map((m) => ({
          membership_id: m.membership_id,
          full_name: m.full_name,
          email: m.email,
          role: roleLabels[locale][m.role],
          status: memberStatusLabels[locale][m.membership_status],
          department: m.department || '—',
        })),
      });
    } finally {
      setExportingPdf(false);
    }
  };

  const activeCount = members.filter((m) => m.membership_status === 'active').length;
  const inactiveCount = members.length - activeCount;

  return (
    <div>
      <PageHeader
        title={isAdmin ? dict.members.title : dict.nav.authorizedMembers}
        subtitle={dict.members.subtitle}
        actions={
          <>
            {canExport && (
              <>
                <a
                  href={`/api/exports/excel?type=members&locale=${locale}`}
                  className="btn-secondary btn-sm"
                >
                  <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
                  {dict.common.exportExcel}
                </a>
                <button
                  type="button"
                  onClick={handleExportPdf}
                  disabled={exportingPdf}
                  className="btn-secondary btn-sm"
                >
                  <Download className="h-4 w-4 text-brand-700" />
                  {exportingPdf ? dict.common.exporting : dict.common.exportPdf}
                </button>
              </>
            )}
            {isAdmin && (
              <button type="button" onClick={openCreate} className="btn-primary">
                <UserPlus className="h-4 w-4" />
                {dict.members.addMember}
              </button>
            )}
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard
          label={dict.members.totalMembers}
          value={members.length}
          icon={Users}
          accent="navy"
        />
        <StatCard
          label={dict.members.activeMembers}
          value={activeCount}
          icon={UserCheck}
          accent="green"
        />
        <StatCard
          label={dict.members.inactiveMembers}
          value={inactiveCount}
          icon={UserX}
          accent="slate"
        />
      </div>

      {/* Filters */}
      <div className="card mb-5 p-4">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="relative md:col-span-6">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={dict.members.searchPlaceholder}
              className="input-field ps-9"
            />
          </div>
          <div className="md:col-span-3">
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="input-field"
              aria-label={dict.members.role}
            >
              <option value="">{dict.members.allRoles}</option>
              <option value="admin">{roleLabels[locale].admin}</option>
              <option value="supervisor">{roleLabels[locale].supervisor}</option>
              <option value="member">{roleLabels[locale].member}</option>
            </select>
          </div>
          <div className="md:col-span-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="input-field"
              aria-label={dict.members.status}
            >
              <option value="">{dict.members.allStatuses}</option>
              <option value="active">{memberStatusLabels[locale].active}</option>
              <option value="inactive">{memberStatusLabels[locale].inactive}</option>
            </select>
          </div>
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <Skeleton className="h-64 w-full rounded-xl" />
      ) : members.length === 0 ? (
        <EmptyState icon={Users} title={dict.members.noMembers} />
      ) : (
        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>{dict.members.fullName}</th>
                <th>{dict.members.membershipId}</th>
                <th>{dict.members.role}</th>
                <th>{dict.members.department}</th>
                <th>{dict.members.status}</th>
                <th>{dict.members.joinedAt}</th>
                <th className="text-end">{dict.common.actions}</th>
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.id}>
                  <td>
                    <div className="flex items-center gap-3">
                      <Avatar
                        src={m.avatar_signed_url}
                        name={m.full_name}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <Link
                          href={`/dashboard/members/${m.id}`}
                          className="block truncate font-semibold text-slate-900 hover:text-brand-700"
                        >
                          {m.full_name}
                        </Link>
                        <p className="truncate text-xs text-slate-500">
                          <span dir="ltr" className="inline-block">
                            {m.email}
                          </span>
                        </p>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span
                      dir="ltr"
                      className="inline-block rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-800"
                    >
                      {m.membership_id}
                    </span>
                  </td>
                  <td>
                    <StatusBadge
                      tone={
                        m.role === 'admin'
                          ? 'navy'
                          : m.role === 'supervisor'
                            ? 'blue'
                            : 'slate'
                      }
                    >
                      {roleLabels[locale][m.role]}
                    </StatusBadge>
                  </td>
                  <td className="text-slate-600">{m.department || '—'}</td>
                  <td>
                    <StatusBadge
                      tone={m.membership_status === 'active' ? 'green' : 'red'}
                    >
                      {memberStatusLabels[locale][m.membership_status]}
                    </StatusBadge>
                  </td>
                  <td className="whitespace-nowrap text-xs text-slate-500 tabular-nums">
                    {formatDate(m.joined_at, locale)}
                  </td>
                  <td>
                    <div className="flex items-center justify-end gap-1">
                      <Link
                        href={`/dashboard/members/${m.id}`}
                        className="btn-ghost btn-sm"
                        title={dict.common.view}
                      >
                        <Eye className="h-4 w-4" />
                      </Link>
                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEdit(m)}
                            className="btn-ghost btn-sm"
                            title={dict.common.edit}
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          {m.id !== currentUserId && (
                            <button
                              type="button"
                              onClick={() => setToggleTarget(m)}
                              className="btn-ghost btn-sm"
                              title={
                                m.membership_status === 'active'
                                  ? dict.members.deactivate
                                  : dict.members.reactivate
                              }
                            >
                              {m.membership_status === 'active' ? (
                                <PowerOff className="h-4 w-4 text-red-600" />
                              ) : (
                                <Power className="h-4 w-4 text-emerald-600" />
                              )}
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? dict.members.editMember : dict.members.addMember}
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="input-label">{dict.members.fullName} *</label>
              <input
                type="text"
                required
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="input-label">{dict.members.email} *</label>
              <input
                type="email"
                required
                dir="ltr"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="input-label">{dict.members.phone}</label>
              <input
                type="tel"
                dir="ltr"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="input-label">{dict.members.membershipId}</label>
              <input
                type="text"
                dir="ltr"
                value={form.membership_id}
                onChange={(e) =>
                  setForm({ ...form, membership_id: e.target.value })
                }
                placeholder="HU-0001"
                className="input-field font-mono"
              />
              {!editing && (
                <p className="mt-1 text-xs text-slate-500">
                  {dict.members.membershipIdHint}
                </p>
              )}
            </div>
            <div>
              <label className="input-label">{dict.members.role}</label>
              <select
                value={form.role}
                disabled={editing?.id === currentUserId}
                onChange={(e) =>
                  setForm({ ...form, role: e.target.value as UserRole })
                }
                className="input-field"
              >
                <option value="member">{roleLabels[locale].member}</option>
                <option value="supervisor">{roleLabels[locale].supervisor}</option>
                <option value="admin">{roleLabels[locale].admin}</option>
              </select>
            </div>
            <div>
              <label className="input-label">{dict.members.status}</label>
              <select
                value={form.membership_status}
                disabled={editing?.id === currentUserId}
                onChange={(e) =>
                  setForm({
                    ...form,
                    membership_status: e.target.value as 'active' | 'inactive',
                  })
                }
                className="input-field"
              >
                <option value="active">{memberStatusLabels[locale].active}</option>
                <option value="inactive">
                  {memberStatusLabels[locale].inactive}
                </option>
              </select>
            </div>
            <div>
              <label className="input-label">{dict.members.department}</label>
              <input
                type="text"
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="input-label">{dict.members.joinedAt}</label>
              <input
                type="date"
                value={form.joined_at}
                onChange={(e) => setForm({ ...form, joined_at: e.target.value })}
                className="input-field"
              />
            </div>
          </div>

          {!editing ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <label className="input-label mb-0">
                {dict.members.onboardingMode}
              </label>
              <div className="space-y-2 text-sm">
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="radio"
                    name="onboarding"
                    checked={form.onboarding_mode === 'temporary_password'}
                    onChange={() =>
                      setForm({ ...form, onboarding_mode: 'temporary_password' })
                    }
                  />
                  <span>{dict.members.tempPasswordMode}</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="radio"
                    name="onboarding"
                    checked={form.onboarding_mode === 'invite'}
                    onChange={() =>
                      setForm({ ...form, onboarding_mode: 'invite' })
                    }
                  />
                  <span>{dict.members.inviteMode}</span>
                </label>
              </div>
              {form.onboarding_mode === 'temporary_password' && (
                <div>
                  <label className="input-label">
                    {dict.members.initialPassword}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    minLength={8}
                    value={form.initial_password}
                    onChange={(e) =>
                      setForm({ ...form, initial_password: e.target.value })
                    }
                    className="input-field font-mono"
                    placeholder="Auto-generated if blank"
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    {dict.members.initialPasswordHint}
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div>
                <label className="input-label">
                  {dict.members.resetPasswordOptional}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  minLength={8}
                  value={form.reset_password}
                  onChange={(e) =>
                    setForm({ ...form, reset_password: e.target.value })
                  }
                  className="input-field font-mono"
                />
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={form.must_change_password}
                  onChange={(e) =>
                    setForm({ ...form, must_change_password: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-brand-600"
                />
                <span>{dict.members.requirePasswordChange}</span>
              </label>
            </div>
          )}

          <div>
            <label className="input-label">{dict.members.notes}</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="input-field"
            />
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
              {saving
                ? editing
                  ? dict.common.saving
                  : dict.common.creating
                : editing
                  ? dict.common.save
                  : dict.common.create}
            </button>
          </div>
        </form>
      </Modal>

      {/* Created Credentials Modal */}
      <Modal
        open={Boolean(createdCreds)}
        onClose={() => {
          setCreatedCreds(null);
          setCopiedPwd(false);
        }}
        title={dict.members.credentialsReady}
        size="sm"
      >
        {createdCreds && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              {createdCreds.invited
                ? dict.members.inviteSentNotice
                : dict.members.credentialsNotice}
            </p>
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
              <div>
                <span className="text-xs text-slate-500">
                  {dict.members.membershipId}:
                </span>
                <p className="font-mono font-bold text-slate-900">
                  <span dir="ltr" className="inline-block">
                    {createdCreds.membership_id}
                  </span>
                </p>
              </div>
              <div>
                <span className="text-xs text-slate-500">
                  {dict.members.email}:
                </span>
                <p className="font-mono text-slate-900">
                  <span dir="ltr" className="inline-block">
                    {createdCreds.email}
                  </span>
                </p>
              </div>
              {createdCreds.password && (
                <div>
                  <span className="text-xs text-slate-500">
                    {dict.members.initialPassword}:
                  </span>
                  <div className="mt-1 flex items-center gap-2">
                    <code
                      dir="ltr"
                      className="flex-1 rounded-lg border border-brand-200 bg-white px-3 py-2 font-mono text-sm font-bold text-brand-900 select-all"
                    >
                      {createdCreds.password}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(createdCreds.password!);
                        setCopiedPwd(true);
                        setTimeout(() => setCopiedPwd(false), 2000);
                      }}
                      className="btn-secondary btn-sm"
                    >
                      {copiedPwd ? (
                        <Check className="h-4 w-4 text-emerald-600" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setCreatedCreds(null)}
              className="btn-primary w-full"
            >
              {dict.common.close}
            </button>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(toggleTarget)}
        onClose={() => setToggleTarget(null)}
        onConfirm={handleToggleStatus}
        loading={toggling}
        danger={toggleTarget?.membership_status === 'active'}
        title={
          toggleTarget?.membership_status === 'active'
            ? dict.members.deactivate
            : dict.members.reactivate
        }
        message={
          toggleTarget?.membership_status === 'active'
            ? dict.members.confirmDeactivate
            : dict.members.confirmReactivate
        }
      />
    </div>
  );
}
