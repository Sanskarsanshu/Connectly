import React, { useEffect, useState } from 'react';
import {
  RoomAudioRenderer,
  VideoTrack,
  isTrackReference,
  useConnectionQualityIndicator,
  useConnectionState,
  useLocalParticipant,
  useParticipants,
  useTracks,
} from '@livekit/components-react';
import { ConnectionQuality, ConnectionState, Track, type Participant } from 'livekit-client';
import {
  AlertTriangle,
  Mic,
  MicOff,
  MonitorOff,
  MonitorUp,
  PhoneOff,
  Settings2,
  UserPlus,
  Users,
  Video,
  VideoOff,
  Wifi,
} from 'lucide-react';
import type { CallDTO } from '@connectly/shared';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DeviceSettingsModal } from './DeviceSettingsModal';
import { InviteToCallModal } from './InviteToCallModal';

interface ActiveCallConferenceProps {
  call: CallDTO;
  currentUserId: string;
  mediaError: string | null;
  onClearMediaError: () => void;
  onLeave: () => Promise<void>;
  onEndForEveryone: () => Promise<void>;
}

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const ParticipantQualityBadge: React.FC<{ participant: Participant }> = ({ participant }) => {
  const { quality } = useConnectionQualityIndicator({ participant });
  if (quality !== ConnectionQuality.Poor && quality !== ConnectionQuality.Lost) return null;
  return (
    <Badge variant="warning">
      <Wifi className="h-3 w-3" aria-hidden="true" />
      Poor connection
    </Badge>
  );
};

