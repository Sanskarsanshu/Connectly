import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Ban,
  Check,
  Clock,
  MessageSquare,
  Phone,
  Search,
  ShieldOff,
  UserMinus,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import { callsApi, contactsApi, usersApi } from '@/lib/api';
import { useCallStore } from '@/store/useCallStore';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState, Skeleton } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';

type Tab = 'contacts' | 'requests' | 'blocked';

export const ContactsPage: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const addToast = useCallStore((s) => s.addToast);
  const setOutgoingCall = useCallStore((s) => s.setOutgoingCall);

  const [activeTab, setActiveTab] = useState<Tab>('contacts');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<{
    type: 'remove' | 'block';
    userId: string;
    name: string;
  } | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(searchInput.trim()), 300);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  const { data: contactsData, isLoading: contactsLoading } = useQuery({
    queryKey: ['contacts'],
    queryFn: () => contactsApi.list(),
  });

  const { data: requestsData, isLoading: requestsLoading } = useQuery({
    queryKey: ['contacts', 'requests'],
    queryFn: () => contactsApi.listRequests(),
  });

  const { data: blockedData, isLoading: blockedLoading } = useQuery({
    queryKey: ['contacts', 'blocked'],
    queryFn: () => contactsApi.listBlocked(),
  });

  const {
    data: searchData,
    isFetching: searchFetching,
    error: searchError,
  } = useQuery({
    queryKey: ['users', 'search', debouncedQuery],
    queryFn: () => usersApi.search(debouncedQuery),
    enabled: debouncedQuery.length >= 2,
    retry: false,
  });

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['contacts'] });
    void queryClient.invalidateQueries({ queryKey: ['contacts', 'requests'] });
    void queryClient.invalidateQueries({ queryKey: ['contacts', 'blocked'] });
    void queryClient.invalidateQueries({ queryKey: ['users', 'search'] });
  };

  const handleSendRequest = async (recipientId: string) => {
    setBusyActionId(recipientId);
    try {
      await contactsApi.sendRequest(recipientId);
      addToast({ title: 'Contact request sent', variant: 'success' });
      invalidateAll();
    } catch (err) {
      addToast({
        title: 'Could not send request',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setBusyActionId(null);
    }
  };

  const handleRespondRequest = async (
    requestId: string,
    action: 'accept' | 'reject' | 'cancel',
  ) => {
    setBusyActionId(requestId);
    try {
      await contactsApi.respondRequest(requestId, action);
      addToast({
        title:
          action === 'accept'
            ? 'Contact request accepted'
            : action === 'reject'
              ? 'Request declined'
              : 'Request cancelled',
        variant: 'success',
      });
      invalidateAll();
    } catch (err) {
      addToast({
        title: 'Action failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setBusyActionId(null);
    }
  };

  const handleUnblock = async (userId: string) => {
    setBusyActionId(userId);
    try {
      await contactsApi.unblockUser(userId);
      addToast({ title: 'User unblocked', variant: 'info' });
      invalidateAll();
    } catch (err) {
      addToast({
        title: 'Could not unblock user',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setBusyActionId(null);
    }
  };

  const handleConfirmedDestructive = async () => {
    if (!confirmState) return;
    setBusyActionId(confirmState.userId);
    try {
      if (confirmState.type === 'remove') {
        await contactsApi.removeContact(confirmState.userId);
        addToast({ title: `Removed ${confirmState.name} from contacts`, variant: 'info' });
      } else {
        await contactsApi.blockUser(confirmState.userId);
        addToast({ title: `Blocked ${confirmState.name}`, variant: 'warning' });
      }
      invalidateAll();
      setConfirmState(null);
    } catch (err) {
      addToast({
        title: 'Action failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setBusyActionId(null);
    }
  };

  const handleStartDirectCall = async (recipientId: string, callType: 'audio' | 'video') => {
    setBusyActionId(`call-${recipientId}`);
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
          description: 'Recorded as a missed call attempt.',
          variant: 'warning',
        });
      } else {
        setOutgoingCall(call);
      }
    } catch (err) {
      addToast({
        title: 'Unable to start call',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setBusyActionId(null);
    }
  };

  const contacts = contactsData?.contacts ?? [];
  const incoming = requestsData?.incoming ?? [];
  const outgoing = requestsData?.outgoing ?? [];
  const blocked = blockedData?.blocked ?? [];
  const searchResults = searchData?.users ?? [];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-serif text-3xl sm:text-4xl font-normal tracking-tight text-ink-primary">
          Contacts &amp; Directory
        </h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Search for registered users, manage contact requests, and control who can reach you.
        </p>
      </div>

      {/* User Search */}
      <section
        aria-labelledby="directory-search-heading"
        className="rounded-2xl border border-subtle bg-surface p-5 shadow-card space-y-4"
      >
        <div className="flex items-center gap-2">
          <Search className="h-4 w-4 text-accent" aria-hidden="true" />
          <h2 id="directory-search-heading" className="text-sm font-semibold text-ink-primary">
            Find people
          </h2>
        </div>
        <Input
          aria-label="Search users by name or exact email"
          placeholder="Search by display name or exact email…"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
        />

        {debouncedQuery.length >= 2 && (
          <div className="space-y-2">
            {searchFetching ? (
              <Skeleton className="h-14" />
            ) : searchError ? (
              <p role="alert" className="text-sm text-rose-700 dark:text-rose-400 py-2">
                {searchError instanceof Error
                  ? searchError.message
                  : 'Unable to search users right now.'}
              </p>
            ) : searchResults.length === 0 ? (
              <p className="text-sm text-ink-muted py-2">
                No matching active users found for “{debouncedQuery}”.
              </p>
            ) : (
              <div className="divide-y divide-subtle rounded-xl border border-subtle bg-canvas">
                {searchResults.map((u) => (
                  <div
                    key={u.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar name={u.name} avatarUrl={u.avatarUrl} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink-primary">{u.name}</p>
                        <p className="text-xs text-ink-muted capitalize">
                          Status: {u.relationshipState.replace('_', ' ')}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {u.relationshipState === 'none' && (
                        <Button
                          size="sm"
                          loading={busyActionId === u.id}
                          onClick={() => void handleSendRequest(u.id)}
                        >
                          <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                          Add contact
                        </Button>
                      )}
                      {u.relationshipState === 'pending_outgoing' && (
                        <Badge variant="warning">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          Request sent
                        </Badge>
                      )}
                      {u.relationshipState === 'pending_incoming' && u.relationshipId && (
                        <Button
                          size="sm"
                          variant="success"
                          loading={busyActionId === u.relationshipId}
                          onClick={() => void handleRespondRequest(u.relationshipId!, 'accept')}
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Accept
                        </Button>
                      )}
                      {u.relationshipState === 'accepted' && (
                        <Badge variant="success">
                          <Check className="h-3 w-3" aria-hidden="true" />
                          Connected
                        </Badge>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Tabs */}
      <div className="space-y-4">
        <div
          role="tablist"
          aria-label="Contact lists"
          className="flex w-full sm:inline-flex sm:w-auto rounded-xl border border-subtle bg-surface p-1 shadow-card gap-1"
        >
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'contacts'}
            onClick={() => setActiveTab('contacts')}
            className={`flex-1 sm:flex-initial whitespace-nowrap rounded-lg px-2.5 py-2 text-xs sm:px-4 sm:text-sm font-medium transition-colors ${
              activeTab === 'contacts'
                ? 'bg-accent text-white'
                : 'text-ink-secondary hover:text-ink-primary'
            }`}
          >
            Contacts ({contacts.length})
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'requests'}
            onClick={() => setActiveTab('requests')}
            className={`flex-1 sm:flex-initial whitespace-nowrap rounded-lg px-2.5 py-2 text-xs sm:px-4 sm:text-sm font-medium transition-colors ${
              activeTab === 'requests'
                ? 'bg-accent text-white'
                : 'text-ink-secondary hover:text-ink-primary'
            }`}
          >
            Requests ({incoming.length + outgoing.length})
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'blocked'}
            onClick={() => setActiveTab('blocked')}
            className={`flex-1 sm:flex-initial whitespace-nowrap rounded-lg px-2.5 py-2 text-xs sm:px-4 sm:text-sm font-medium transition-colors ${
              activeTab === 'blocked'
                ? 'bg-accent text-white'
                : 'text-ink-secondary hover:text-ink-primary'
            }`}
          >
            Blocked ({blocked.length})
          </button>
        </div>

        {/* Accepted Contacts Tab */}
        {activeTab === 'contacts' && (
          <div>
            {contactsLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-20" />
                <Skeleton className="h-20" />
              </div>
            ) : contacts.length === 0 ? (
              <EmptyState
                icon={<Users className="h-6 w-6" aria-hidden="true" />}
                title="No contacts yet"
                description="Use the search box above to find someone and send a contact request."
              />
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {contacts.map((c) => (
                  <div
                    key={c.id}
                    className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-subtle bg-surface p-4 shadow-card transition-all hover:border-accent/35"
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

                    <div className="flex items-center justify-end gap-1.5 shrink-0 border-t border-subtle pt-3 sm:border-t-0 sm:pt-0">
                      <Button
                        size="icon"
                        variant="secondary"
                        aria-label={`Chat with ${c.name}`}
                        onClick={() => navigate(`/chat/${c.id}`)}
                      >
                        <MessageSquare className="h-4 w-4" aria-hidden="true" />
                      </Button>
                      <Button
                        size="icon"
                        variant="secondary"
                        aria-label={`Audio call ${c.name}`}
                        loading={busyActionId === `call-${c.id}`}
                        onClick={() => void handleStartDirectCall(c.id, 'audio')}
                      >
                        <Phone className="h-4 w-4" aria-hidden="true" />
                      </Button>
                      <Button
                        size="icon"
                        variant="primary"
                        aria-label={`Video call ${c.name}`}
                        loading={busyActionId === `call-${c.id}`}
                        onClick={() => void handleStartDirectCall(c.id, 'video')}
                      >
                        <Video className="h-4 w-4" aria-hidden="true" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`Remove ${c.name}`}
                        onClick={() =>
                          setConfirmState({ type: 'remove', userId: c.id, name: c.name })
                        }
                      >
                        <UserMinus className="h-4 w-4" aria-hidden="true" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`Block ${c.name}`}
                        onClick={() =>
                          setConfirmState({ type: 'block', userId: c.id, name: c.name })
                        }
                      >
                        <Ban className="h-4 w-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Requests Tab */}
        {activeTab === 'requests' && (
          <div className="grid gap-6 md:grid-cols-2">
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-ink-primary">
                Incoming requests ({incoming.length})
              </h3>
              {requestsLoading ? (
                <Skeleton className="h-20" />
              ) : incoming.length === 0 ? (
                <p className="rounded-xl border border-dashed border-subtle p-6 text-center text-sm text-ink-muted">
                  No incoming contact requests.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {incoming.map((req) => (
                    <div
                      key={req.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-subtle bg-surface p-3.5 shadow-card"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar name={req.user.name} avatarUrl={req.user.avatarUrl} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-ink-primary">
                            {req.user.name}
                          </p>
                          <p className="text-xs text-ink-muted">Wants to connect</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          size="sm"
                          variant="success"
                          loading={busyActionId === req.id}
                          onClick={() => void handleRespondRequest(req.id, 'accept')}
                        >
                          Accept
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={busyActionId === req.id}
                          onClick={() => void handleRespondRequest(req.id, 'reject')}
                        >
                          Decline
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-ink-primary">
                Sent requests ({outgoing.length})
              </h3>
              {requestsLoading ? (
                <Skeleton className="h-20" />
              ) : outgoing.length === 0 ? (
                <p className="rounded-xl border border-dashed border-subtle p-6 text-center text-sm text-ink-muted">
                  No pending outgoing requests.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {outgoing.map((req) => (
                    <div
                      key={req.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-subtle bg-surface p-3.5 shadow-card"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar name={req.user.name} avatarUrl={req.user.avatarUrl} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-ink-primary">
                            {req.user.name}
                          </p>
                          <p className="text-xs text-ink-muted">Pending approval</p>
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={busyActionId === req.id}
                        onClick={() => void handleRespondRequest(req.id, 'cancel')}
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        Cancel
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Blocked Tab */}
        {activeTab === 'blocked' && (
          <div>
            {blockedLoading ? (
              <Skeleton className="h-20" />
            ) : blocked.length === 0 ? (
              <EmptyState
                icon={<ShieldOff className="h-6 w-6" aria-hidden="true" />}
                title="No blocked users"
                description="Blocked users cannot send contact requests, invite you, or call you."
              />
            ) : (
              <div className="space-y-2.5">
                {blocked.map((item) => (
                  <div
                    key={item.user.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-subtle bg-surface p-4 shadow-card"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar name={item.user.name} avatarUrl={item.user.avatarUrl} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink-primary">
                          {item.user.name}
                        </p>
                        <p className="text-xs text-ink-muted">
                          Blocked on {new Date(item.blockedAt).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={busyActionId === item.user.id}
                      onClick={() => void handleUnblock(item.user.id)}
                    >
                      Unblock
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(confirmState)}
        onClose={() => setConfirmState(null)}
        onConfirm={handleConfirmedDestructive}
        loading={Boolean(confirmState && busyActionId === confirmState.userId)}
        title={
          confirmState?.type === 'block'
            ? `Block ${confirmState.name}?`
            : `Remove ${confirmState?.name ?? 'contact'}?`
        }
        description={
          confirmState?.type === 'block'
            ? 'They will no longer be able to call you, message you, or send contact requests. Any active direct call will end.'
            : 'Removing this contact revokes calling permissions between you until a new request is accepted.'
        }
        confirmLabel={confirmState?.type === 'block' ? 'Block user' : 'Remove contact'}
      />
    </div>
  );
};
