import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createAuthMiddleware, authorize } from './authMiddleware.js';
import { USER_ROLES } from './User.js';
import { bootstrapAdmin } from './authService.js';

const JWT_SECRET = 'test-secret-with-at-least-thirty-two-characters';
process.env.JWT_SECRET = JWT_SECRET;
const persistedUsers = new Map();
let nextId = 1;

class FakeUserModel {
  static async create(fields) {
    if (
      persistedUsers.has(fields.email)
      || (fields.bootstrapKey
        && [...persistedUsers.values()].some((user) => user.bootstrapKey === fields.bootstrapKey))
    ) {
      const error = new Error('duplicate key');
      error.code = 11000;
      throw error;
    }
    const user = {
      tokenVersion: 0,
      ...fields,
      _id: String(nextId++).padStart(24, '0'),
      createdAt: new Date(),
    };
    persistedUsers.set(user.email, user);
    return user;
  }

  static findOne(filter) {
    const findUser = async () => {
      if (filter.role) {
        return [...persistedUsers.values()].find((user) => user.role === filter.role) || null;
      }
      if (filter.bootstrapKey) {
        return [...persistedUsers.values()]
          .find((user) => user.bootstrapKey === filter.bootstrapKey) || null;
      }
      return persistedUsers.get(filter.email) || null;
    };
    return {
      select: findUser,
      then: (resolve, reject) => findUser().then(resolve, reject),
    };
  }

  static async findById(id) {
    return [...persistedUsers.values()].find((user) => user._id === String(id)) || null;
  }

  static find() {
    return { sort: async () => [...persistedUsers.values()] };
  }

  static async findOneAndUpdate(filter, update) {
    const user = await this.findById(filter._id);
    if (!user || user.role === filter.role.$ne) return null;
    if (update.$set) Object.assign(user, update.$set);
    if (update.$inc) {
      for (const [field, amount] of Object.entries(update.$inc)) {
        user[field] = (user[field] || 0) + amount;
      }
    }
    return user;
  }

  static async findByIdAndUpdate(id, update) {
    const user = await this.findById(id);
    if (!user) return null;
    if (update.$set) Object.assign(user, update.$set);
    if (update.$inc) {
      for (const [field, amount] of Object.entries(update.$inc)) {
        user[field] = (user[field] || 0) + amount;
      }
    }
    return user;
  }
}

const { createApp } = await import('./app.js');
const app = createApp({ UserModel: FakeUserModel, jwtSecret: JWT_SECRET });
const createToken = (user, expiresIn = '1h') => jwt.sign(
  { sub: String(user._id), role: user.role, ver: user.tokenVersion },
  JWT_SECRET,
  { expiresIn, issuer: 'opspulse-api' },
);

afterEach(() => {
  persistedUsers.clear();
  nextId = 1;
});

test('registers a Developer with a bcrypt hash and returns a usable token', async () => {
  const response = await request(app)
    .post('/api/auth/register')
    .send({ email: '  dev@example.com ', password: 'valid-password' });

  assert.equal(response.status, 201);
  assert.equal(response.body.user.email, 'dev@example.com');
  assert.equal(response.body.user.role, USER_ROLES.DEVELOPER);
  assert.equal(response.body.user.passwordHash, undefined);
  const stored = persistedUsers.get('dev@example.com');
  assert.notEqual(stored.passwordHash, 'valid-password');
  assert.equal(await bcrypt.compare('valid-password', stored.passwordHash), true);

  const currentUser = await request(app)
    .get('/api/auth/me')
    .set('Authorization', `Bearer ${response.body.token}`);
  assert.equal(currentUser.status, 200);
  assert.equal(currentUser.body.user.email, 'dev@example.com');
});

test('rejects duplicate email and attempts to self-assign a privileged role', async () => {
  const user = { email: 'dev@example.com', password: 'valid-password' };
  assert.equal((await request(app).post('/api/auth/register').send(user)).status, 201);
  assert.equal((await request(app).post('/api/auth/register').send(user)).status, 409);
  assert.equal((await request(app).post('/api/auth/register')
    .send({ ...user, role: USER_ROLES.ADMIN })).status, 400);
});

test('login accepts the correct password and rejects invalid credentials', async () => {
  await request(app).post('/api/auth/register')
    .send({ email: 'dev@example.com', password: 'valid-password' });

  const success = await request(app).post('/api/auth/login')
    .send({ email: 'DEV@example.com', password: 'valid-password' });
  assert.equal(success.status, 200);
  assert.ok(success.body.token);
  const failure = await request(app).post('/api/auth/login')
    .send({ email: 'dev@example.com', password: 'wrong-password' });
  assert.equal(failure.status, 401);
});

