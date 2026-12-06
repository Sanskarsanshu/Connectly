import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Phone, Users, Video } from 'lucide-react';
import type { CallScope, CallType } from '@connectly/shared';
import { callsApi, contactsApi } from '@/lib/api';
import { useAuth } from '@/features/auth/useAuth';
import { useCallStore } from '@/store/useCallStore';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';

interface StartCallModalProps {
  open: boolean;
  onClose: () => void;
}

export const StartCallModal: React.FC<StartCallModalProps> = ({ open, onClose }) => {
  const { capabilities } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const setOutgoingCall = useCallStore((s) => s.setOutgoingCall);
  const addToast = useCallStore((s) => s.addToast);

  const [scope, setScope] = useState<CallScope>('direct');
  const [callType, setCallType] = useState<CallType>('video');
  const [title, setTitle] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const { data } = useQuery({
    queryKey: ['contacts'],
    queryFn: () => contactsApi.list(),
    enabled: open,
  });

  const contacts = data?.contacts ?? [];
  const maxInvitees = Math.max(1, capabilities.maxGroupParticipants - 1);

  const toggleContact = (id: string) => {
    if (scope === 'direct') {
      setSelectedIds([id]);
      return;
    }
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= maxInvitees) {
        addToast({
          title: 'Participant limit reached',
          description: `You can invite up to ${maxInvitees} contacts to a group call.`,
          variant: 'warning',
        });
        return prev;
      }
      return [...prev, id];
    });
  };

  const handleScopeChange = (nextScope: CallScope) => {
    setScope(nextScope);
    if (nextScope === 'direct' && selectedIds.length > 1) {
      setSelectedIds(selectedIds.slice(0, 1));
    }
  };

  const handleStart = async () => {
    if (submitting || selectedIds.length === 0) return;
    setSubmitting(true);
    try {
      const payload =
        scope === 'direct'
          ? { scope: 'direct' as const, callType, recipientId: selectedIds[0]! }
          : {
              scope: 'group' as const,
              callType,
              participantIds: selectedIds,
              ...(title.trim() ? { title: title.trim() } : {}),
            };

      const { call, recipientOffline } = await callsApi.create(payload);
      void queryClient.invalidateQueries({ queryKey: ['calls'] });

      if (recipientOffline) {
        addToast({
          title: 'Recipient is offline',
          description: 'The contact is not currently connected. Recorded as missed.',
          variant: 'warning',
        });
        onClose();
        return;
      }

      onClose();
      if (scope === 'direct') {
        setOutgoingCall(call);
      } else {
        navigate(`/call/${call.id}`);
      }
    } catch (err) {
      addToast({
        title: 'Could not start call',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Start a private call"
      description="Only accepted contacts can be invited or called."
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-canvas p-1 border border-subtle">
          <button
            type="button"
            onClick={() => handleScopeChange('direct')}
            className={`rounded-lg py-2 text-sm font-medium transition-colors ${
              scope === 'direct'
                ? 'bg-accent text-white'
                : 'text-ink-secondary hover:text-ink-primary'
            }`}
          >
            One-to-One
          </button>
          <button
            type="button"
            onClick={() => handleScopeChange('group')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-medium transition-colors ${
              scope === 'group'
                ? 'bg-accent text-white'
                : 'text-ink-secondary hover:text-ink-primary'
            }`}
          >
            <Users className="h-4 w-4" aria-hidden="true" />
            Group Room
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setCallType('audio')}
            className={`flex items-center justify-center gap-2 rounded-xl border p-3 text-sm font-medium transition-colors ${
              callType === 'audio'
                ? 'border-accent bg-accent/15 text-ink-primary'
                : 'border-subtle bg-canvas text-ink-secondary hover:text-ink-primary'
            }`}
          >
            <Phone className="h-4 w-4" aria-hidden="true" />
            Audio only
          </button>
          <button
            type="button"
            onClick={() => setCallType('video')}
            className={`flex items-center justify-center gap-2 rounded-xl border p-3 text-sm font-medium transition-colors ${
              callType === 'video'
                ? 'border-accent bg-accent/15 text-ink-primary'
                : 'border-subtle bg-canvas text-ink-secondary hover:text-ink-primary'
            }`}
          >
            <Video className="h-4 w-4" aria-hidden="true" />
            Video call
          </button>
        </div>

        {scope === 'group' && (
          <Input
            label="Room title (optional)"
            placeholder="e.g. Weekly Design Sync"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={80}
          />
        )}

        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-medium text-ink-secondary">
              Select {scope === 'direct' ? 'contact' : `contacts (max ${maxInvitees})`}
            </span>
            <span className="text-xs text-ink-muted">{selectedIds.length} selected</span>
          </div>

          {contacts.length === 0 ? (
            <p className="rounded-xl border border-dashed border-subtle p-4 text-center text-sm text-ink-secondary">
              You have no accepted contacts yet. Visit the Contacts page to connect with someone first.
            </p>
          ) : (
            <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
              {contacts.map((c) => {
                const selected = selectedIds.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => toggleContact(c.id)}
                    className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left transition-colors ${
                      selected
                        ? 'border-accent bg-accent/15'
                        : 'border-subtle bg-canvas hover:bg-elevated/60'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar name={c.name} avatarUrl={c.avatarUrl} size="sm" isOnline={c.isOnline} />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink-primary">{c.name}</p>
                        <p className="text-xs text-ink-muted">
                          {c.isOnline ? 'Online (approx.)' : 'Offline'}
                        </p>
                      </div>
                    </div>
                    <div
                      className={`flex h-5 w-5 items-center justify-center rounded-md border ${
                        selected
                          ? 'border-accent bg-accent text-white'
                          : 'border-subtle bg-surface'
                      }`}
                    >
                      {selected && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            onClick={() => void handleStart()}
            loading={submitting}
            disabled={selectedIds.length === 0}
          >
            {scope === 'direct' ? 'Call Contact' : 'Create Group Room'}
          </Button>
        </div>
      </div>
    </Modal>
  );
};
