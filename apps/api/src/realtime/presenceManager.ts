interface SocketConnectionMeta {
  lastHeartbeatAt: number;
}

class PresenceManager {
  private readonly connections = new Map<string, Map<string, SocketConnectionMeta>>();

  addSocket(userId: string, socketId: string): { becameOnline: boolean; count: number } {
    let userSockets = this.connections.get(userId);
    const wasOnline = Boolean(userSockets && userSockets.size > 0);
    if (!userSockets) {
      userSockets = new Map();
      this.connections.set(userId, userSockets);
    }
    userSockets.set(socketId, { lastHeartbeatAt: Date.now() });
    return { becameOnline: !wasOnline, count: userSockets.size };
  }

  removeSocket(userId: string, socketId: string): { becameOffline: boolean; count: number } {
    const userSockets = this.connections.get(userId);
    if (!userSockets) {
      return { becameOffline: false, count: 0 };
    }
    userSockets.delete(socketId);
    const count = userSockets.size;
    if (count === 0) {
      this.connections.delete(userId);
      return { becameOffline: true, count: 0 };
    }
    return { becameOffline: false, count };
  }

  recordHeartbeat(userId: string, socketId: string): void {
    const userSockets = this.connections.get(userId);
    if (userSockets?.has(socketId)) {
      userSockets.set(socketId, { lastHeartbeatAt: Date.now() });
    }
  }

  isOnline(userId: string): boolean {
    const userSockets = this.connections.get(userId);
    return Boolean(userSockets && userSockets.size > 0);
  }

  getSocketCount(userId: string): number {
    return this.connections.get(userId)?.size ?? 0;
  }

  clearAll(): void {
    this.connections.clear();
  }
}

export const presenceManager = new PresenceManager();
