import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, UserPlus } from 'lucide-react';
import type { CallDTO } from '@connectly/shared';
import { callsApi, contactsApi } from '@/lib/api';
import { useCallStore } from '@/store/useCallStore';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';

interface InviteToCallModalProps {
  open: boolean;
  onClose: () => void;
  call: CallDTO;
}

export const InviteToCallModal: React.FC<InviteToCallModalProps> = ({ open, onClose, call }) => {
  const queryClient = useQueryClient();
  const addToast = useCallStore((s) => s.addToast);
  const [selected, setSelected] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const { data } = useQuery({
    queryKey: ['contacts'],
    queryFn: () => contactsApi.list(),
    enabled: open,
  });

  const existingIds = new Set(call.participants.map((p) => p.userId));
  const availableContacts = (data?.contacts ?? []).filter((c) => !existingIds.has(c.id));
  const remainingSlots = Math.max(0, call.maxParticipants - call.participants.length);

  const toggle = (id: string) => {
    setSelected((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= remainingSlots) {
        addToast({
          title: 'Room capacity reached',
          description: `Only ${remainingSlots} slot(s) remaining in this call.`,
          variant: 'warning',
        });
        return prev;
      }
      return [...prev, id];
    });
  };

  const handleInvite = async () => {
    if (selected.length === 0 || submitting) return;
    setSubmitting(true);
    try {
      await callsApi.invite(call.id, selected);
      void queryClient.invalidateQueries({ queryKey: ['calls', 'detail', call.id] });
      addToast({ title: 'Invitation(s) sent', variant: 'success' });
      setSelected([]);
      onClose();
    } catch (err) {
      addToast({
        title: 'Could not invite contacts',
        description: err instanceof Error ? err.message : undefined,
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
      title="Invite contacts to group call"
      description={`Room capacity: ${call.participants.length} / ${call.maxParticipants} participants`}
    >
      <div className="space-y-4">
        {remainingSlots === 0 ? (
          <p className="text-sm text-amber-400">This room has reached its maximum participant limit.</p>
        ) : availableContacts.length === 0 ? (
          <p className="text-sm text-ink-secondary">
            All of your accepted contacts are already in this call.
          </p>
        ) : (
          <div className="max-h-60 space-y-2 overflow-y-auto">
            {availableContacts.map((c) => {
              const isSelected = selected.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => toggle(c.id)}
                  className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left ${
                    isSelected ? 'border-accent bg-accent/15' : 'border-subtle bg-canvas'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Avatar name={c.name} avatarUrl={c.avatarUrl} size="sm" isOnline={c.isOnline} />
                    <span className="text-sm font-medium text-ink-primary">{c.name}</span>
                  </div>
                  <div
                    className={`flex h-5 w-5 items-center justify-center rounded border ${
                      isSelected ? 'border-accent bg-accent text-white' : 'border-subtle'
                    }`}
                  >
                    {isSelected && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Close
          </Button>
          <Button
            disabled={selected.length === 0 || remainingSlots === 0}
            loading={submitting}
            onClick={() => void handleInvite()}
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            Invite ({selected.length})
          </Button>
        </div>
      </div>
    </Modal>
  );
};