test('rejects missing, invalid, expired, and revoked JWTs', async () => {
  const user = await FakeUserModel.create({
    email: 'dev@example.com',
    passwordHash: 'already-hashed',
    role: USER_ROLES.DEVELOPER,
  });
  assert.equal((await request(app).get('/api/auth/me')).status, 401);
  assert.equal((await request(app).get('/api/auth/me')
    .set('Authorization', 'Bearer invalid')).status, 401);
  assert.equal((await request(app).get('/api/auth/me')
    .set('Authorization', `Bearer ${createToken(user, -1)}`)).status, 401);

  const revokedToken = createToken(user);
  user.tokenVersion += 1;
  assert.equal((await request(app).get('/api/auth/me')
    .set('Authorization', `Bearer ${revokedToken}`)).status, 401);

  const staleRoleToken = createToken(user);
  user.role = USER_ROLES.ADMIN;
  assert.equal((await request(app).get('/api/auth/users')
    .set('Authorization', `Bearer ${staleRoleToken}`)).status, 401);
});

test('restricts user listing and role changes to Admins', async () => {
  const developer = await FakeUserModel.create({
    email: 'dev@example.com',
    passwordHash: 'already-hashed',
    role: USER_ROLES.DEVELOPER,
  });
  const admin = await FakeUserModel.create({
    email: 'admin@example.com',
    passwordHash: 'already-hashed',
    role: USER_ROLES.ADMIN,
  });
  assert.equal((await request(app).get('/api/auth/users')
    .set('Authorization', `Bearer ${createToken(developer)}`)).status, 403);
  assert.equal((await request(app).get('/api/auth/users')
    .set('Authorization', `Bearer ${createToken(admin)}`)).status, 200);
  assert.equal((await request(app).patch('/api/auth/users/not-an-id/role')
    .set('Authorization', `Bearer ${createToken(admin)}`)
    .send({ role: USER_ROLES.ADMIN })).status, 400);
});

test('changing a role invalidates the target user JWT immediately', async () => {
  const admin = await FakeUserModel.create({
    email: 'admin@example.com',
    passwordHash: 'already-hashed',
    role: USER_ROLES.ADMIN,
  });
  const target = await FakeUserModel.create({
    email: 'target@example.com',
    passwordHash: 'already-hashed',
    role: USER_ROLES.ADMIN,
  });
  const oldToken = createToken(target);

  const response = await request(app)
    .patch(`/api/auth/users/${target._id}/role`)
    .set('Authorization', `Bearer ${createToken(admin)}`)
    .send({ role: USER_ROLES.DEVOPS });

  assert.equal(response.status, 200);
  assert.equal(response.body.user.role, USER_ROLES.DEVOPS);
  assert.equal((await request(app).get('/api/auth/users')
    .set('Authorization', `Bearer ${oldToken}`)).status, 401);
});

test('Admin bootstrap hashes its password and does not create duplicates', async () => {
  const outcomes = await Promise.all([
    bootstrapAdmin(FakeUserModel, 'admin-one@example.com', 'long-admin-password'),
    bootstrapAdmin(FakeUserModel, 'admin-two@example.com', 'long-admin-password'),
  ]);
  assert.equal(outcomes.filter(Boolean).length, 1);
  assert.equal([...persistedUsers.values()].filter((user) => user.role === USER_ROLES.ADMIN).length, 1);
  const storedAdmin = [...persistedUsers.values()].find((user) => user.role === USER_ROLES.ADMIN);
  assert.equal(storedAdmin.role, USER_ROLES.ADMIN);
  assert.equal(storedAdmin.bootstrapKey, 'initial-admin');
  assert.notEqual(storedAdmin.passwordHash, 'long-admin-password');
  assert.equal(await bcrypt.compare('long-admin-password', storedAdmin.passwordHash), true);
});

test('authorization middleware denies requests without an allowed role', async () => {
  const express = (await import('express')).default;
  const user = await FakeUserModel.create({
    email: 'dev@example.com',
    passwordHash: 'already-hashed',
    role: USER_ROLES.DEVOPS,
  });
  const authorizationApp = express();
  authorizationApp.get('/admin', createAuthMiddleware(JWT_SECRET, FakeUserModel),
    authorize(USER_ROLES.ADMIN), (_req, res) => res.sendStatus(204));
  assert.equal((await request(authorizationApp).get('/admin')
    .set('Authorization', `Bearer ${createToken(user)}`)).status, 403);
});
