import React, { useState } from 'react';
import { PhoneOff, Radio } from 'lucide-react';
import { callsApi } from '@/lib/api';
import { useCallStore } from '@/store/useCallStore';
import { useAuth } from '@/features/auth/useAuth';
import { Button } from '@/components/ui/Button';

export const OutgoingCallBanner: React.FC = () => {
  const { user } = useAuth();
  const outgoingCall = useCallStore((s) => s.outgoingCall);
  const setOutgoingCall = useCallStore((s) => s.setOutgoingCall);
  const [cancelling, setCancelling] = useState(false);

  if (!outgoingCall) return null;

  const recipient = outgoingCall.participants.find((p) => p.userId !== user?.id)?.user;

  const handleCancel = async () => {
    if (cancelling) return;
    setCancelling(true);
    try {
      await callsApi.cancel(outgoingCall.id);
    } catch {
      // Ignore if call already ended
    } finally {
      setOutgoingCall(null);
      setCancelling(false);
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 left-4 right-4 z-40 mx-auto max-w-md rounded-2xl border border-accent/40 bg-surface p-4 shadow-soft md:bottom-6"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/20 text-accent">
            <Radio className="h-5 w-5 animate-pulse" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-ink-primary">
              Calling {recipient?.name ?? 'contact'}…
            </p>
            <p className="text-xs text-ink-secondary capitalize">
              Ringing ({outgoingCall.callType} call)
            </p>
          </div>
        </div>
        <Button
          variant="danger"
          size="sm"
          onClick={() => void handleCancel()}
          loading={cancelling}
        >
          <PhoneOff className="h-4 w-4" aria-hidden="true" />
          Cancel
        </Button>
      </div>
    </div>
  );
};
