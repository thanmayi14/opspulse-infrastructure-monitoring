import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import mongoose from 'mongoose';
import request from 'supertest';
import { startServer } from './server.js';
import { bootstrapAdmin } from './authService.js';
import User, { USER_ROLES } from './User.js';
import Service from './Service.js';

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
  await Service.deleteMany({});
  await User.init();
  await Service.init();
  assert.equal(typeof server.stopMonitoring, 'function');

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

  const adminEmail = bootstrapResults[0] ? 'first-admin@example.com' : 'second-admin@example.com';
  const adminLogin = await request(server)
    .post('/api/auth/login')
    .send({ email: adminEmail, password: 'integration-admin-password' });
  assert.equal(adminLogin.status, 200);
  const adminToken = adminLogin.body.token;
  const developerToken = registration.body.token;

  const serviceResponse = await request(server)
    .post('/api/services')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      name: 'Checkout API',
      description: 'Processes customer checkout',
      heartbeatIntervalSeconds: 30,
      heartbeatTimeoutSeconds: 90,
    });
  assert.equal(serviceResponse.status, 201);
  assert.equal(serviceResponse.body.service.name, 'Checkout API');
  assert.equal(serviceResponse.body.service.heartbeatTokenHash, undefined);
  assert.equal(typeof serviceResponse.body.heartbeatToken, 'string');

  const serviceId = serviceResponse.body.service._id;
  const initialToken = serviceResponse.body.heartbeatToken;
  const storedService = await Service.findById(serviceId).select('+heartbeatTokenHash');
  assert.ok(storedService);
  assert.notEqual(storedService.heartbeatTokenHash, initialToken);

  const deniedCreate = await request(server)
    .post('/api/services')
    .set('Authorization', `Bearer ${developerToken}`)
    .send({ name: 'Forbidden service' });
  assert.equal(deniedCreate.status, 403);
  assert.equal((await request(server).get('/api/services')
    .set('Authorization', `Bearer ${developerToken}`)).status, 200);

  const missingHeartbeatToken = await request(server).post('/api/heartbeat');
  assert.equal(missingHeartbeatToken.status, 401);
  const invalidHeartbeat = await request(server)
    .post('/api/heartbeat')
    .set('x-heartbeat-token', 'invalid-token');
  assert.equal(invalidHeartbeat.status, 401);

  const rotation = await request(server)
    .post(`/api/services/${serviceId}/heartbeat-token`)
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(rotation.status, 200);
  const rotatedToken = rotation.body.heartbeatToken;
  assert.notEqual(rotatedToken, initialToken);
  assert.equal((await request(server).post('/api/heartbeat')
    .set('x-heartbeat-token', initialToken)).status, 401);

  await Service.findByIdAndUpdate(serviceId, { $set: { status: 'down' } });
  const heartbeat = await request(server)
    .post('/api/heartbeat')
    .set('x-heartbeat-token', rotatedToken);
  assert.equal(heartbeat.status, 200);
  assert.equal(heartbeat.body.status, 'healthy');

  const listedServices = await request(server)
    .get('/api/services')
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(listedServices.status, 200);
  assert.equal(listedServices.body.services[0].heartbeatTokenHash, undefined);

  const invalidConfiguration = await request(server)
    .patch(`/api/services/${serviceId}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ heartbeatIntervalSeconds: 120, heartbeatTimeoutSeconds: 60 });
  assert.equal(invalidConfiguration.status, 400);

  const updatedService = await request(server)
    .patch(`/api/services/${serviceId}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ description: 'Handles checkout requests', heartbeatIntervalSeconds: 45 });
  assert.equal(updatedService.status, 200);
  assert.equal(updatedService.body.service.description, 'Handles checkout requests');
  assert.equal(updatedService.body.service.heartbeatIntervalSeconds, 45);

  assert.equal((await request(server)
    .get(`/api/services/${serviceId}`)
    .set('Authorization', `Bearer ${adminToken}`)).status, 200);
  assert.equal((await request(server)
    .delete(`/api/services/${serviceId}`)
    .set('Authorization', `Bearer ${adminToken}`)).status, 204);
  assert.equal((await request(server).post('/api/heartbeat')
    .set('x-heartbeat-token', rotatedToken)).status, 401);

  const roleChange = await request(server)
    .patch(`/api/auth/users/${persistedUser._id}/role`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ role: USER_ROLES.DEVOPS });
  assert.equal(roleChange.status, 200);
  assert.equal((await request(server).get('/api/services')
    .set('Authorization', `Bearer ${developerToken}`)).status, 401);
  const devopsLogin = await request(server)
    .post('/api/auth/login')
    .send({ email, password: 'integration-password' });
  assert.equal(devopsLogin.status, 200);
  assert.equal(devopsLogin.body.user.role, USER_ROLES.DEVOPS);
  const devopsService = await request(server)
    .post('/api/services')
    .set('Authorization', `Bearer ${devopsLogin.body.token}`)
    .send({ name: 'Metrics worker' });
  assert.equal(devopsService.status, 201);
  assert.equal((await request(server)
    .delete(`/api/services/${devopsService.body.service._id}`)
    .set('Authorization', `Bearer ${devopsLogin.body.token}`)).status, 204);
});
