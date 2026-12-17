import assert from 'node:assert/strict';
import { test } from 'node:test';
import jwt from 'jsonwebtoken';
import { publishIncidentUpdate } from './incidentService.js';
import { USER_ROLES } from './User.js';
import { bindWorkspaceSockets, createSocketAuthenticator } from './socket.js';

const JWT_SECRET = 'socket-test-secret-with-at-least-thirty-two-characters';

function makeToken(user, overrides = {}) {
  return jwt.sign(
    {
      sub: String(user._id),
      role: user.role,
      ver: user.tokenVersion,
      ...overrides,
    },
    JWT_SECRET,
    { expiresIn: '1h', issuer: 'opspulse-api' },
  );
}

function authenticate(authenticator, token) {
  const socket = {
    handshake: { auth: token ? { token } : {} },
    data: {},
  };
  return new Promise((resolve) => {
    authenticator(socket, (error) => resolve({ error, socket }));
  });
}

test('Socket.IO authenticates users against current MongoDB role and token version', async () => {
  const user = {
    _id: '000000000000000000000001',
    role: USER_ROLES.DEVOPS,
    tokenVersion: 4,
  };
  const authenticator = createSocketAuthenticator({
    UserModel: { findById: async (id) => (id === user._id ? user : null) },
    jwtSecret: JWT_SECRET,
  });

  const token = makeToken(user);
  const { error, socket } = await authenticate(authenticator, token);
  assert.equal(error, undefined);
  assert.deepEqual(socket.data.auth, {
    userId: user._id,
    role: USER_ROLES.DEVOPS,
    expiresAt: jwt.decode(token).exp * 1000,
  });
  assert.ok(socket.data.auth.expiresAt > Date.now());

  const missing = await authenticate(authenticator, undefined);
  assert.match(missing.error.message, /authentication required/i);
  const invalid = await authenticate(authenticator, 'invalid');
  assert.match(invalid.error.message, /invalid or expired/i);
  const nonExpiringToken = jwt.sign(
    { sub: user._id, role: user.role, ver: user.tokenVersion },
    JWT_SECRET,
    { issuer: 'opspulse-api' },
  );
  const missingExpiry = await authenticate(authenticator, nonExpiringToken);
  assert.match(missingExpiry.error.message, /invalid or expired/i);
  const staleVersion = await authenticate(
    authenticator,
    makeToken(user, { ver: user.tokenVersion - 1 }),
  );
  assert.match(staleVersion.error.message, /invalid or expired/i);
  const staleRole = await authenticate(
    authenticator,
    makeToken(user, { role: USER_ROLES.ADMIN }),
  );
  assert.match(staleRole.error.message, /invalid or expired/i);
});

test('authenticated sockets join only the single workspace incident room', () => {
  let connectionHandler;
  const io = {
    on(event, handler) {
      assert.equal(event, 'connection');
      connectionHandler = handler;
    },
  };
  bindWorkspaceSockets(io, {
    now: () => 1000,
    scheduleTimeout: () => 1,
    cancelTimeout() {},
  });

  const joinedRooms = [];
  connectionHandler({
    data: { auth: { expiresAt: 5000 } },
    join: (room) => joinedRooms.push(room),
    disconnect() {},
    once() {},
  });
  assert.deepEqual(joinedRooms, ['workspace']);
});

test('disconnects an authenticated socket when its JWT expires', () => {
  let connectionHandler;
  let expiryCallback;
  let timeoutDelay;
  let disconnectListener;
  let cancelledTimer;
  const timer = { id: 'expiry-timer' };
  const io = { on: (_event, handler) => { connectionHandler = handler; } };
  bindWorkspaceSockets(io, {
    now: () => 1000,
    scheduleTimeout: (callback, delay) => {
      expiryCallback = callback;
      timeoutDelay = delay;
      return timer;
    },
    cancelTimeout: (scheduledTimer) => { cancelledTimer = scheduledTimer; },
  });

  const disconnected = [];
  const socket = {
    data: { auth: { expiresAt: 6000 } },
    join() {},
    once(event, listener) {
      assert.equal(event, 'disconnect');
      disconnectListener = listener;
    },
    disconnect(close) {
      disconnected.push(close);
      disconnectListener();
    },
  };
  connectionHandler(socket);
  assert.equal(timeoutDelay, 5000);
  expiryCallback();
  assert.deepEqual(disconnected, [true]);
  assert.equal(cancelledTimer, timer);
});

test('does not admit a socket if its JWT expires before connection completes', () => {
  let connectionHandler;
  const io = { on: (_event, handler) => { connectionHandler = handler; } };
  bindWorkspaceSockets(io, { now: () => 5000 });

  let joined = false;
  let disconnected = false;
  connectionHandler({
    data: { auth: { expiresAt: 4999 } },
    join() { joined = true; },
    disconnect(close) { disconnected = close; },
  });
  assert.equal(joined, false);
  assert.equal(disconnected, true);
});

test('incident updates emit to the authenticated workspace room without internal fields', () => {
  let broadcast;
  const ioRef = {
    current: {
      to(room) {
        assert.equal(room, 'workspace');
        return {
          emit(event, payload) {
            broadcast = { event, payload };
          },
        };
      },
    },
  };
  const incident = {
    _id: 'incident-id',
    status: 'open',
    __v: 2,
    toObject() {
      return { _id: this._id, status: this.status, __v: this.__v };
    },
  };

  publishIncidentUpdate(ioRef, incident);
  assert.equal(broadcast.event, 'incident:update');
  assert.deepEqual(broadcast.payload, { _id: 'incident-id', status: 'open' });
});
