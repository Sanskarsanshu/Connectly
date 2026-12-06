import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Clock,
  MessageSquare,
  Phone,
  PhoneCall,
  Search,
  UserPlus,
  Users,
  Video,
} from 'lucide-react';
import { callsApi, contactsApi } from '@/lib/api';
import { useAuth } from '@/features/auth/useAuth';
import { useCallStore } from '@/store/useCallStore';
import { StartCallModal } from '@/features/calls/StartCallModal';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState, Skeleton } from '@/components/ui/EmptyState';

function formatRelativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(iso).toLocaleDateString();
}

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const setOutgoingCall = useCallStore((s) => s.setOutgoingCall);
  const addToast = useCallStore((s) => s.addToast);

  const [startModalOpen, setStartModalOpen] = useState(false);
  const [quickCallUserId, setQuickCallUserId] = useState<string | null>(null);

  const { data: contactsData, isLoading: contactsLoading } = useQuery({
    queryKey: ['contacts'],
    queryFn: () => contactsApi.list(),
  });

  const { data: callsData, isLoading: callsLoading } = useQuery({
    queryKey: ['calls', { page: 1, limit: 5 }],
    queryFn: () => callsApi.list({ page: 1, limit: 5 }),
  });

  const { data: activeCallData } = useQuery({
    queryKey: ['calls', 'active'],
    queryFn: () => callsApi.getActive(),
  });

  const contacts = contactsData?.contacts ?? [];
  const onlineContacts = contacts.filter((c) => c.isOnline);
  const recentCalls = callsData?.calls ?? [];
  const activeCall = activeCallData?.call ?? null;

  const handleQuickCall = async (recipientId: string, callType: 'audio' | 'video') => {
    if (quickCallUserId) return;
    setQuickCallUserId(recipientId);
    try {
      const { call, recipientOffline } = await callsApi.create({
        scope: 'direct',
        callType,
        recipientId,
      });
      void queryClient.invalidateQueries({ queryKey: ['calls'] });
      if (recipientOffline) {
        addToast({
          title: 'Contact is offline',
          description: 'They are not connected right now. Logged as missed.',
          variant: 'warning',
        });
      } else {
        setOutgoingCall(call);
      }
    } catch (err) {
      addToast({
        title: 'Cannot start call',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setQuickCallUserId(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-normal tracking-tight text-ink-primary">
            Welcome back, {user?.name}
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Start a secure 1-to-1 or group call with your accepted contacts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link to="/contacts">
            <Button variant="secondary">
              <Search className="h-4 w-4" aria-hidden="true" />
              Find contacts
            </Button>
          </Link>
          <Button size="lg" onClick={() => setStartModalOpen(true)}>
            <PhoneCall className="h-4 w-4" aria-hidden="true" />
            Start a call
          </Button>
        </div>
      </div>

      {/* Active call resume banner */}
      {activeCall && activeCall.status === 'active' && (
        <div className="flex flex-col gap-3 rounded-2xl border border-emerald-600/30 bg-emerald-500/10 p-4 shadow-card sm:flex-row sm:items-center sm:justify-between dark:border-emerald-500/40">
          <div>
            <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-300">
              You have an active {activeCall.scope} {activeCall.callType} call
            </p>
            <p className="text-xs text-ink-secondary">
              {activeCall.title ?? `${activeCall.participants.length} participants`}
            </p>
          </div>
          <Button variant="success" onClick={() => navigate(`/call/${activeCall.id}`)}>
            Rejoin call
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      )}

      {/* Main grid */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Contacts column */}
        <section className="space-y-4 lg:col-span-2" aria-labelledby="contacts-heading">
          <div className="flex items-center justify-between">
            <div>
              <h2 id="contacts-heading" className="text-base font-semibold text-ink-primary">
                Contacts ({contacts.length})
              </h2>
              <p className="text-xs text-ink-muted">
                Online indicators show approximate connection status, not availability.
              </p>
            </div>
            <Link to="/contacts" className="text-xs font-medium text-accent hover:underline">
              Manage all
            </Link>
          </div>

          {contactsLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-16" />
              <Skeleton className="h-16" />
            </div>
          ) : contacts.length === 0 ? (
            <EmptyState
              icon={<UserPlus className="h-6 w-6" aria-hidden="true" />}
              title="No approved contacts yet"
              description="Search for people by name or email and send a contact request before calling."
              action={
                <Link to="/contacts">
                  <Button>Find people</Button>
                </Link>
              }
            />
          ) : (
            <div className="space-y-3">
              {onlineContacts.length > 0 && (
                <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  Online now ({onlineContacts.length})
                </p>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                {contacts.slice(0, 6).map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-subtle bg-surface p-4 shadow-card transition-all hover:border-accent/35"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar
                        name={c.name}
                        avatarUrl={c.avatarUrl}
                        size="md"
                        isOnline={c.isOnline}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink-primary">{c.name}</p>
                        <p className="text-xs text-ink-muted">
                          {c.isOnline ? 'Online (approx.)' : 'Offline'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        variant="secondary"
                        size="icon"
                        aria-label={`Chat with ${c.name}`}
                        onClick={() => navigate(`/chat/${c.id}`)}
                      >
                        <MessageSquare className="h-4 w-4" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="secondary"
                        size="icon"
                        aria-label={`Audio call ${c.name}`}
                        disabled={quickCallUserId !== null}
                        onClick={() => void handleQuickCall(c.id, 'audio')}
                      >
                        <Phone className="h-4 w-4" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="primary"
                        size="icon"
                        aria-label={`Video call ${c.name}`}
                        disabled={quickCallUserId !== null}
                        onClick={() => void handleQuickCall(c.id, 'video')}
                      >
                        <Video className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Recent calls column */}
        <section className="space-y-4" aria-labelledby="recent-calls-heading">
          <div className="flex items-center justify-between">
            <h2 id="recent-calls-heading" className="text-base font-semibold text-ink-primary">
              Recent calls
            </h2>
            <Link to="/calls" className="text-xs font-medium text-accent hover:underline">
              View history
            </Link>
          </div>

          {callsLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-16" />
              <Skeleton className="h-16" />
            </div>
          ) : recentCalls.length === 0 ? (
            <EmptyState
              icon={<Clock className="h-6 w-6" aria-hidden="true" />}
              title="No call history"
              description="Call metadata (timestamps and status) will appear here once you make or receive calls."
            />
          ) : (
            <div className="connectly-scroll max-h-[420px] space-y-2.5 overflow-y-auto pr-1">
              {recentCalls.map((call) => {
                const others = call.participants.filter((p) => p.userId !== user?.id);
                const label =
                  call.title ??
                  (others.map((o) => o.user.name).join(', ') || 'Direct call');

                return (
                  <div
                    key={call.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-subtle bg-surface p-3.5 shadow-card transition-all hover:border-accent/30"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-tint text-accent">
                        {call.scope === 'group' ? (
                          <Users className="h-4 w-4" aria-hidden="true" />
                        ) : call.callType === 'video' ? (
                          <Video className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Phone className="h-4 w-4" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink-primary">{label}</p>
                        <p className="font-mono text-[11px] text-ink-muted">
                          {formatRelativeTime(call.createdAt)}
                        </p>
                      </div>
                    </div>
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
                );
              })}
            </div>
          )}
        </section>
      </div>

      <StartCallModal open={startModalOpen} onClose={() => setStartModalOpen(false)} />
    </div>
  );
};
