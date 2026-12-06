import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Phone, PhoneOff, Video } from 'lucide-react';
import { callsApi } from '@/lib/api';
import { useCallStore } from '@/store/useCallStore';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';

export const IncomingCallModal: React.FC = () => {
  const incomingCall = useCallStore((s) => s.incomingCall);
  const setIncomingCall = useCallStore((s) => s.setIncomingCall);
  const addToast = useCallStore((s) => s.addToast);
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState<'accept' | 'decline' | null>(null);

  if (!incomingCall) return null;

  const { call, caller } = incomingCall;
  const isVideo = call.callType === 'video';

  const handleAccept = async () => {
    if (submitting) return;
    setSubmitting('accept');
    try {
      await callsApi.accept(call.id);
      setIncomingCall(null);
      navigate(`/call/${call.id}`);
    } catch (err) {
      addToast({
        title: 'Unable to accept call',
        description: err instanceof Error ? err.message : 'Call may have ended.',
        variant: 'error',
      });
      setIncomingCall(null);
    } finally {
      setSubmitting(null);
    }
  };

  const handleDecline = async () => {
    if (submitting) return;
    setSubmitting('decline');
    try {
      await callsApi.decline(call.id);
    } catch {
      // Ignore if already ended
    } finally {
      setIncomingCall(null);
      setSubmitting(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="incoming-call-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-sm rounded-2xl border border-accent/40 bg-surface p-6 text-center shadow-soft">
        <div className="mx-auto flex justify-center">
          <div className="relative">
            <span
              aria-hidden="true"
              className="absolute -inset-2 rounded-2xl border border-accent/40 animate-ping"
            />
            <Avatar name={caller.name} avatarUrl={caller.avatarUrl} size="xl" />
          </div>
        </div>

        <div className="mt-4 flex justify-center">
          <Badge variant="accent">
            {isVideo ? (
              <Video className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Phone className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Incoming {call.scope === 'group' ? 'group ' : ''}
            {call.callType} call
          </Badge>
        </div>

        <h2 id="incoming-call-title" className="mt-3 text-xl font-semibold text-ink-primary">
          {caller.name}
        </h2>
        {call.title && (
          <p className="mt-1 text-sm text-ink-secondary">Room: {call.title}</p>
        )}
        <p className="mt-2 text-xs text-ink-muted">
          Camera and microphone are only accessed after you accept.
        </p>

        <div className="mt-6 grid grid-cols-2 gap-3">
          <Button
            variant="danger"
            size="lg"
            onClick={() => void handleDecline()}
            loading={submitting === 'decline'}
            disabled={submitting !== null}
          >
            <PhoneOff className="h-4 w-4" aria-hidden="true" />
            Decline
          </Button>
          <Button
            variant="success"
            size="lg"
            onClick={() => void handleAccept()}
            loading={submitting === 'accept'}
            disabled={submitting !== null}
          >
            {isVideo ? (
              <Video className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Phone className="h-4 w-4" aria-hidden="true" />
            )}
            Accept
          </Button>
        </div>
      </div>
    </div>
  );
};
