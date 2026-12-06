import React from 'react';

interface AvatarProps {
  name: string;
  avatarUrl?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  isOnline?: boolean;
}

const sizeMap = {
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-12 w-12 text-base',
  xl: 'h-16 w-16 text-xl',
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

export const Avatar: React.FC<AvatarProps> = ({
  name,
  avatarUrl,
  size = 'md',
  isOnline,
}) => {
  return (
    <div className={`relative inline-flex shrink-0 ${sizeMap[size]}`}>
      {avatarUrl ? (
        <img
          src={avatarUrl}
          alt={name}
          className="h-full w-full rounded-xl object-cover border border-subtle"
        />
      ) : (
        <div
          aria-hidden="true"
          className="flex h-full w-full items-center justify-center rounded-xl bg-gradient-to-br from-accent/25 to-accent-blue/25 border border-accent/30 font-semibold text-ink-primary"
        >
          {getInitials(name)}
        </div>
      )}
      {typeof isOnline === 'boolean' && (
        <span
          aria-label={isOnline ? 'Approximate status: Online' : 'Approximate status: Offline'}
          title={isOnline ? 'Online (approximate)' : 'Offline'}
          className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-surface ${
            isOnline ? 'bg-emerald-500' : 'bg-slate-500'
          }`}
        />
      )}
    </div>
  );
};