export const ActiveCallConference: React.FC<ActiveCallConferenceProps> = ({
  call,
  currentUserId,
  mediaError,
  onClearMediaError,
  onLeave,
  onEndForEveryone,
}) => {
  const connectionState = useConnectionState();
  const participants = useParticipants();
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled, isScreenShareEnabled } =
    useLocalParticipant();

  const cameraTracks = useTracks([Track.Source.Camera], { onlySubscribed: false });
  const screenTracks = useTracks([Track.Source.ScreenShare], { onlySubscribed: true });

  const [mirrorLocal, setMirrorLocal] = useState(true);
  const [devicesOpen, setDevicesOpen] = useState(false);
  const [participantsOpen, setParticipantsOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [endConfirmOpen, setEndConfirmOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [endingAll, setEndingAll] = useState(false);
  const [controlError, setControlError] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const isHost = call.createdBy === currentUserId;
  const supportsScreenShare =
    call.callType === 'video' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getDisplayMedia);

  useEffect(() => {
    if (connectionState !== ConnectionState.Connected) return;
    const startedMs = call.startedAt ? new Date(call.startedAt).getTime() : Date.now();
    const tick = () => {
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startedMs) / 1000)));
    };
    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [connectionState, call.startedAt]);

  const toggleMic = async () => {
    setControlError(null);
    onClearMediaError();
    try {
      await localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled);
    } catch (err) {
      setControlError(
        err instanceof Error ? err.message : 'Unable to change microphone state.',
      );
    }
  };

  const toggleCamera = async () => {
    if (call.callType !== 'video') return;
    setControlError(null);
    onClearMediaError();
    try {
      await localParticipant.setCameraEnabled(!isCameraEnabled);
    } catch (err) {
      setControlError(err instanceof Error ? err.message : 'Unable to change camera state.');
    }
  };

  const toggleScreenShare = async () => {
    if (!supportsScreenShare) return;
    setControlError(null);
    try {
      await localParticipant.setScreenShareEnabled(!isScreenShareEnabled);
    } catch (err) {
      setControlError(
        err instanceof Error ? err.message : 'Screen sharing was cancelled or unavailable.',
      );
    }
  };

  const activeScreenShare = screenTracks.find(isTrackReference);

  const connectionLabel =
    connectionState === ConnectionState.Connecting
      ? 'Connecting…'
      : connectionState === ConnectionState.Reconnecting
        ? 'Reconnecting…'
        : connectionState === ConnectionState.Connected
          ? `Connected · ${formatTimer(elapsedSeconds)}`
          : 'Disconnected';

  return (
    <div className="flex min-h-[calc(100vh-5rem)] flex-col rounded-2xl border border-subtle bg-surface shadow-card overflow-hidden">
      <RoomAudioRenderer />

      {/* Top Call Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-subtle bg-elevated/60 px-4 py-3">
        <div className="flex items-center gap-3 min-w-0">
          <Badge variant={connectionState === ConnectionState.Connected ? 'success' : 'warning'}>
            {connectionLabel}
          </Badge>
          <span className="truncate text-sm font-semibold text-ink-primary">
            {call.title ?? (call.scope === 'group' ? 'Group Call' : 'Direct Call')}
          </span>
          <ParticipantQualityBadge participant={localParticipant} />
        </div>

        <div className="flex items-center gap-2">
          {call.scope === 'group' && (
            <Button size="sm" variant="secondary" onClick={() => setInviteOpen(true)}>
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              Invite
            </Button>
          )}
          <Button
            size="sm"
            variant={participantsOpen ? 'primary' : 'secondary'}
            onClick={() => setParticipantsOpen((v) => !v)}
          >
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            Participants ({participants.length})
          </Button>
        </div>
      </header>

      {/* Media / Permission Guidance Alert */}
      {(mediaError || controlError) && (
        <div
          role="alert"
          className="flex items-start gap-3 border-b border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-200"
        >
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-700 dark:text-amber-400 mt-0.5" aria-hidden="true" />
          <div className="flex-1">
            <p className="font-medium">{mediaError || controlError}</p>
            <p className="mt-1 text-xs text-amber-800/85 dark:text-amber-200/80">
              If you denied permissions, click the camera/lock icon in your browser address bar,
              allow access, and toggle your microphone or camera again.
            </p>
          </div>
        </div>
      )}

      {/* Main Media Area + Optional Participant Drawer */}
      <div className="flex flex-1 min-h-0 flex-col lg:flex-row">
        <div className="flex-1 p-4 flex flex-col gap-4 overflow-y-auto">
          {activeScreenShare && (
            <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-accent/40 bg-black">
              <VideoTrack trackRef={activeScreenShare} className="h-full w-full object-contain" />
              <span className="absolute bottom-3 left-3 rounded-lg bg-black/75 px-2.5 py-1 text-xs font-medium text-white">
                {activeScreenShare.participant.name || 'Participant'} is sharing screen
              </span>
            </div>
          )}

          {call.callType === 'audio' ? (
            <div className="grid flex-1 place-content-center gap-4 sm:grid-cols-2 md:grid-cols-3">
              {participants.map((p) => (
                <div
                  key={p.sid}
                  className={`flex flex-col items-center justify-center rounded-2xl border p-6 transition-all ${
                    p.isSpeaking
                      ? 'border-accent bg-accent/10 shadow-soft'
                      : 'border-subtle bg-canvas/80'
                  }`}
                >
                  <Avatar name={p.name || p.identity} size="xl" />
                  <p className="mt-3 text-sm font-semibold text-ink-primary">
                    {p.name || p.identity}
                    {p.identity === currentUserId ? ' (You)' : ''}
                  </p>
                  <div className="mt-2 flex items-center gap-2 text-xs text-ink-secondary">
                    {p.isMicrophoneEnabled ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                        <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                        {p.isSpeaking ? 'Speaking' : 'Mic on'}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-400">
                        <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
                        Muted
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div
              className={`grid flex-1 gap-3 ${
                participants.length <= 1
                  ? 'grid-cols-1'
                  : participants.length <= 4
                    ? 'grid-cols-1 sm:grid-cols-2'
                    : 'grid-cols-2 lg:grid-cols-3'
              }`}
            >
              {participants.map((p) => {
                const camTrack = cameraTracks.find(
                  (t) =>
                    isTrackReference(t) &&
                    t.participant.identity === p.identity &&
                    !t.publication.isMuted,
                );
                const isLocal = p.identity === currentUserId;

                return (
                  <div
                    key={p.sid}
                    className={`relative flex min-h-[220px] items-center justify-center overflow-hidden rounded-2xl border bg-canvas ${
                      p.isSpeaking ? 'border-accent ring-2 ring-accent/40' : 'border-subtle'
                    }`}
                  >
                    {camTrack && isTrackReference(camTrack) ? (
                      <VideoTrack
                        trackRef={camTrack}
                        className={`h-full w-full object-cover ${
                          isLocal && mirrorLocal ? 'scale-x-[-1]' : ''
                        }`}
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-2">
                        <Avatar name={p.name || p.identity} size="xl" />
                        <span className="text-xs text-ink-muted">Camera off</span>
                      </div>
                    )}

                    <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2">
                      <span className="truncate rounded-lg bg-black/70 px-2.5 py-1 text-xs font-medium text-white">
                        {p.name || p.identity}
                        {isLocal ? ' (You)' : ''}
                      </span>
                      <span className="flex items-center gap-1 rounded-lg bg-black/70 px-2 py-1 text-xs text-white">
                        {p.isMicrophoneEnabled ? (
                          <Mic className="h-3.5 w-3.5 text-emerald-400" aria-label="Mic on" />
                        ) : (
                          <MicOff className="h-3.5 w-3.5 text-rose-400" aria-label="Muted" />
                        )}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Participant side drawer */}
        {participantsOpen && (
          <aside
            aria-label="Participants"
            className="w-full border-t border-subtle bg-canvas/70 p-4 lg:w-72 lg:border-l lg:border-t-0"
          >
            <h2 className="text-sm font-semibold text-ink-primary">
              Call participants ({call.participants.length})
            </h2>
            <ul className="mt-3 space-y-2.5">
              {call.participants.map((part) => {
                const live = participants.find((lp) => lp.identity === part.userId);
                return (
                  <li
                    key={part.userId}
                    className="flex items-center justify-between gap-2 rounded-xl border border-subtle bg-surface px-3 py-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar name={part.user.name} avatarUrl={part.user.avatarUrl} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-ink-primary">
                          {part.user.name}
                          {part.role === 'host' ? ' · Host' : ''}
                        </p>
                        <p className="text-[11px] text-ink-muted capitalize">
                          {live ? 'In room' : part.inviteStatus}
                        </p>
                      </div>
                    </div>
                    {live && (
                      <span className="text-ink-muted">
                        {live.isMicrophoneEnabled ? (
                          <Mic className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" aria-label="Mic on" />
                        ) : (
                          <MicOff className="h-3.5 w-3.5 text-rose-700 dark:text-rose-400" aria-label="Muted" />
                        )}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </aside>
        )}
      </div>

      {/* Bottom Controls Bar */}
      <footer className="flex flex-wrap items-center justify-center gap-3 border-t border-subtle bg-elevated/80 px-4 py-4">
        <Button
          variant={isMicrophoneEnabled ? 'secondary' : 'danger'}
          size="lg"
          onClick={() => void toggleMic()}
          aria-label={isMicrophoneEnabled ? 'Mute microphone' : 'Unmute microphone'}
        >
          {isMicrophoneEnabled ? (
            <Mic className="h-4 w-4" aria-hidden="true" />
          ) : (
            <MicOff className="h-4 w-4" aria-hidden="true" />
          )}
          {isMicrophoneEnabled ? 'Mute' : 'Unmute'}
        </Button>

        {call.callType === 'video' && (
          <Button
            variant={isCameraEnabled ? 'secondary' : 'danger'}
            size="lg"
            onClick={() => void toggleCamera()}
            aria-label={isCameraEnabled ? 'Turn camera off' : 'Turn camera on'}
          >
            {isCameraEnabled ? (
              <Video className="h-4 w-4" aria-hidden="true" />
            ) : (
              <VideoOff className="h-4 w-4" aria-hidden="true" />
            )}
            {isCameraEnabled ? 'Stop video' : 'Start video'}
          </Button>
        )}

        {supportsScreenShare && (
          <Button
            variant={isScreenShareEnabled ? 'primary' : 'secondary'}
            size="lg"
            onClick={() => void toggleScreenShare()}
            aria-label={isScreenShareEnabled ? 'Stop screen share' : 'Share screen'}
          >
            {isScreenShareEnabled ? (
              <MonitorOff className="h-4 w-4" aria-hidden="true" />
            ) : (
              <MonitorUp className="h-4 w-4" aria-hidden="true" />
            )}
            {isScreenShareEnabled ? 'Stop share' : 'Share screen'}
          </Button>
        )}

        <Button
          variant="secondary"
          size="lg"
          onClick={() => setDevicesOpen(true)}
          aria-label="Audio and video device settings"
        >
          <Settings2 className="h-4 w-4" aria-hidden="true" />
          Devices
        </Button>

        <Button
          variant="danger"
          size="lg"
          loading={leaving}
          onClick={async () => {
            setLeaving(true);
            await onLeave();
          }}
        >
          <PhoneOff className="h-4 w-4" aria-hidden="true" />
          Leave call
        </Button>

        {call.scope === 'group' && isHost && (
          <Button
            variant="danger"
            size="lg"
            onClick={() => setEndConfirmOpen(true)}
          >
            End for all
          </Button>
        )}
      </footer>

      <DeviceSettingsModal
        open={devicesOpen}
        onClose={() => setDevicesOpen(false)}
        callType={call.callType}
        mirrorLocal={mirrorLocal}
        onToggleMirror={setMirrorLocal}
      />

      {call.scope === 'group' && (
        <InviteToCallModal open={inviteOpen} onClose={() => setInviteOpen(false)} call={call} />
      )}

      <ConfirmDialog
        open={endConfirmOpen}
        onClose={() => setEndConfirmOpen(false)}
        loading={endingAll}
        onConfirm={async () => {
          setEndingAll(true);
          await onEndForEveryone();
        }}
        title="End group call for everyone?"
        description="This will immediately disconnect all participants and close the room."
        confirmLabel="End call for all"
      />
    </div>
  );
};
