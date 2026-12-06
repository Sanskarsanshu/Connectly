import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LiveKitRoom } from '@livekit/components-react';
import { AlertTriangle, ArrowLeft, PhoneOff, ShieldAlert } from 'lucide-react';
import { ApiClientError, callsApi } from '@/lib/api';
import { getSocket } from '@/lib/socket';
import { useAuth } from '@/features/auth/useAuth';
import { ActiveCallConference } from '@/features/calls/ActiveCallConference';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/EmptyState';

function describeMediaError(err: Error): string {
  const name = err.name || '';
  const msg = err.message || '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || /permission/i.test(msg)) {
    return 'Camera or microphone permission was denied by your browser.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || /not found/i.test(msg)) {
    return 'No working camera or microphone device was detected on this device.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Your camera or microphone appears to be in use by another application.';
  }
  return msg || 'Unable to connect to real-time media.';
}

export const CallRoomPage: React.FC = () => {
  const { callId } = useParams<{ callId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [mediaError, setMediaError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);

  const {
    data: callData,
    isLoading: callLoading,
    error: callError,
  } = useQuery({
    queryKey: ['calls', 'detail', callId],
    queryFn: () => callsApi.getById(callId!),
    enabled: Boolean(callId),
  });

  const call = callData?.call ?? null;
  const isJoinable = call?.status === 'ringing' || call?.status === 'active';

  const {
    data: tokenData,
    isLoading: tokenLoading,
    error: tokenError,
    refetch: refetchToken,
  } = useQuery({
    queryKey: ['calls', 'token', callId],
    queryFn: () => callsApi.getToken(callId!),
    enabled: Boolean(callId && isJoinable),
    retry: false,
    staleTime: 5 * 60 * 1000,
  });

  // Listen for remote call:ended while in room
  useEffect(() => {
    const socket = getSocket();
    if (!socket || !callId) return;
    const onEnded = ({ callId: endedId }: { callId: string }) => {
      if (endedId === callId) {
        void queryClient.invalidateQueries({ queryKey: ['calls', 'detail', callId] });
      }
    };
    socket.on('call:ended', onEnded);
    return () => {
      socket.off('call:ended', onEnded);
    };
  }, [callId, queryClient]);

  const handleLeave = useCallback(async () => {
    if (!callId || leaving) return;
    setLeaving(true);
    try {
      await callsApi.leave(callId);
      void queryClient.invalidateQueries({ queryKey: ['calls'] });
    } catch {
      // Ignore if already ended
    } finally {
      navigate('/', { replace: true });
    }
  }, [callId, leaving, navigate, queryClient]);

  const handleEndForEveryone = useCallback(async () => {
    if (!callId) return;
    try {
      await callsApi.end(callId);
      void queryClient.invalidateQueries({ queryKey: ['calls'] });
    } finally {
      navigate('/', { replace: true });
    }
  }, [callId, navigate, queryClient]);

  if (callLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-14" />
        <Skeleton className="h-96" />
      </div>
    );
  }

  if (callError || !call) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-rose-500/30 bg-surface p-8 shadow-card text-center">
        <ShieldAlert className="mx-auto h-10 w-10 text-rose-600 dark:text-rose-400" aria-hidden="true" />
        <h1 className="mt-4 font-serif text-2xl font-normal text-ink-primary">Unable to open call</h1>
        <p className="mt-2 text-sm text-ink-secondary">
          {callError instanceof Error
            ? callError.message
            : 'You may not have permission to access this call room.'}
        </p>
        <Button className="mt-6" onClick={() => navigate('/')}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Dashboard
        </Button>
      </div>
    );
  }

  // Call already ended
  if (!isJoinable) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-subtle bg-surface p-8 shadow-card text-center">
        <Badge variant="neutral" className="capitalize">
          Call {call.status}
        </Badge>
        <h1 className="mt-4 font-serif text-2xl font-normal text-ink-primary">Call ended</h1>
        <p className="mt-2 text-sm text-ink-secondary">
          {call.durationSeconds
            ? `Duration: ${Math.floor(call.durationSeconds / 60)}m ${call.durationSeconds % 60}s`
            : 'This call session has concluded.'}
        </p>
        <Button className="mt-6" onClick={() => navigate('/')}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Return to Dashboard
        </Button>
      </div>
    );
  }

  const isMediaNotConfigured =
    tokenError instanceof ApiClientError && tokenError.code === 'MEDIA_NOT_CONFIGURED';

  // Honest unconfigured-media screen (never fakes a connected media call)
  if (isMediaNotConfigured) {
    const isHost = call.createdBy === user?.id;
    return (
      <div className="mx-auto max-w-2xl space-y-6 rounded-2xl border border-amber-500/35 bg-surface p-6 shadow-card sm:p-8">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-400">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-serif text-xl font-normal text-ink-primary">
              LiveKit Media Server Not Configured
            </h1>
            <p className="mt-1 text-sm text-ink-secondary">
              Your call authorization succeeded and signaling is active, but real-time audio and
              video transport requires LiveKit credentials. Connectly never simulates fake media
              streams.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-subtle bg-canvas p-4 text-xs text-ink-secondary space-y-2">
          <p className="font-semibold text-ink-primary">To enable real audio &amp; video calls:</p>
          <ol className="list-decimal list-inside space-y-1">
            <li>Create a free project on LiveKit Cloud (or run a self-hosted LiveKit server).</li>
            <li>
              Set your LiveKit URL, API key, and API secret in <code>apps/api/.env</code>.
            </li>
            <li>Restart the API server and refresh this page.</li>
          </ol>
        </div>

        <div>
          <h2 className="text-sm font-semibold text-ink-primary">
            Authorized participants ({call.participants.length})
          </h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {call.participants.map((p) => (
              <div
                key={p.userId}
                className="flex items-center gap-3 rounded-xl border border-subtle bg-canvas px-3 py-2.5"
              >
                <Avatar name={p.user.name} avatarUrl={p.user.avatarUrl} size="sm" />
                <div>
                  <p className="text-sm font-medium text-ink-primary">{p.user.name}</p>
                  <p className="text-xs text-ink-muted capitalize">
                    {p.role} · {p.inviteStatus}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-3 pt-2">
          <Button variant="danger" loading={leaving} onClick={() => void handleLeave()}>
            <PhoneOff className="h-4 w-4" aria-hidden="true" />
            Leave call
          </Button>
          {call.scope === 'group' && isHost && (
            <Button variant="danger" onClick={() => void handleEndForEveryone()}>
              End for all
            </Button>
          )}
        </div>
      </div>
    );
  }

  if (tokenError) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-rose-500/30 bg-surface p-8 shadow-card text-center">
        <AlertTriangle className="mx-auto h-10 w-10 text-rose-600 dark:text-rose-400" aria-hidden="true" />
        <h1 className="mt-4 font-serif text-2xl font-normal text-ink-primary">
          Media service unavailable
        </h1>
        <p className="mt-2 text-sm text-ink-secondary">
          {tokenError instanceof Error
            ? tokenError.message
            : 'Could not obtain a room media token.'}
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Button variant="secondary" onClick={() => void refetchToken()}>
            Retry
          </Button>
          <Button variant="danger" onClick={() => void handleLeave()}>
            Leave call
          </Button>
        </div>
      </div>
    );
  }

  if (tokenLoading || !tokenData) {
    return <Skeleton className="h-96" />;
  }

  return (
    <LiveKitRoom
      serverUrl={tokenData.livekitUrl}
      token={tokenData.token}
      connect={true}
      audio={true}
      video={call.callType === 'video'}
      onMediaDeviceFailure={(failure) => {
        setMediaError(
          describeMediaError(
            new Error(failure ? `Media device error (${String(failure)})` : 'Media device error'),
          ),
        );
      }}
      onError={(err) => {
        setMediaError(describeMediaError(err));
      }}
    >
      <ActiveCallConference
        call={call}
        currentUserId={user?.id ?? ''}
        mediaError={mediaError}
        onClearMediaError={() => setMediaError(null)}
        onLeave={handleLeave}
        onEndForEveryone={handleEndForEveryone}
      />
    </LiveKitRoom>
  );
};
