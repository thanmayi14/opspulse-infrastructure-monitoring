import mongoose from 'mongoose';
import User, { USER_ROLES } from './User.js';
import {
  createAccessToken,
  createUser,
  verifyPassword,
} from './authService.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ROLES = new Set(Object.values(USER_ROLES));

function getPublicUser(user) {
  return {
    id: String(user._id),
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

export default function makeAuthController({ UserModel = User, jwtSecret }) {
  if (!jwtSecret) throw new Error('A JWT secret is required');

  return {
    async register(req, res) {
      const { email, password, role } = req.body || {};
      if (typeof email !== 'string' || !EMAIL_PATTERN.test(email.trim())) {
        return res.status(400).json({ message: 'A valid email is required' });
      }
      if (typeof password !== 'string' || password.length < 8 || password.length > 72) {
        return res.status(400).json({ message: 'Password must be between 8 and 72 characters' });
      }
      if (role !== undefined && role !== USER_ROLES.DEVELOPER) {
        return res.status(400).json({ message: 'Public registration only allows the Developer role' });
      }

      try {
        const user = await createUser(UserModel, {
          email: email.trim().toLowerCase(),
          password,
        });
        return res.status(201).json({
          user: getPublicUser(user),
          token: createAccessToken(user, jwtSecret),
        });
      } catch (error) {
        if (error.code === 11000) {
          return res.status(409).json({ message: 'An account with that email already exists' });
        }
        throw error;
      }
    },

    async login(req, res) {
      const { email, password } = req.body || {};
      if (typeof email !== 'string' || typeof password !== 'string') {
        return res.status(400).json({ message: 'Email and password are required' });
      }
      const user = await UserModel.findOne({ email: email.trim().toLowerCase() })
        .select('+passwordHash');
      if (!user || !(await verifyPassword(password, user.passwordHash))) {
        return res.status(401).json({ message: 'Invalid email or password' });
      }
      return res.json({
        user: getPublicUser(user),
        token: createAccessToken(user, jwtSecret),
      });
    },

    async currentUser(req, res) {
      const user = await UserModel.findById(req.auth.userId);
      if (!user) return res.status(401).json({ message: 'Account no longer exists' });
      return res.json({ user: getPublicUser(user) });
    },

    async listUsers(_req, res) {
      const users = await UserModel.find().sort({ email: 1 });
      return res.json({ users: users.map(getPublicUser) });
    },

    async updateRole(req, res) {
      if (!mongoose.isValidObjectId(req.params.userId)) {
        return res.status(400).json({ message: 'Invalid user ID' });
      }
      const { role } = req.body || {};
      if (!ROLES.has(role)) {
        return res.status(400).json({ message: 'A valid role is required' });
      }
      const updatedUser = await UserModel.findOneAndUpdate(
        { _id: req.params.userId, role: { $ne: role } },
        { $set: { role }, $inc: { tokenVersion: 1 } },
        { returnDocument: 'after', runValidators: true },
      );
      if (updatedUser) return res.json({ user: getPublicUser(updatedUser) });

      const user = await UserModel.findById(req.params.userId);
      if (!user) return res.status(404).json({ message: 'User not found' });
      if (user.role !== role) return res.status(409).json({ message: 'Role changed concurrently; retry' });
      return res.json({ user: getPublicUser(user) });
    },
  };
}
