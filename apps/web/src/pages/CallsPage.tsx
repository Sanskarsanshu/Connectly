import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { History, Phone, Users, Video } from 'lucide-react';
import type { CallScope, CallStatus } from '@connectly/shared';
import { callsApi } from '@/lib/api';
import { useAuth } from '@/features/auth/useAuth';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState, Skeleton } from '@/components/ui/EmptyState';

function formatDuration(seconds: number | null): string {
  if (seconds === null || seconds <= 0) return '—';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

export const CallsPage: React.FC = () => {
  const { user } = useAuth();
  const [scopeFilter, setScopeFilter] = useState<CallScope | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<CallStatus | 'all'>('all');
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ['calls', { scopeFilter, statusFilter, page }],
    queryFn: () =>
      callsApi.list({
        scope: scopeFilter === 'all' ? undefined : scopeFilter,
        status: statusFilter === 'all' ? undefined : statusFilter,
        page,
        limit: 20,
      }),
  });

  const calls = data?.calls ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / 20));

  return (
    <div className="flex h-[calc(100dvh-8.5rem)] md:h-[calc(100dvh-4rem)] flex-col gap-5">
      <div className="flex shrink-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-normal tracking-tight text-ink-primary">
            Call History
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Metadata only (participants, timestamps, and status). No audio or video is ever
            recorded.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            aria-label="Filter by call scope"
            value={scopeFilter}
            onChange={(e) => {
              setScopeFilter(e.target.value as CallScope | 'all');
              setPage(1);
            }}
            className="rounded-lg border border-subtle bg-surface px-3 py-2 text-base sm:text-sm text-ink-primary"
          >
            <option value="all">All scopes</option>
            <option value="direct">Direct (1-to-1)</option>
            <option value="group">Group rooms</option>
          </select>

          <select
            aria-label="Filter by call status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as CallStatus | 'all');
              setPage(1);
            }}
            className="rounded-lg border border-subtle bg-surface px-3 py-2 text-base sm:text-sm text-ink-primary"
          >
            <option value="all">All statuses</option>
            <option value="completed">Completed</option>
            <option value="missed">Missed</option>
            <option value="declined">Declined</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
      </div>

      {isLoading ? (
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto">
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
      ) : calls.length === 0 ? (
        <div className="min-h-0 flex-1">
          <EmptyState
            icon={<History className="h-6 w-6" aria-hidden="true" />}
            title="No matching call records"
            description="Try clearing your filters or start a call with an accepted contact."
          />
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-subtle bg-surface shadow-card">
          <div
            aria-label="Call history log"
            className="connectly-scroll min-h-0 flex-1 overflow-y-auto divide-y divide-subtle"
          >
            {calls.map((call) => {
              const others = call.participants.filter((p) => p.userId !== user?.id);
              const title =
                call.title ??
                (others.map((o) => o.user.name).join(', ') || 'Direct call');
              const isHost = call.createdBy === user?.id;

              return (
                <div
                  key={call.id}
                  className="flex flex-col gap-3 p-4 transition-colors hover:bg-elevated/40 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-tint text-accent">
                      {call.scope === 'group' ? (
                        <Users className="h-5 w-5" aria-hidden="true" />
                      ) : call.callType === 'video' ? (
                        <Video className="h-5 w-5" aria-hidden="true" />
                      ) : (
                        <Phone className="h-5 w-5" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink-primary">{title}</p>
                      <p className="text-xs text-ink-muted">
                        {isHost ? 'Outgoing' : 'Incoming'} · {call.scope} {call.callType} ·{' '}
                        {new Date(call.createdAt).toLocaleString()}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono text-xs text-ink-secondary">
                      Duration: {formatDuration(call.durationSeconds)}
                    </span>
                    <Badge
                      variant={
                        call.status === 'completed' || call.status === 'active'
                          ? 'success'
                          : call.status === 'missed' || call.status === 'declined'
                            ? 'danger'
                            : 'neutral'
                      }
                    >
                      {call.status}
                    </Badge>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex shrink-0 items-center justify-between">
          <p className="text-xs text-ink-muted">
            Page {page} of {totalPages} ({total} total)
          </p>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="secondary"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
