'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollText, Search, RefreshCw } from 'lucide-react';
import { useLocale } from '@/components/providers/LocaleProvider';
import { formatDateTime } from '@/lib/utils';
import {
  EmptyState,
  PageHeader,
  Skeleton,
  StatusBadge,
} from '@/components/ui/primitives';
import type { AuditLog } from '@/types/database';

export function AuditLogsClient({ initialLogs }: { initialLogs?: AuditLog[] }) {
  const { dict, locale } = useLocale();
  const [logs, setLogs] = useState<AuditLog[]>(initialLogs ?? []);
  const [loading, setLoading] = useState(initialLogs === undefined);
  const [actionFilter, setActionFilter] = useState('');
  const lastFilterRef = useRef<string | null>(
    initialLogs !== undefined ? '' : null
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: '150' });
      if (actionFilter.trim()) params.set('action', actionFilter.trim());
      const res = await fetch(`/api/audit-logs?${params.toString()}`);
      const data = await res.json();
      setLogs(data.logs || []);
    } finally {
      setLoading(false);
    }
  }, [actionFilter]);

  useEffect(() => {
    if (lastFilterRef.current === actionFilter) return;
    lastFilterRef.current = actionFilter;
    const t = setTimeout(load, 180);
    return () => clearTimeout(t);
  }, [actionFilter, load]);

  return (
    <div>
      <PageHeader
        title={dict.audit.title}
        subtitle={dict.audit.subtitle}
        actions={
          <button type="button" onClick={load} className="btn-secondary btn-sm">
            <RefreshCw className="h-4 w-4" />
            {dict.common.refresh}
          </button>
        }
      />

      <div className="card mb-5 p-4">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            dir="ltr"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            placeholder="attendance., member., session., token..."
            className="input-field ps-9 font-mono text-xs"
          />
        </div>
      </div>

      {loading ? (
        <Skeleton className="h-80 w-full rounded-xl" />
      ) : logs.length === 0 ? (
        <EmptyState icon={ScrollText} title={dict.audit.noLogs} />
      ) : (
        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>{dict.audit.timestamp}</th>
                <th>{dict.audit.actor}</th>
                <th>{dict.audit.action}</th>
                <th>{dict.audit.entity}</th>
                <th>{dict.audit.details}</th>
                <th>{dict.audit.ip}</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.id}>
                  <td className="whitespace-nowrap text-xs text-slate-600 tabular-nums">
                    {formatDateTime(log.created_at, locale)}
                  </td>
                  <td>
                    {log.actor ? (
                      <div>
                        <p className="text-xs font-semibold text-slate-900">
                          {log.actor.full_name}
                        </p>
                        <p className="font-mono text-[11px] text-slate-400">
                          <span dir="ltr" className="inline-block">
                            {log.actor.membership_id}
                          </span>
                        </p>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">System</span>
                    )}
                  </td>
                  <td>
                    <StatusBadge
                      tone={
                        log.action.includes('delete') || log.action.includes('revoke')
                          ? 'red'
                          : log.action.includes('created') ||
                              log.action.includes('registered')
                            ? 'green'
                            : 'blue'
                      }
                    >
                      <span dir="ltr" className="font-mono text-[11px]">
                        {log.action}
                      </span>
                    </StatusBadge>
                  </td>
                  <td className="text-xs text-slate-600">
                    <span dir="ltr" className="font-mono">
                      {log.entity_type}
                    </span>
                  </td>
                  <td className="max-w-xs">
                    <pre
                      dir="ltr"
                      className="overflow-x-auto whitespace-pre-wrap break-all rounded bg-slate-50 px-2 py-1 font-mono text-[10px] text-slate-600"
                    >
                      {JSON.stringify(log.details || {})}
                    </pre>
                  </td>
                  <td dir="ltr" className="font-mono text-xs text-slate-400">
                    {log.ip_address || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
