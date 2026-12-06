import React from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  AlertTriangle,
  History,
  Home,
  MessageSquare,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  User,
  Users,
  Video,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { chatApi, contactsApi } from '@/lib/api';
import { useAuth } from '@/features/auth/useAuth';
import { useRealtimeBridge } from '@/features/presence/useRealtimeBridge';
import { IncomingCallModal } from '@/features/calls/IncomingCallModal';
import { OutgoingCallBanner } from '@/features/calls/OutgoingCallBanner';
import { Avatar } from '@/components/ui/Avatar';
import { useCallStore } from '@/store/useCallStore';

export const AppShell: React.FC = () => {
  const { user, capabilities } = useAuth();
  const socketConnected = useCallStore((s) => s.socketConnected);
  const theme = useCallStore((s) => s.theme);
  const setTheme = useCallStore((s) => s.setTheme);

  useRealtimeBridge();

  const { data: requestsData } = useQuery({
    queryKey: ['contacts', 'requests'],
    queryFn: () => contactsApi.listRequests(),
    enabled: Boolean(user),
  });

  const { data: chatData } = useQuery({
    queryKey: ['chat', 'conversations'],
    queryFn: () => chatApi.listConversations(),
    enabled: Boolean(user),
  });

  const pendingIncomingCount = requestsData?.incoming.length ?? 0;
  const totalUnreadMessages = chatData?.totalUnread ?? 0;

  const navItems = [
    { to: '/', label: 'Home', icon: Home, end: true },
    {
      to: '/contacts',
      label: 'Contacts',
      icon: Users,
      badge: pendingIncomingCount > 0 ? pendingIncomingCount : undefined,
    },
    {
      to: '/chat',
      label: 'Chat',
      icon: MessageSquare,
      badge: totalUnreadMessages > 0 ? totalUnreadMessages : undefined,
    },
    { to: '/calls', label: 'Calls', icon: History },
    { to: '/profile', label: 'Profile', icon: User },
    { to: '/settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="min-h-screen overflow-x-hidden bg-canvas connectly-ambient text-ink-primary flex flex-col md:flex-row">
      {/* Desktop sidebar */}
      <aside className="hidden md:sticky md:top-0 md:flex md:h-screen md:w-64 md:shrink-0 md:flex-col md:border-r md:border-subtle md:bg-surface/85 md:backdrop-blur-md md:px-4 md:py-5">
        <div className="flex items-center justify-between px-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_8px_18px_-6px_rgba(46,125,91,0.55)]">
              <Video className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <span className="font-serif text-lg font-semibold tracking-tight text-ink-primary">
                Connectly
              </span>
              <p className="text-[11px] text-ink-muted flex items-center gap-1">
                <ShieldCheck className="h-3 w-3 text-accent" aria-hidden="true" />
                Private workspace
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
            className="rounded-lg border border-subtle bg-canvas/80 p-1.5 text-ink-secondary hover:bg-elevated hover:text-ink-primary transition-colors"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        <nav aria-label="Main navigation" className="mt-7 flex-1 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-accent-tint text-[#256b4c] dark:text-[#a6dfc1] border border-accent/25 shadow-sm'
                      : 'text-ink-secondary hover:bg-elevated hover:text-ink-primary border border-transparent'
                  }`
                }
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {item.label}
                </span>
                {item.badge !== undefined && (
                  <span className="rounded-full bg-accent px-2 py-0.5 font-mono text-[11px] font-medium text-white">
                    {item.badge}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="mt-auto space-y-3 border-t border-subtle pt-4">
          <div className="flex items-center gap-2 px-2 text-xs text-ink-muted">
            <span
              className={`h-2 w-2 rounded-full ${
                socketConnected ? 'bg-accent' : 'bg-amber-500'
              }`}
              aria-hidden="true"
            />
            <span>{socketConnected ? 'Realtime connected' : 'Signaling reconnecting…'}</span>
          </div>
          {user && (
            <div className="flex items-center gap-3 rounded-xl bg-elevated/80 p-2.5 border border-subtle">
              <Avatar
                name={user.name}
                avatarUrl={user.avatarUrl}
                size="sm"
                isOnline={user.privacySettings.showOnlineStatus && socketConnected}
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-ink-primary">{user.name}</p>
                <p className="truncate text-xs text-ink-muted">{user.email}</p>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col pb-20 md:pb-0">
        {!capabilities.mediaConfigured && (
          <div
            role="status"
            className="flex items-center justify-center gap-2 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-800 dark:text-amber-300"
          >
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              <strong>Development mode (media unconfigured):</strong> Configure your LiveKit server
              URL, API key, and API secret in <code>apps/api/.env</code> for live audio/video.
            </span>
          </div>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>

      {/* Mobile bottom navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around border-t border-subtle bg-surface/95 backdrop-blur-md px-2 py-2 md:hidden"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `relative flex flex-col items-center gap-0.5 rounded-lg px-3 py-1.5 text-[11px] font-medium ${
                  isActive ? 'text-accent' : 'text-ink-secondary'
                }`
              }
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span>{item.label}</span>
              {item.badge !== undefined && (
                <span className="absolute right-1.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-white">
                  {item.badge}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      <IncomingCallModal />
      <OutgoingCallBanner />
    </div>
  );
};
