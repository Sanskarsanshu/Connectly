import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Check,
  CheckCheck,
  MessageSquare,
  Phone,
  Search,
  Send,
  UserPlus,
  Video,
} from 'lucide-react';
import type { ChatMessageDTO } from '@connectly/shared';
import { callsApi, chatApi } from '@/lib/api';
import { getSocket } from '@/lib/socket';
import { useAuth } from '@/features/auth/useAuth';
import { useCallStore } from '@/store/useCallStore';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { EmptyState, Skeleton } from '@/components/ui/EmptyState';

function formatMessageTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatConversationDate(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export const ChatPage: React.FC = () => {
  const { userId: paramUserId } = useParams<{ userId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const typingByUserId = useCallStore((s) => s.typingByUserId);
  const setOutgoingCall = useCallStore((s) => s.setOutgoingCall);
  const addToast = useCallStore((s) => s.addToast);

  const [filterText, setFilterText] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [olderMessages, setOlderMessages] = useState<ChatMessageDTO[]>([]);
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [startingCall, setStartingCall] = useState(false);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(min-width: 640px)').matches
      : true,
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(min-width: 640px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const typingStopTimerRef = useRef<number | null>(null);
  const lastTypingEmitRef = useRef<number>(0);

  const { data: convData, isLoading: convLoading } = useQuery({
    queryKey: ['chat', 'conversations'],
    queryFn: () => chatApi.listConversations(),
  });

  const conversations = useMemo(() => convData?.conversations ?? [], [convData?.conversations]);

  // On desktop, auto-select the first conversation if none is in URL; on mobile allow list-first view
  const selectedConversation = useMemo(() => {
    if (paramUserId) {
      return conversations.find((c) => c.peer.id === paramUserId) ?? null;
    }
    return null;
  }, [conversations, paramUserId]);

  const activePeerId = selectedConversation?.peer.id ?? paramUserId ?? null;

  const {
    data: msgData,
    isLoading: msgLoading,
    error: msgError,
  } = useQuery({
    queryKey: ['chat', 'messages', activePeerId],
    queryFn: () => chatApi.listMessages(activePeerId!, { limit: 50 }),
    enabled: Boolean(activePeerId),
    retry: false,
  });

  // Reset older pagination state when switching conversations
  useEffect(() => {
    setOlderMessages([]);
    setHasOlder(Boolean(msgData?.hasMore));
  }, [activePeerId, msgData?.hasMore]);

  const combinedMessages = useMemo(() => {
    const latest = msgData?.messages ?? [];
    if (olderMessages.length === 0) return latest;
    const seen = new Set(latest.map((m) => m.id));
    return [...olderMessages.filter((m) => !seen.has(m.id)), ...latest];
  }, [olderMessages, msgData?.messages]);

  // Scroll to bottom when latest messages load or a new message arrives
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activePeerId, combinedMessages.length]);

  // Automatically mark unread messages as read while viewing an active thread
  const lastMessageId = combinedMessages[combinedMessages.length - 1]?.id;
  const unreadInActive = selectedConversation?.unreadCount ?? 0;
  useEffect(() => {
    if (!activePeerId || !user) return;
    const hasUnreadFromPeer =
      unreadInActive > 0 ||
      combinedMessages.some((m) => m.senderId === activePeerId && m.readAt === null);

    if (hasUnreadFromPeer) {
      void chatApi
        .markRead(activePeerId)
        .then(() => {
          void queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
        })
        .catch(() => {
          // Ignore silent mark-read error
        });
    }
  }, [activePeerId, unreadInActive, lastMessageId, combinedMessages, user, queryClient]);

  const emitTyping = (isTyping: boolean) => {
    if (!activePeerId) return;
    const socket = getSocket();
    if (!socket?.connected) return;
    socket.emit('chat:typing', { recipientId: activePeerId, isTyping });
  };

  const handleDraftChange = (value: string) => {
    setDraft(value);
    if (!activePeerId) return;

    const now = Date.now();
    if (value.trim().length > 0) {
      if (now - lastTypingEmitRef.current > 1800) {
        emitTyping(true);
        lastTypingEmitRef.current = now;
      }
      if (typingStopTimerRef.current !== null) {
        window.clearTimeout(typingStopTimerRef.current);
      }
      typingStopTimerRef.current = window.setTimeout(() => {
        emitTyping(false);
        typingStopTimerRef.current = null;
      }, 2500);
    } else {
      if (typingStopTimerRef.current !== null) {
        window.clearTimeout(typingStopTimerRef.current);
        typingStopTimerRef.current = null;
      }
      emitTyping(false);
    }
  };

  const handleSend = async () => {
    const trimmed = draft.trim();
    if (!activePeerId || !trimmed || sending) return;
    setSending(true);
    try {
      if (typingStopTimerRef.current !== null) {
        window.clearTimeout(typingStopTimerRef.current);
        typingStopTimerRef.current = null;
      }
      emitTyping(false);

      await chatApi.sendMessage(activePeerId, trimmed);
      setDraft('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['chat', 'messages', activePeerId] }),
        queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] }),
      ]);
    } catch (err) {
      addToast({
        title: 'Message not sent',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setSending(false);
    }
  };

  const handleLoadOlder = async () => {
    if (!activePeerId || loadingOlder || combinedMessages.length === 0) return;
    const oldest = combinedMessages[0];
    if (!oldest) return;
    setLoadingOlder(true);
    try {
      const res = await chatApi.listMessages(activePeerId, {
        before: oldest.createdAt,
        limit: 50,
      });
      setOlderMessages((prev) => [...res.messages, ...prev]);
      setHasOlder(res.hasMore);
    } catch {
      addToast({ title: 'Could not load older messages', variant: 'error' });
    } finally {
      setLoadingOlder(false);
    }
  };

  const handleCallPeer = async (callType: 'audio' | 'video') => {
    if (!activePeerId || startingCall) return;
    setStartingCall(true);
    try {
      const { call, recipientOffline } = await callsApi.create({
        scope: 'direct',
        callType,
        recipientId: activePeerId,
      });
      void queryClient.invalidateQueries({ queryKey: ['calls'] });
      if (recipientOffline) {
        addToast({
          title: 'Contact is offline',
          description: 'Recorded as a missed call attempt.',
          variant: 'warning',
        });
      } else {
        setOutgoingCall(call);
      }
    } catch (err) {
      addToast({
        title: 'Cannot start call',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setStartingCall(false);
    }
  };

  const filteredConversations = conversations.filter((c) =>
    c.peer.name.toLowerCase().includes(filterText.trim().toLowerCase()),
  );

  const isPeerTyping = Boolean(activePeerId && typingByUserId[activePeerId]);

  return (
    <div className="flex h-[calc(100vh-8rem)] md:h-[calc(100vh-4rem)] flex-col gap-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-normal tracking-tight text-ink-primary">
            Messages
          </h1>
          <p className="text-xs text-ink-secondary">
            Private direct messaging with your accepted contacts.
          </p>
        </div>
      </div>

      <div className="grid min-h-0 flex-1 overflow-hidden rounded-2xl border border-subtle bg-surface shadow-card md:grid-cols-[300px_1fr]">
        {/* Conversations list (hidden on mobile when a chat is open) */}
        <aside
          aria-label="Conversations"
          className={`flex min-h-0 flex-col border-r border-subtle bg-surface ${
            activePeerId ? 'hidden md:flex' : 'flex'
          }`}
        >
          <div className="border-b border-subtle p-3">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Filter conversations"
                placeholder="Filter contacts…"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                className="w-full rounded-lg border border-subtle bg-canvas py-2 pl-9 pr-3 text-base sm:text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent focus:outline-none"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-subtle">
            {convLoading ? (
              <div className="space-y-3 p-3">
                <Skeleton className="h-14" />
                <Skeleton className="h-14" />
              </div>
            ) : filteredConversations.length === 0 ? (
              <div className="p-6 text-center">
                <p className="text-sm text-ink-secondary">
                  {conversations.length === 0
                    ? 'No accepted contacts to chat with yet.'
                    : 'No matching contacts.'}
                </p>
                {conversations.length === 0 && (
                  <Link to="/contacts" className="mt-3 inline-block">
                    <Button size="sm">
                      <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                      Find people
                    </Button>
                  </Link>
                )}
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const isSelected = conv.peer.id === activePeerId;
                const peerTyping = Boolean(typingByUserId[conv.peer.id]);

                return (
                  <button
                    key={conv.peer.id}
                    type="button"
                    onClick={() => navigate(`/chat/${conv.peer.id}`)}
                    className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors ${
                      isSelected ? 'bg-accent/15' : 'hover:bg-elevated/60'
                    }`}
                  >
                    <Avatar
                      name={conv.peer.name}
                      avatarUrl={conv.peer.avatarUrl}
                      size="md"
                      isOnline={conv.peer.isOnline}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-ink-primary">
                          {conv.peer.name}
                        </p>
                        {conv.lastMessage && (
                          <span className="shrink-0 text-[11px] text-ink-muted">
                            {formatConversationDate(conv.lastMessage.createdAt)}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex items-center justify-between gap-2">
                        <p className="truncate text-xs text-ink-muted">
                          {peerTyping ? (
                            <span className="text-accent font-medium">Typing…</span>
                          ) : conv.lastMessage ? (
                            `${conv.lastMessage.senderId === user?.id ? 'You: ' : ''}${conv.lastMessage.body}`
                          ) : (
                            'Start a conversation'
                          )}
                        </p>
                        {conv.unreadCount > 0 && (
                          <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-accent px-1.5 text-[11px] font-semibold text-white">
                            {conv.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Active Chat Thread */}
        <section
          aria-label="Message thread"
          className={`flex min-h-0 flex-col bg-canvas/50 ${
            activePeerId ? 'flex' : 'hidden md:flex'
          }`}
        >
          {!activePeerId ? (
            <div className="flex flex-1 items-center justify-center p-6">
              <EmptyState
                icon={<MessageSquare className="h-6 w-6" aria-hidden="true" />}
                title="Select a contact to chat"
                description="Choose an accepted contact on the left to view messages or start a quick call."
              />
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <header className="flex items-center justify-between gap-3 border-b border-subtle bg-surface px-4 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="md:hidden"
                    aria-label="Back to conversations"
                    onClick={() => navigate('/chat')}
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  </Button>
                  {selectedConversation && (
                    <Avatar
                      name={selectedConversation.peer.name}
                      avatarUrl={selectedConversation.peer.avatarUrl}
                      size="sm"
                      isOnline={selectedConversation.peer.isOnline}
                    />
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink-primary">
                      {selectedConversation?.peer.name ?? 'Conversation'}
                    </p>
                    <p className="text-xs text-ink-muted">
                      {isPeerTyping ? (
                        <span className="text-accent font-medium">Typing…</span>
                      ) : selectedConversation?.peer.isOnline ? (
                        'Online (approx.)'
                      ) : (
                        'Offline'
                      )}
                    </p>
                  </div>
                </div>

                {selectedConversation && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      size="icon"
                      variant="secondary"
                      aria-label={`Audio call ${selectedConversation.peer.name}`}
                      disabled={startingCall}
                      onClick={() => void handleCallPeer('audio')}
                    >
                      <Phone className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Button
                      size="icon"
                      variant="primary"
                      aria-label={`Video call ${selectedConversation.peer.name}`}
                      disabled={startingCall}
                      onClick={() => void handleCallPeer('video')}
                    >
                      <Video className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                )}
              </header>

              {/* Messages */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {hasOlder && (
                  <div className="flex justify-center">
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={loadingOlder}
                      onClick={() => void handleLoadOlder()}
                    >
                      Load older messages
                    </Button>
                  </div>
                )}

                {msgLoading ? (
                  <div className="space-y-3">
                    <Skeleton className="h-12 w-2/3" />
                    <Skeleton className="ml-auto h-12 w-1/2" />
                  </div>
                ) : msgError ? (
                  <div
                    role="alert"
                    className="mx-auto max-w-md rounded-xl border border-rose-500/35 bg-rose-500/10 p-4 text-center text-sm text-rose-700 dark:text-rose-300"
                  >
                    {msgError instanceof Error
                      ? msgError.message
                      : 'You cannot access messages with this user.'}
                  </div>
                ) : combinedMessages.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-center">
                    <p className="text-sm text-ink-muted">
                      No messages yet. Say hello to start the conversation.
                    </p>
                  </div>
                ) : (
                  combinedMessages.map((msg) => {
                    const isMine = msg.senderId === user?.id;
                    return (
                      <div
                        key={msg.id}
                        className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[80%] sm:max-w-[70%] rounded-2xl px-4 py-2.5 text-sm shadow-sm ${
                            isMine
                              ? 'bg-accent text-white rounded-br-sm'
                              : 'bg-surface border border-subtle text-ink-primary rounded-bl-sm'
                          }`}
                        >
                          <p className="whitespace-pre-wrap break-words">{msg.body}</p>
                          <div
                            className={`mt-1 flex items-center justify-end gap-1 font-mono text-[10px] ${
                              isMine ? 'text-white/80' : 'text-ink-muted'
                            }`}
                          >
                            <span>{formatMessageTime(msg.createdAt)}</span>
                            {isMine &&
                              (msg.readAt ? (
                                <CheckCheck className="h-3 w-3" aria-label="Read" />
                              ) : (
                                <Check className="h-3 w-3" aria-label="Sent" />
                              ))}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Composer */}
              {!msgError && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSend();
                  }}
                  className="flex items-end gap-2 border-t border-subtle bg-surface p-3"
                >
                  <textarea
                    rows={1}
                    aria-label="Message input"
                    placeholder={
                      isDesktop
                        ? 'Type a message… (Enter to send, Shift+Enter for new line)'
                        : 'Type a message…'
                    }
                    value={draft}
                    maxLength={2000}
                    onChange={(e) => handleDraftChange(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void handleSend();
                      }
                    }}
                    className="max-h-32 min-h-[42px] flex-1 resize-none rounded-xl border border-subtle bg-canvas px-3.5 py-2.5 text-base sm:text-sm leading-snug text-ink-primary placeholder:text-ink-muted focus:border-accent focus:outline-none"
                  />
                  <Button
                    type="submit"
                    size="icon"
                    className="h-[42px] w-[42px] shrink-0"
                    aria-label="Send message"
                    loading={sending}
                    disabled={!draft.trim()}
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </form>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
};
