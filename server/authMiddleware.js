import jwt from 'jsonwebtoken';

export function createAuthMiddleware(secret, UserModel) {
  return async function authenticate(req, res, next) {
    const authorization = req.get('authorization') || '';
    const [scheme, token] = authorization.split(' ');
    if (scheme !== 'Bearer' || !token) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    let payload;
    try {
      payload = jwt.verify(token, secret, { issuer: 'opspulse-api' });
    } catch {
      return res.status(401).json({ message: 'Invalid or expired token' });
    }

    if (
      typeof payload.sub !== 'string'
      || typeof payload.role !== 'string'
      || !Number.isInteger(payload.ver)
    ) {
      return res.status(401).json({ message: 'Invalid or expired token' });
    }
    const user = await UserModel.findById(payload.sub);
    if (
      !user
      || (user.tokenVersion ?? 0) !== payload.ver
      || user.role !== payload.role
    ) {
      return res.status(401).json({ message: 'Invalid or expired token' });
    }
    req.auth = { userId: payload.sub, role: payload.role };
    return next();
  };
}

export function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.auth || !allowedRoles.includes(req.auth.role)) {
      return res.status(403).json({ message: 'Insufficient permissions' });
    }
    return next();
  };
}
