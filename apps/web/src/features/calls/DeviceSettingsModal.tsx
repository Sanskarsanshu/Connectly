import React from 'react';
import { useMediaDeviceSelect } from '@livekit/components-react';
import type { CallType } from '@connectly/shared';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';

interface DeviceSettingsModalProps {
  open: boolean;
  onClose: () => void;
  callType: CallType;
  mirrorLocal: boolean;
  onToggleMirror: (mirror: boolean) => void;
}

export const DeviceSettingsModal: React.FC<DeviceSettingsModalProps> = ({
  open,
  onClose,
  callType,
  mirrorLocal,
  onToggleMirror,
}) => {
  const mic = useMediaDeviceSelect({ kind: 'audioinput' });
  const speaker = useMediaDeviceSelect({ kind: 'audiooutput' });
  const camera = useMediaDeviceSelect({ kind: 'videoinput' });

  const supportsSpeakerSelection =
    typeof HTMLMediaElement !== 'undefined' && 'setSinkId' in HTMLMediaElement.prototype;

  return (
    <Modal open={open} onClose={onClose} title="Audio & Video Devices">
      <div className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="mic-select" className="block text-sm font-medium text-ink-secondary">
            Microphone
          </label>
          <select
            id="mic-select"
            value={mic.activeDeviceId}
            onChange={(e) => void mic.setActiveMediaDevice(e.target.value)}
            className="w-full rounded-lg border border-subtle bg-canvas px-3 py-2 text-sm text-ink-primary"
          >
            {mic.devices.length === 0 ? (
              <option value="">No microphone detected</option>
            ) : (
              mic.devices.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || `Microphone (${d.deviceId.slice(0, 6)})`}
                </option>
              ))
            )}
          </select>
        </div>

        {supportsSpeakerSelection && (
          <div className="space-y-1.5">
            <label
              htmlFor="speaker-select"
              className="block text-sm font-medium text-ink-secondary"
            >
              Speaker / Audio output
            </label>
            <select
              id="speaker-select"
              value={speaker.activeDeviceId}
              onChange={(e) => void speaker.setActiveMediaDevice(e.target.value)}
              className="w-full rounded-lg border border-subtle bg-canvas px-3 py-2 text-sm text-ink-primary"
            >
              {speaker.devices.length === 0 ? (
                <option value="">Default output device</option>
              ) : (
                speaker.devices.map((d) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label || `Speaker (${d.deviceId.slice(0, 6)})`}
                  </option>
                ))
              )}
            </select>
          </div>
        )}

        {callType === 'video' && (
          <>
            <div className="space-y-1.5">
              <label
                htmlFor="camera-select"
                className="block text-sm font-medium text-ink-secondary"
              >
                Camera
              </label>
              <select
                id="camera-select"
                value={camera.activeDeviceId}
                onChange={(e) => void camera.setActiveMediaDevice(e.target.value)}
                className="w-full rounded-lg border border-subtle bg-canvas px-3 py-2 text-sm text-ink-primary"
              >
                {camera.devices.length === 0 ? (
                  <option value="">No camera detected</option>
                ) : (
                  camera.devices.map((d) => (
                    <option key={d.deviceId} value={d.deviceId}>
                      {d.label || `Camera (${d.deviceId.slice(0, 6)})`}
                    </option>
                  ))
                )}
              </select>
            </div>

            <label className="flex items-center justify-between gap-3 pt-1 cursor-pointer">
              <span className="text-sm text-ink-secondary">Mirror local camera preview</span>
              <input
                type="checkbox"
                className="h-4 w-4 accent-indigo-500"
                checked={mirrorLocal}
                onChange={(e) => onToggleMirror(e.target.checked)}
              />
            </label>
          </>
        )}

        <div className="flex justify-end pt-2">
          <Button onClick={onClose}>Done</Button>
        </div>
      </div>
    </Modal>
  );
};
