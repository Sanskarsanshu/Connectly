import { beforeAll, afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { io as ioClient, type Socket } from 'socket.io-client';
import type { AddressInfo } from 'node:net';
import { createHttpServer } from '../server.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { stopAllCallTimers } from '../modules/calls/callService.js';
import { presenceManager } from '../realtime/presenceManager.js';
import { env } from '../config/env.js';

let mongod: MongoMemoryServer;
let httpServer: ReturnType<typeof createHttpServer>['server'];
let ioServer: ReturnType<typeof createHttpServer>['io'];
let baseUrl: string;

interface TestClient {
  agent: ReturnType<typeof request.agent>;
  csrfToken: string;
  userId: string;
  cookieHeader: string;
}

async function createAuthedClient(name: string, email: string, password = 'Password123'): Promise<TestClient> {
  const agent = request.agent(httpServer);
  const csrfRes = await agent.get('/api/v1/auth/csrf');
  const csrfToken = csrfRes.body.data.csrfToken as string;

  const regRes = await agent
    .post('/api/v1/auth/register')
    .set('X-CSRF-Token', csrfToken)
    .send({
      name,
      email,
      password,
      confirmPassword: password,
    });

  expect(regRes.status).toBe(201);
  const setCookies = regRes.headers['set-cookie'] as unknown as string[] | undefined;
  const cookieHeader = (setCookies ?? []).map((c) => c.split(';')[0]).join('; ');

  return {
    agent,
    csrfToken: regRes.body.data.csrfToken as string,
    userId: regRes.body.data.user.id as string,
    cookieHeader,
  };
}

async function connectTestSocket(cookieHeader: string): Promise<Socket> {
  const socket = ioClient(baseUrl, {
    extraHeaders: { cookie: cookieHeader },
    transports: ['websocket'],
  });
  await new Promise<void>((resolve, reject) => {
    socket.on('connect', () => resolve());
    socket.on('connect_error', (err) => reject(err));
  });
  return socket;
}

describe('Connectly API integration & security', () => {
  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await connectDatabase(mongod.getUri('connectly_test'));
    const srv = createHttpServer();
    httpServer = srv.server;
    ioServer = srv.io;
    await new Promise<void>((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = httpServer.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  }, 60_000);

  afterAll(async () => {
    stopAllCallTimers();
    ioServer.close();
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    await disconnectDatabase();
    if (mongod) await mongod.stop();
  });

  beforeEach(async () => {
    presenceManager.clearAll();
    const collections = await mongoose.connection.db!.collections();
    for (const col of collections) {
      await col.deleteMany({});
    }
  });

  it('registers, logs in, refreshes session with rotation, and logs out without exposing passwordHash', async () => {
    const alice = await createAuthedClient('Alice', 'alice@test.local');

    const meRes = await alice.agent.get('/api/v1/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe('alice@test.local');
    expect(meRes.body.data.user.passwordHash).toBeUndefined();

    // CSRF rejection without header
    const badRefresh = await alice.agent.post('/api/v1/auth/refresh');
    expect(badRefresh.status).toBe(403);

    // Valid refresh
    const refreshRes = await alice.agent
      .post('/api/v1/auth/refresh')
      .set('X-CSRF-Token', alice.csrfToken);
    expect(refreshRes.status).toBe(200);
    const nextCsrf = refreshRes.body.data.csrfToken as string;

    // Logout
    const logoutRes = await alice.agent
      .post('/api/v1/auth/logout')
      .set('X-CSRF-Token', nextCsrf);
    expect(logoutRes.status).toBe(200);

    const afterLogout = await alice.agent.get('/api/v1/auth/me');
    expect(afterLogout.status).toBe(401);

    // Anti-enumeration login check
    const wrongLogin = await alice.agent
      .post('/api/v1/auth/login')
      .set('X-CSRF-Token', logoutRes.body.data.csrfToken as string)
      .send({ email: 'nobody@test.local', password: 'Password123' });
    expect(wrongLogin.status).toBe(401);
    expect(wrongLogin.body.error.message).toBe('Invalid email or password');
  });

  it('enforces contact search, request lifecycle, and block/unblock permissions', async () => {
    const alice = await createAuthedClient('Alice Mercer', 'alice@test.local');
    const bob = await createAuthedClient('Bob Sterling', 'bob@test.local');

    // Search
    const searchRes = await alice.agent.get('/api/v1/users/search?q=Bob');
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data.users).toHaveLength(1);
    expect(searchRes.body.data.users[0].relationshipState).toBe('none');

    // Self-request rejected
    const selfReq = await alice.agent
      .post('/api/v1/contacts/requests')
      .set('X-CSRF-Token', alice.csrfToken)
      .send({ recipientId: alice.userId });
    expect(selfReq.status).toBe(400);

    // Send request
    const reqRes = await alice.agent
      .post('/api/v1/contacts/requests')
      .set('X-CSRF-Token', alice.csrfToken)
      .send({ recipientId: bob.userId });
    expect(reqRes.status).toBe(201);
    const requestId = reqRes.body.data.request.id as string;

    // Duplicate request rejected
    const dupRes = await alice.agent
      .post('/api/v1/contacts/requests')
      .set('X-CSRF-Token', alice.csrfToken)
      .send({ recipientId: bob.userId });
    expect(dupRes.status).toBe(409);

    // Requester cannot accept own request
    const forbiddenAccept = await alice.agent
      .patch(`/api/v1/contacts/requests/${requestId}`)
      .set('X-CSRF-Token', alice.csrfToken)
      .send({ action: 'accept' });
    expect(forbiddenAccept.status).toBe(403);

    // Bob accepts
    const acceptRes = await bob.agent
      .patch(`/api/v1/contacts/requests/${requestId}`)
      .set('X-CSRF-Token', bob.csrfToken)
      .send({ action: 'accept' });
    expect(acceptRes.status).toBe(200);

    // Alice blocks Bob
    const blockRes = await alice.agent
      .post(`/api/v1/blocks/${bob.userId}`)
      .set('X-CSRF-Token', alice.csrfToken);
    expect(blockRes.status).toBe(200);

    // Bob cannot unblock Alice's block
    const bobUnblock = await bob.agent
      .delete(`/api/v1/blocks/${alice.userId}`)
      .set('X-CSRF-Token', bob.csrfToken);
    expect(bobUnblock.status).toBe(403);

    // Blocked user cannot send request
    const blockedReq = await bob.agent
      .post('/api/v1/contacts/requests')
      .set('X-CSRF-Token', bob.csrfToken)
      .send({ recipientId: alice.userId });
    expect(blockedReq.status).toBe(403);
  });

  it('prevents non-contacts, blocked users, and unauthorized users from calling or reading calls', async () => {
    const alice = await createAuthedClient('Alice', 'alice@test.local');
    const bob = await createAuthedClient('Bob', 'bob@test.local');
    const eve = await createAuthedClient('Eve', 'eve@test.local');

    // Non-contact cannot initiate call
    const nonContactCall = await alice.agent
      .post('/api/v1/calls')
      .set('X-CSRF-Token', alice.csrfToken)
      .send({ scope: 'direct', callType: 'audio', recipientId: bob.userId });
    expect(nonContactCall.status).toBe(403);

    // Connect Alice & Bob
    const reqRes = await alice.agent
      .post('/api/v1/contacts/requests')
      .set('X-CSRF-Token', alice.csrfToken)
      .send({ recipientId: bob.userId });
    await bob.agent
      .patch(`/api/v1/contacts/requests/${reqRes.body.data.request.id}`)
      .set('X-CSRF-Token', bob.csrfToken)
      .send({ action: 'accept' });

    // Connect sockets so Bob is online
    const sockA = await connectTestSocket(alice.cookieHeader);
    const sockB = await connectTestSocket(bob.cookieHeader);

    // Audio call succeeds
    const callRes = await alice.agent
      .post('/api/v1/calls')
      .set('X-CSRF-Token', alice.csrfToken)
      .send({ scope: 'direct', callType: 'audio', recipientId: bob.userId });
    expect(callRes.status).toBe(201);
    expect(callRes.body.data.recipientOffline).toBe(false);
    const callId = callRes.body.data.call.id as string;

    // Eve (unauthorized) cannot read call, accept call, or request LiveKit token
    expect((await eve.agent.get(`/api/v1/calls/${callId}`)).status).toBe(403);
    expect(
      (
        await eve.agent
          .post(`/api/v1/calls/${callId}/accept`)
          .set('X-CSRF-Token', eve.csrfToken)
      ).status,
    ).toBe(403);
    expect(
      (
        await eve.agent
          .post(`/api/v1/calls/${callId}/token`)
          .set('X-CSRF-Token', eve.csrfToken)
      ).status,
    ).toBe(403);

    // Honest 503 when LiveKit is unconfigured
    const unconfiguredToken = await alice.agent
      .post(`/api/v1/calls/${callId}/token`)
      .set('X-CSRF-Token', alice.csrfToken);
    expect(unconfiguredToken.status).toBe(503);
    expect(unconfiguredToken.body.error.code).toBe('MEDIA_NOT_CONFIGURED');

    // When LiveKit credentials ARE configured, server issues valid participant token with server-derived identity
    const prevUrl = env.LIVEKIT_URL;
    const prevKey = env.LIVEKIT_API_KEY;
    const prevSec = env.LIVEKIT_API_SECRET;
    const prevCfg = env.isLiveKitConfigured;
    env.LIVEKIT_URL = 'wss://test.livekit.cloud';
    env.LIVEKIT_API_KEY = 'devkey_test_12345';
    env.LIVEKIT_API_SECRET = 'secret_test_12345678901234567890123456';
    env.isLiveKitConfigured = true;

    try {
      const tokenRes = await alice.agent
        .post(`/api/v1/calls/${callId}/token`)
        .set('X-CSRF-Token', alice.csrfToken);
      expect(tokenRes.status).toBe(200);
      expect(tokenRes.body.data.token).toBeTypeOf('string');
      expect(tokenRes.body.data.roomName).toBe(callRes.body.data.call.roomName);
    } finally {
      env.LIVEKIT_URL = prevUrl;
      env.LIVEKIT_API_KEY = prevKey;
      env.LIVEKIT_API_SECRET = prevSec;
      env.isLiveKitConfigured = prevCfg;
    }

    // Bob accepts, then leaves -> call completes with history
    const acceptRes = await bob.agent
      .post(`/api/v1/calls/${callId}/accept`)
      .set('X-CSRF-Token', bob.csrfToken);
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.data.call.status).toBe('active');

    const leaveRes = await bob.agent
      .post(`/api/v1/calls/${callId}/leave`)
      .set('X-CSRF-Token', bob.csrfToken);
    expect(leaveRes.status).toBe(200);
    expect(leaveRes.body.data.call.status).toBe('completed');

    // Eve's call history does not contain Alice/Bob's call
    const eveHistory = await eve.agent.get('/api/v1/calls');
    expect(eveHistory.body.data.calls).toHaveLength(0);

    const aliceHistory = await alice.agent.get('/api/v1/calls');
    expect(aliceHistory.body.data.calls).toHaveLength(1);

    sockA.disconnect();
    sockB.disconnect();
  });

  it('enforces group call invitation permissions, host-only end, and multi-tab presence', async () => {
    const alice = await createAuthedClient('Alice', 'alice@test.local');
    const bob = await createAuthedClient('Bob', 'bob@test.local');
    const charlie = await createAuthedClient('Charlie', 'charlie@test.local');

    // Connect Alice <-> Bob
    const r1 = await alice.agent
      .post('/api/v1/contacts/requests')
      .set('X-CSRF-Token', alice.csrfToken)
      .send({ recipientId: bob.userId });
    await bob.agent
      .patch(`/api/v1/contacts/requests/${r1.body.data.request.id}`)
      .set('X-CSRF-Token', bob.csrfToken)
      .send({ action: 'accept' });

    // Multi-tab presence: Alice opens 2 sockets, closes 1 -> still online
    const sockA1 = await connectTestSocket(alice.cookieHeader);
    const sockA2 = await connectTestSocket(alice.cookieHeader);
    expect(presenceManager.isOnline(alice.userId)).toBe(true);
    expect(presenceManager.getSocketCount(alice.userId)).toBe(2);

    sockA1.disconnect();
    await new Promise((r) => setTimeout(r, 80));
    expect(presenceManager.isOnline(alice.userId)).toBe(true);

    // Group call with non-contact Charlie fails
    const badGroup = await alice.agent
      .post('/api/v1/calls')
      .set('X-CSRF-Token', alice.csrfToken)
      .send({
        scope: 'group',
        callType: 'video',
        participantIds: [bob.userId, charlie.userId],
      });
    expect(badGroup.status).toBe(403);

    // Group call with Bob succeeds
    const goodGroup = await alice.agent
      .post('/api/v1/calls')
      .set('X-CSRF-Token', alice.csrfToken)
      .send({
        scope: 'group',
        callType: 'video',
        title: 'Sync Room',
        participantIds: [bob.userId],
      });
    expect(goodGroup.status).toBe(201);
    const groupCallId = goodGroup.body.data.call.id as string;

    // Non-host Bob cannot end group call for everyone
    await bob.agent
      .post(`/api/v1/calls/${groupCallId}/accept`)
      .set('X-CSRF-Token', bob.csrfToken);

    const nonHostEnd = await bob.agent
      .post(`/api/v1/calls/${groupCallId}/end`)
      .set('X-CSRF-Token', bob.csrfToken);
    expect(nonHostEnd.status).toBe(403);

    // Host Alice CAN end group call for everyone
    const hostEnd = await alice.agent
      .post(`/api/v1/calls/${groupCallId}/end`)
      .set('X-CSRF-Token', alice.csrfToken);
    expect(hostEnd.status).toBe(200);
    expect(hostEnd.body.data.call.status).toBe('completed');

    sockA2.disconnect();
  });

  it('enforces contact-only chat, delivers realtime messages & read receipts, and blocks chat after block', async () => {
    const alice = await createAuthedClient('Alice', 'alice@test.local');
    const bob = await createAuthedClient('Bob', 'bob@test.local');

    // Non-contacts cannot send or read chat messages
    const unauthSend = await alice.agent
      .post(`/api/v1/chat/${bob.userId}/messages`)
      .set('X-CSRF-Token', alice.csrfToken)
      .send({ body: 'Hi Bob' });
    expect(unauthSend.status).toBe(403);

    const unauthList = await alice.agent.get(`/api/v1/chat/${bob.userId}/messages`);
    expect(unauthList.status).toBe(403);

    // Connect Alice <-> Bob
    const reqRes = await alice.agent
      .post('/api/v1/contacts/requests')
      .set('X-CSRF-Token', alice.csrfToken)
      .send({ recipientId: bob.userId });
    await bob.agent
      .patch(`/api/v1/contacts/requests/${reqRes.body.data.request.id}`)
      .set('X-CSRF-Token', bob.csrfToken)
      .send({ action: 'accept' });

    const sockB = await connectTestSocket(bob.cookieHeader);
    const incomingPromise = new Promise<{ message: { body: string; senderId: string } }>(
      (resolve) => {
        sockB.once('chat:message', (payload) => resolve(payload));
      },
    );

    const sendRes = await alice.agent
      .post(`/api/v1/chat/${bob.userId}/messages`)
      .set('X-CSRF-Token', alice.csrfToken)
      .send({ body: 'Hello Bob!' });
    expect(sendRes.status).toBe(201);
    expect(sendRes.body.data.message.body).toBe('Hello Bob!');

    const received = await incomingPromise;
    expect(received.message.body).toBe('Hello Bob!');
    expect(received.message.senderId).toBe(alice.userId);

    // Bob sees 1 unread in conversations, reads thread, unread clears
    const convBefore = await bob.agent.get('/api/v1/chat/conversations');
    expect(convBefore.status).toBe(200);
    expect(convBefore.body.data.totalUnread).toBe(1);

    const readRes = await bob.agent
      .post(`/api/v1/chat/${alice.userId}/read`)
      .set('X-CSRF-Token', bob.csrfToken);
    expect(readRes.status).toBe(200);
    expect(readRes.body.data.updatedCount).toBe(1);

    const convAfter = await bob.agent.get('/api/v1/chat/conversations');
    expect(convAfter.body.data.totalUnread).toBe(0);

    // After Alice blocks Bob, neither can message the other
    await alice.agent
      .post(`/api/v1/blocks/${bob.userId}`)
      .set('X-CSRF-Token', alice.csrfToken);

    const blockedSend = await bob.agent
      .post(`/api/v1/chat/${alice.userId}/messages`)
      .set('X-CSRF-Token', bob.csrfToken)
      .send({ body: 'Can you see this?' });
    expect(blockedSend.status).toBe(403);

    sockB.disconnect();
  });
});
