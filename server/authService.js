import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { USER_ROLES } from './User.js';

const BCRYPT_ROUNDS = 12;

export async function createPasswordHash(password) {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export async function createUser(UserModel, { email, password, role = USER_ROLES.DEVELOPER }) {
  const passwordHash = await createPasswordHash(password);
  return UserModel.create({ email, passwordHash, role });
}

export async function verifyPassword(password, passwordHash) {
  return bcrypt.compare(password, passwordHash);
}

export function createAccessToken(user, secret) {
  return jwt.sign(
    { sub: String(user._id), role: user.role, ver: user.tokenVersion ?? 0 },
    secret,
    { expiresIn: '8h', issuer: 'opspulse-api' },
  );
}

export async function bootstrapAdmin(UserModel, email, password) {
  if (!email && !password) return false;
  if (!email || !password) {
    throw new Error('Both Admin bootstrap email and password are required');
  }

  const existingAdmin = await UserModel.findOne({ role: USER_ROLES.ADMIN });
  if (existingAdmin) return false;

  try {
    const passwordHash = await createPasswordHash(password);
    await UserModel.create({
      email: email.trim().toLowerCase(),
      passwordHash,
      role: USER_ROLES.ADMIN,
      bootstrapKey: 'initial-admin',
    });
    return true;
  } catch (error) {
    if (error.code !== 11000) throw error;
    const [existingAdminNow, bootstrappedUser] = await Promise.all([
      UserModel.findOne({ role: USER_ROLES.ADMIN }),
      UserModel.findOne({ bootstrapKey: 'initial-admin' }),
    ]);
    if (existingAdminNow || bootstrappedUser) return false;
    throw error;
  }
}
