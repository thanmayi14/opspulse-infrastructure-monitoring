import jwt from 'jsonwebtoken';
import { Server } from 'socket.io';
import { USER_ROLES } from './User.js';

function authenticationError(message = 'Authentication required') {
  return new Error(message);
}

export function createSocketAuthenticator({ UserModel, jwtSecret }) {
  return async (socket, next) => {
    const token = socket.handshake.auth?.token;
    if (typeof token !== 'string' || token.length > 4096) {
      return next(authenticationError());
    }

    let payload;
    try {
      payload = jwt.verify(token, jwtSecret, { issuer: 'opspulse-api' });
    } catch {
      return next(authenticationError('Invalid or expired token'));
    }
    if (
      typeof payload.sub !== 'string'
      || typeof payload.role !== 'string'
      || !Number.isInteger(payload.ver)
      || !Number.isSafeInteger(payload.exp)
      || !Number.isSafeInteger(payload.exp * 1000)
      || !Object.values(USER_ROLES).includes(payload.role)
    ) {
      return next(authenticationError('Invalid or expired token'));
    }

    let user;
    try {
      user = await UserModel.findById(payload.sub);
    } catch (error) {
      console.error('Socket authentication lookup failed:', error);
      return next(authenticationError('Authentication service unavailable'));
    }
    if (
      !user
      || (user.tokenVersion ?? 0) !== payload.ver
      || user.role !== payload.role
    ) {
      return next(authenticationError('Invalid or expired token'));
    }

    socket.data.auth = {
      userId: String(user._id),
      role: user.role,
      expiresAt: payload.exp * 1000,
    };
    return next();
  };
}

export function createSocketServer(
  httpServer,
  { UserModel, jwtSecret, corsOrigin = process.env.CLIENT_ORIGIN || '*' },
) {
  const io = new Server(httpServer, {
    cors: { origin: corsOrigin },
  });
  io.use(createSocketAuthenticator({ UserModel, jwtSecret }));
  bindWorkspaceSockets(io);
  return io;
}

export function bindWorkspaceSockets(
  io,
  {
    now = Date.now,
    scheduleTimeout = setTimeout,
    cancelTimeout = clearTimeout,
  } = {},
) {
  io.on('connection', (socket) => {
    const expiresAt = socket.data.auth?.expiresAt;
    const remaining = expiresAt - now();
    if (!Number.isSafeInteger(expiresAt) || remaining <= 0) {
      socket.disconnect(true);
      return;
    }

    socket.join('workspace');
    const expiryTimer = scheduleTimeout(
      () => socket.disconnect(true),
      remaining,
    );
    socket.once('disconnect', () => cancelTimeout(expiryTimer));
  });
  return io;
}
