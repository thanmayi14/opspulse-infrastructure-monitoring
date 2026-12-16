import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import mongoose from 'mongoose';
import request from 'supertest';
import { startServer } from './server.js';
import { bootstrapAdmin } from './authService.js';
import User, { USER_ROLES } from './User.js';

const mongoUri = process.env.MONGODB_TEST_URI
  || 'mongodb://127.0.0.1:27017/opspulse_test';
const databaseName = decodeURIComponent(new URL(mongoUri).pathname.slice(1));
assert.match(
  databaseName,
  /(?:^|[_-])test$/i,
  'MONGODB_TEST_URI must target a database whose name ends with _test or -test',
);

let server;

after(async () => {
  if (server?.listening) {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
});

test('MongoDB startup, persistence, unique email, and concurrent Admin bootstrap', async () => {
  server = await startServer({
    config: {
      mongoUri,
      jwtSecret: 'integration-test-secret-with-at-least-32-characters',
      port: 0,
      adminEmail: '',
      adminPassword: '',
    },
  });

  assert.equal(mongoose.connection.readyState, 1, 'startup connects to MongoDB');
  await User.deleteMany({});
  await User.init();

  const health = await request(server).get('/api/health');
  assert.equal(health.status, 200);
  assert.deepEqual(health.body, { status: 'ok' });

  const email = `integration-${process.pid}-${Date.now()}@example.com`;
  const registration = await request(server)
    .post('/api/auth/register')
    .send({ email, password: 'integration-password' });
  assert.equal(registration.status, 201);

  const persistedUser = await User.findOne({ email }).select('+passwordHash');
  assert.ok(persistedUser);
  assert.notEqual(persistedUser.passwordHash, 'integration-password');
  assert.equal(persistedUser.role, USER_ROLES.DEVELOPER);

  const duplicateRegistration = await request(server)
    .post('/api/auth/register')
    .send({ email, password: 'integration-password' });
  assert.equal(duplicateRegistration.status, 409);

  const bootstrapResults = await Promise.all([
    bootstrapAdmin(User, 'first-admin@example.com', 'integration-admin-password'),
    bootstrapAdmin(User, 'second-admin@example.com', 'integration-admin-password'),
  ]);
  assert.equal(bootstrapResults.filter(Boolean).length, 1);
  assert.equal(await User.countDocuments({ role: USER_ROLES.ADMIN }), 1);
  assert.equal(await User.countDocuments({ bootstrapKey: 'initial-admin' }), 1);
});
