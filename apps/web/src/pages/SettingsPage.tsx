import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  LogOut,
  Moon,
  Shield,
  Sun,
  Trash2,
} from 'lucide-react';
import { authApi, usersApi, type AuthMeResponse } from '@/lib/api';
import { disconnectSocket, getSocket } from '@/lib/socket';
import { AUTH_QUERY_KEY, useAuth } from '@/features/auth/useAuth';
import { useBrowserNotifications } from '@/hooks/useBrowserNotifications';
import { useCallStore } from '@/store/useCallStore';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';

export const SettingsPage: React.FC = () => {
  const { user, setAuthData } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const theme = useCallStore((s) => s.theme);
  const setTheme = useCallStore((s) => s.setTheme);
  const addToast = useCallStore((s) => s.addToast);
  const { isSupported: notifSupported, permission, requestPermission } =
    useBrowserNotifications();

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  if (!user) return null;

  const updateSettings = async (patch: Parameters<typeof usersApi.updateMe>[0]) => {
    try {
      const { user: updated } = await usersApi.updateMe(patch);
      queryClient.setQueryData<AuthMeResponse>(AUTH_QUERY_KEY, (prev) =>
        prev ? { ...prev, user: updated } : prev,
      );
      if (patch.privacySettings?.showOnlineStatus !== undefined) {
        getSocket()?.emit('presence:set-visibility', {
          showOnlineStatus: patch.privacySettings.showOnlineStatus,
        });
      }
      addToast({ title: 'Preferences saved', variant: 'success' });
    } catch (err) {
      addToast({
        title: 'Failed to update settings',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    }
  };

  const handleToggleBrowserNotifications = async () => {
    if (user.notificationSettings.browserEnabled) {
      await updateSettings({ notificationSettings: { browserEnabled: false } });
      return;
    }
    const granted = await requestPermission();
    if (!granted) {
      addToast({
        title: 'Browser notification permission not granted',
        description: 'Allow notifications in your browser site settings to enable desktop alerts.',
        variant: 'warning',
      });
      return;
    }
    await updateSettings({ notificationSettings: { browserEnabled: true } });
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await authApi.logout();
    } finally {
      disconnectSocket();
      setAuthData(null);
      queryClient.clear();
      navigate('/login', { replace: true });
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeleting(true);
    try {
      await usersApi.deleteMe({ password: deletePassword });
      disconnectSocket();
      setAuthData(null);
      queryClient.clear();
      navigate('/login', { replace: true });
    } catch (err) {
      addToast({
        title: 'Could not delete account',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="flex h-[calc(100dvh-8.5rem)] md:h-[calc(100dvh-4rem)] max-w-2xl flex-col gap-5">
      <div className="shrink-0">
        <h1 className="font-serif text-3xl sm:text-4xl font-normal tracking-tight text-ink-primary">
          Settings
        </h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Configure privacy, notifications, appearance, and account security.
        </p>
      </div>

      <div
        aria-label="Settings options"
        className="connectly-scroll min-h-0 flex-1 space-y-5 overflow-y-auto pr-1 pb-2"
      >
        {/* Appearance */}
      <section className="rounded-2xl border border-subtle bg-surface p-5 shadow-card space-y-3">
        <h2 className="text-sm font-semibold text-ink-primary">Appearance</h2>
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-ink-primary">Theme</p>
            <p className="text-xs text-ink-muted">Switch between dark and light interface</p>
          </div>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant={theme === 'dark' ? 'primary' : 'secondary'}
              onClick={() => setTheme('dark')}
            >
              <Moon className="h-3.5 w-3.5" aria-hidden="true" />
              Dark
            </Button>
            <Button
              size="sm"
              variant={theme === 'light' ? 'primary' : 'secondary'}
              onClick={() => setTheme('light')}
            >
              <Sun className="h-3.5 w-3.5" aria-hidden="true" />
              Light
            </Button>
          </div>
        </div>
      </section>

      {/* Privacy */}
      <section className="rounded-2xl border border-subtle bg-surface p-5 shadow-card space-y-4">
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-accent" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-ink-primary">Privacy</h2>
        </div>

        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <p className="text-sm font-medium text-ink-primary">Share online status</p>
            <p className="text-xs text-ink-muted">
              Allow accepted contacts to see when you have an active session open
            </p>
          </div>
          <input
            type="checkbox"
            className="h-4 w-4 accent-accent"
            checked={user.privacySettings.showOnlineStatus}
            onChange={(e) =>
              void updateSettings({
                privacySettings: { showOnlineStatus: e.target.checked },
              })
            }
          />
        </label>

        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <p className="text-sm font-medium text-ink-primary">Discoverable by display name</p>
            <p className="text-xs text-ink-muted">
              When disabled, people can only find you by entering your exact email address
            </p>
          </div>
          <input
            type="checkbox"
            className="h-4 w-4 accent-accent"
            checked={user.privacySettings.searchableByName}
            onChange={(e) =>
              void updateSettings({
                privacySettings: { searchableByName: e.target.checked },
              })
            }
          />
        </label>
      </section>

      {/* Notifications */}
      <section className="rounded-2xl border border-subtle bg-surface p-5 shadow-card space-y-4">
        <div className="flex items-center gap-2">
          <Bell className="h-4 w-4 text-accent" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-ink-primary">Notifications</h2>
        </div>

        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <p className="text-sm font-medium text-ink-primary">In-app alerts</p>
            <p className="text-xs text-ink-muted">Show toast notifications for requests and calls</p>
          </div>
          <input
            type="checkbox"
            className="h-4 w-4 accent-accent"
            checked={user.notificationSettings.inAppEnabled}
            onChange={(e) =>
              void updateSettings({
                notificationSettings: { inAppEnabled: e.target.checked },
              })
            }
          />
        </label>

        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-ink-primary">Browser notifications</p>
            <p className="text-xs text-ink-muted">
              {notifSupported
                ? `Browser permission status: ${permission}`
                : 'Not supported in this browser'}
            </p>
          </div>
          <Button
            size="sm"
            variant={user.notificationSettings.browserEnabled ? 'primary' : 'secondary'}
            disabled={!notifSupported}
            onClick={() => void handleToggleBrowserNotifications()}
          >
            {user.notificationSettings.browserEnabled ? 'Enabled' : 'Enable'}
          </Button>
        </div>
      </section>

      {/* Privacy & Data Notice */}
      <section className="rounded-2xl border border-subtle bg-surface p-5 shadow-card space-y-2">
        <h2 className="text-sm font-semibold text-ink-primary">Privacy &amp; Data Notice</h2>
        <p className="text-xs leading-relaxed text-ink-secondary">
          Connectly does not record, store, or transcribe call audio, video, or screen shares.
          Camera and microphone permissions are requested only after you initiate or accept a call.
          Call metadata (participants, start/end timestamps, duration, and status) is retained for
          call history and automatically expires per server retention settings. Deleting your account
          anonymizes your profile, revokes all active sessions, and removes your contact list.
        </p>
      </section>

      {/* Session & Account Danger Zone */}
      <section className="rounded-2xl border border-subtle bg-surface p-5 shadow-card flex flex-wrap items-center justify-between gap-3">
        <Button variant="secondary" loading={signingOut} onClick={() => void handleSignOut()}>
          <LogOut className="h-4 w-4" aria-hidden="true" />
          Sign out
        </Button>

        <Button variant="danger" onClick={() => setDeleteOpen(true)}>
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          Delete account
        </Button>
      </section>
      </div>

      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete your account?"
        description="This action permanently anonymizes your profile, revokes all sessions, and removes your contacts. Enter your current password to confirm."
      >
        <form onSubmit={(e) => void handleDeleteAccount(e)} className="space-y-4">
          <Input
            label="Current password"
            type="password"
            value={deletePassword}
            onChange={(e) => setDeletePassword(e.target.value)}
            required
          />
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setDeleteOpen(false)} disabled={deleting}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={deleting}>
              Permanently delete
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
