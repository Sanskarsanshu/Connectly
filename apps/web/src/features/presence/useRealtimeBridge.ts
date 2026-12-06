import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import type { CallDTO, ChatMessageDTO, PublicUser } from '@connectly/shared';
import { callsApi } from '@/lib/api';
import { connectSocket, disconnectSocket } from '@/lib/socket';
import { useBrowserNotifications } from '@/hooks/useBrowserNotifications';
import { useCallStore } from '@/store/useCallStore';
import { useAuth } from '@/features/auth/useAuth';

export function useRealtimeBridge() {
  const { user, isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { showNotification } = useBrowserNotifications();

  useEffect(() => {
    if (!isAuthenticated || !user) {
      disconnectSocket();
      useCallStore.getState().setSocketConnected(false);
      useCallStore.getState().clearCallOverlays();
      return;
    }

    const socket = connectSocket();

    // Restore any active/ringing call on page reload
    void callsApi
      .getActive()
      .then(({ call }) => {
        if (!call) return;
        const store = useCallStore.getState();
        if (call.status === 'ringing') {
          if (call.createdBy === user.id) {
            if (call.scope === 'direct') {
              store.setOutgoingCall(call);
            }
          } else {
            const hostPart = call.participants.find((p) => p.userId === call.createdBy);
            if (hostPart) {
              store.setIncomingCall({ call, caller: hostPart.user });
            }
          }
        }
      })
      .catch(() => {
        // Ignore silent recovery error
      });

    const onConnect = () => {
      useCallStore.getState().setSocketConnected(true);
    };

    const onDisconnect = () => {
      useCallStore.getState().setSocketConnected(false);
    };

    const onPresenceUpdate = () => {
      void queryClient.invalidateQueries({ queryKey: ['contacts'] });
    };

    const onContactRequest = () => {
      void queryClient.invalidateQueries({ queryKey: ['contacts', 'requests'] });
      void queryClient.invalidateQueries({ queryKey: ['users', 'search'] });
    };

    const onContactUpdated = () => {
      void queryClient.invalidateQueries({ queryKey: ['contacts'] });
      void queryClient.invalidateQueries({ queryKey: ['contacts', 'requests'] });
      void queryClient.invalidateQueries({ queryKey: ['contacts', 'blocked'] });
      void queryClient.invalidateQueries({ queryKey: ['users', 'search'] });
    };

    const onCallIncoming = ({ call, caller }: { call: CallDTO; caller: PublicUser }) => {
      const store = useCallStore.getState();
      if (user.notificationSettings.inAppEnabled) {
        store.setIncomingCall({ call, caller });
      } else {
        store.setIncomingCall({ call, caller });
      }
      if (user.notificationSettings.browserEnabled) {
        showNotification(
          `Incoming ${call.callType} call`,
          `${caller.name} is calling you on Connectly`,
        );
      }
    };

    const onCallAccepted = ({ call }: { callId: string; userId: string; call: CallDTO }) => {
      const store = useCallStore.getState();
      if (store.outgoingCall?.id === call.id) {
        store.setOutgoingCall(null);
        navigate(`/call/${call.id}`);
      }
      void queryClient.invalidateQueries({ queryKey: ['calls', 'detail', call.id] });
    };

    const onCallDeclined = ({ call }: { callId: string; userId: string; call: CallDTO }) => {
      const store = useCallStore.getState();
      if (store.outgoingCall?.id === call.id && call.scope === 'direct') {
        store.setOutgoingCall(null);
        store.addToast({
          title: 'Call declined',
          description: 'The recipient declined your call.',
          variant: 'warning',
        });
      }
      if (store.incomingCall?.call.id === call.id) {
        store.setIncomingCall(null);
      }
      void queryClient.invalidateQueries({ queryKey: ['calls'] });
    };

    const onCallCancelled = ({ call }: { callId: string; cancelledBy: string; call: CallDTO }) => {
      const store = useCallStore.getState();
      if (store.incomingCall?.call.id === call.id) {
        store.setIncomingCall(null);
        store.addToast({
          title: 'Call cancelled',
          description: 'The caller cancelled the call.',
          variant: 'info',
        });
      }
      if (store.outgoingCall?.id === call.id) {
        store.setOutgoingCall(null);
      }
      void queryClient.invalidateQueries({ queryKey: ['calls'] });
    };

    const onCallEnded = ({ call, reason }: { callId: string; reason: string; call: CallDTO }) => {
      const store = useCallStore.getState();
      if (store.incomingCall?.call.id === call.id) {
        store.setIncomingCall(null);
      }
      if (store.outgoingCall?.id === call.id) {
        store.setOutgoingCall(null);
        if (reason === 'ring_timeout') {
          store.addToast({
            title: 'No answer',
            description: 'The recipient did not answer in time.',
            variant: 'warning',
          });
        }
      }
      void queryClient.invalidateQueries({ queryKey: ['calls'] });
    };

    const onCallParticipantChange = ({ call }: { callId: string; call: CallDTO }) => {
      void queryClient.invalidateQueries({ queryKey: ['calls', 'detail', call.id] });
    };

    const onNotification = (notif: { title: string; body: string }) => {
      if (user.notificationSettings.inAppEnabled) {
        useCallStore.getState().addToast({
          title: notif.title,
          description: notif.body,
          variant: 'info',
        });
      }
      if (user.notificationSettings.browserEnabled) {
        showNotification(notif.title, notif.body);
      }
    };

    const onChatMessage = ({ message }: { message: ChatMessageDTO; sender: PublicUser }) => {
      const peerId = message.senderId === user.id ? message.recipientId : message.senderId;
      useCallStore.getState().setUserTyping(message.senderId, false);
      void queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
      void queryClient.invalidateQueries({ queryKey: ['chat', 'messages', peerId] });
    };

    const onChatRead = ({ readerId, peerId }: { readerId: string; peerId: string }) => {
      const otherId = readerId === user.id ? peerId : readerId;
      void queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
      void queryClient.invalidateQueries({ queryKey: ['chat', 'messages', otherId] });
    };

    const onChatTyping = ({ userId: typingUserId, isTyping }: { userId: string; isTyping: boolean }) => {
      useCallStore.getState().setUserTyping(typingUserId, isTyping);
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('presence:update', onPresenceUpdate);
    socket.on('contact:request', onContactRequest);
    socket.on('contact:updated', onContactUpdated);
    socket.on('call:incoming', onCallIncoming);
    socket.on('call:accepted', onCallAccepted);
    socket.on('call:declined', onCallDeclined);
    socket.on('call:cancelled', onCallCancelled);
    socket.on('call:ended', onCallEnded);
    socket.on('call:participant-joined', onCallParticipantChange);
    socket.on('call:participant-left', onCallParticipantChange);
    socket.on('notification:new', onNotification);
    socket.on('chat:message', onChatMessage);
    socket.on('chat:read', onChatRead);
    socket.on('chat:typing', onChatTyping);

    const heartbeat = window.setInterval(() => {
      if (socket.connected) {
        socket.emit('presence:heartbeat');
      }
    }, 20_000);

    return () => {
      window.clearInterval(heartbeat);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('presence:update', onPresenceUpdate);
      socket.off('contact:request', onContactRequest);
      socket.off('contact:updated', onContactUpdated);
      socket.off('call:incoming', onCallIncoming);
      socket.off('call:accepted', onCallAccepted);
      socket.off('call:declined', onCallDeclined);
      socket.off('call:cancelled', onCallCancelled);
      socket.off('call:ended', onCallEnded);
      socket.off('call:participant-joined', onCallParticipantChange);
      socket.off('call:participant-left', onCallParticipantChange);
      socket.off('notification:new', onNotification);
      socket.off('chat:message', onChatMessage);
      socket.off('chat:read', onChatRead);
      socket.off('chat:typing', onChatTyping);
    };
  }, [isAuthenticated, user, queryClient, navigate, showNotification]);
}
