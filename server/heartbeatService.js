import { createHash, randomBytes } from 'node:crypto';

export function createHeartbeatToken() {
  return randomBytes(32).toString('base64url');
}

export function hashHeartbeatToken(token) {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

export async function recordHeartbeat(ServiceModel, token, now = new Date()) {
  if (typeof token !== 'string' || token.length < 40 || token.length > 100) {
    return null;
  }

  return ServiceModel.findOneAndUpdate(
    { heartbeatTokenHash: hashHeartbeatToken(token) },
    {
      $set: {
        lastHeartbeatAt: now,
        status: 'healthy',
      },
    },
    { returnDocument: 'after', runValidators: true },
  );
}
