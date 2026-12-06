import type { Server } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '@connectly/shared';

export type TypedSocketServer = Server<ClientToServerEvents, ServerToClientEvents>;

let ioInstance: TypedSocketServer | null = null;

export function setSocketServer(io: TypedSocketServer | null): void {
  ioInstance = io;
}

export function getSocketServer(): TypedSocketServer | null {
  return ioInstance;
}

export function emitToUser<K extends keyof ServerToClientEvents>(
  userId: string,
  event: K,
  ...args: Parameters<ServerToClientEvents[K]>
): void {
  if (!ioInstance) return;
  ioInstance.to(`user:${userId}`).emit(event, ...args);
}

export function emitToUsers<K extends keyof ServerToClientEvents>(
  userIds: string[],
  event: K,
  ...args: Parameters<ServerToClientEvents[K]>
): void {
  if (!ioInstance || userIds.length === 0) return;
  let broadcaster = ioInstance.to(`user:${userIds[0]}`);
  for (let i = 1; i < userIds.length; i++) {
    broadcaster = broadcaster.to(`user:${userIds[i]}`);
  }
  broadcaster.emit(event, ...args);
}

export async function disconnectUserSockets(userId: string): Promise<void> {
  if (!ioInstance) return;
  const sockets = await ioInstance.in(`user:${userId}`).fetchSockets();
  for (const s of sockets) {
    s.disconnect(true);
  }
}
