import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Save } from 'lucide-react';
import { usersApi, type AuthMeResponse } from '@/lib/api';
import { AUTH_QUERY_KEY, useAuth } from '@/features/auth/useAuth';
import { useCallStore } from '@/store/useCallStore';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

export const ProfilePage: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const addToast = useCallStore((s) => s.addToast);

  const [name, setName] = useState(user?.name ?? '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl ?? '');
  const [saving, setSaving] = useState(false);

  if (!user) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { user: updated } = await usersApi.updateMe({
        name: name.trim(),
        avatarUrl: avatarUrl.trim() || null,
      });
      queryClient.setQueryData<AuthMeResponse>(AUTH_QUERY_KEY, (prev) =>
        prev ? { ...prev, user: updated } : prev,
      );
      addToast({ title: 'Profile updated', variant: 'success' });
    } catch (err) {
      addToast({
        title: 'Failed to update profile',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="font-serif text-3xl sm:text-4xl font-normal tracking-tight text-ink-primary">
          Profile
        </h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Manage your public display name and optional avatar shown to your contacts.
        </p>
      </div>

      <form
        onSubmit={(e) => void handleSave(e)}
        className="space-y-5 rounded-2xl border border-subtle bg-surface p-6 shadow-card"
      >
        <div className="flex items-center gap-4">
          <Avatar name={name || user.name} avatarUrl={avatarUrl || null} size="xl" />
          <div>
            <p className="text-base font-semibold text-ink-primary">{user.name}</p>
            <p className="text-sm text-ink-muted">{user.email}</p>
            <p className="mt-0.5 text-xs text-ink-muted">
              Member since {new Date(user.createdAt).toLocaleDateString()}
            </p>
          </div>
        </div>

        <Input
          label="Display name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          minLength={2}
          maxLength={80}
          required
        />

        <Input
          label="Avatar image URL (optional)"
          placeholder="https://example.com/your-avatar.png"
          value={avatarUrl}
          onChange={(e) => setAvatarUrl(e.target.value)}
          hint="Only https:// URLs are accepted. Leave blank to use initials."
        />

        <div className="flex justify-end">
          <Button type="submit" loading={saving}>
            <Save className="h-4 w-4" aria-hidden="true" />
            Save profile
          </Button>
        </div>
      </form>
    </div>
  );
};
