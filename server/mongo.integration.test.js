import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import mongoose from 'mongoose';
import request from 'supertest';
import { startServer } from './server.js';
import { bootstrapAdmin } from './authService.js';
import User, { USER_ROLES } from './User.js';
import Service from './Service.js';
import Incident from './Incident.js';
import { createIncidentForOutage } from './incidentService.js';
import { startMonitoringJob } from './monitorServices.js';
import Runbook from './Runbook.js';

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
    server.stopMonitoring();
    await server.stopSockets();
  }

  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
});

test('MongoDB auth, services, outage incidents, audit lifecycle, and duplicate protection', async () => {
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
  await Incident.deleteMany({});
  await Runbook.deleteMany({});

  await User.init();
  await Service.init();
  await Incident.init();
  await Runbook.init();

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

  const adminEmail = bootstrapResults[0]
    ? 'first-admin@example.com'
    : 'second-admin@example.com';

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

  const storedService = await Service.findById(serviceId)
    .select('+heartbeatTokenHash');

  assert.ok(storedService);
  assert.notEqual(storedService.heartbeatTokenHash, initialToken);

  const deniedCreate = await request(server)
    .post('/api/services')
    .set('Authorization', `Bearer ${developerToken}`)
    .send({ name: 'Forbidden service' });

  assert.equal(deniedCreate.status, 403);

  assert.equal(
    (await request(server)
      .get('/api/services')
      .set('Authorization', `Bearer ${developerToken}`)).status,
    200,
  );

  const missingHeartbeatToken = await request(server)
    .post('/api/heartbeat');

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

  assert.equal(
    (await request(server)
      .post('/api/heartbeat')
      .set('x-heartbeat-token', initialToken)).status,
    401,
  );

  await Service.findByIdAndUpdate(serviceId, {
    $set: { status: 'down' },
  });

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
    .send({
      heartbeatIntervalSeconds: 120,
      heartbeatTimeoutSeconds: 60,
    });

  assert.equal(invalidConfiguration.status, 400);

  const updatedService = await request(server)
    .patch(`/api/services/${serviceId}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      description: 'Handles checkout requests',
      heartbeatIntervalSeconds: 45,
    });

  assert.equal(updatedService.status, 200);
  assert.equal(updatedService.body.service.description, 'Handles checkout requests');
  assert.equal(updatedService.body.service.heartbeatIntervalSeconds, 45);

  assert.equal(
    (await request(server)
      .get(`/api/services/${serviceId}`)
      .set('Authorization', `Bearer ${adminToken}`)).status,
    200,
  );

  const roleChange = await request(server)
    .patch(`/api/auth/users/${persistedUser._id}/role`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ role: USER_ROLES.DEVOPS });

  assert.equal(roleChange.status, 200);

  assert.equal(
    (await request(server)
      .get('/api/services')
      .set('Authorization', `Bearer ${developerToken}`)).status,
    401,
  );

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

  const dependencyTarget = await request(server)
    .post('/api/services')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ name: 'Database' });

  assert.equal(dependencyTarget.status, 201);

  const devopsServiceId = devopsService.body.service._id;
  const dependencyTargetId = dependencyTarget.body.service._id;

  const validDependency = await request(server)
    .post(`/api/services/${devopsServiceId}/dependencies/${dependencyTargetId}`)
    .set('Authorization', `Bearer ${devopsLogin.body.token}`);

  assert.equal(validDependency.status, 200);
  assert.equal(validDependency.body.dependencies.length, 1);

  const selfDependency = await request(server)
    .post(`/api/services/${devopsServiceId}/dependencies/${devopsServiceId}`)
    .set('Authorization', `Bearer ${adminToken}`);

  assert.equal(selfDependency.status, 400);

  const uppercaseSelfDependency = await request(server)
    .post(`/api/services/${devopsServiceId}/dependencies/${devopsServiceId.toUpperCase()}`)
    .set('Authorization', `Bearer ${adminToken}`);

  assert.equal(uppercaseSelfDependency.status, 400);

  const reverseDependency = await request(server)
    .post(`/api/services/${dependencyTargetId}/dependencies/${devopsServiceId}`)
    .set('Authorization', `Bearer ${adminToken}`);

  assert.equal(reverseDependency.status, 400);
  assert.match(reverseDependency.body.message, /cycle/i);

  const runbookCreate = await request(server)
    .post('/api/runbooks')
    .set('Authorization', `Bearer ${devopsLogin.body.token}`)
    .send({
      title: 'Database recovery',
      content: 'Check database health and restart only after preserving logs.',
      serviceId: dependencyTargetId,
      incidentId: '000000000000000000000001',
    });

  assert.equal(runbookCreate.status, 201);

  const runbookId = runbookCreate.body.runbook._id;

  assert.equal(
    (await request(server)
      .get(`/api/runbooks/${runbookId}`)
      .set('Authorization', `Bearer ${devopsLogin.body.token}`)).status,
    200,
  );

  assert.equal(
    (await request(server)
      .get(`/api/runbooks/service/${dependencyTargetId}`)
      .set('Authorization', `Bearer ${devopsLogin.body.token}`)).status,
    200,
  );

  assert.equal(
    (await request(server)
      .get('/api/runbooks/incident/000000000000000000000001')
      .set('Authorization', `Bearer ${devopsLogin.body.token}`)).status,
    200,
  );

  const developerViewer = await request(server)
    .post('/api/auth/register')
    .send({ email: `viewer-${email}`, password: 'viewer-password' });

  assert.equal(developerViewer.status, 201);

  const deniedRunbookUpdate = await request(server)
    .patch(`/api/runbooks/${runbookId}`)
    .set('Authorization', `Bearer ${developerViewer.body.token}`)
    .send({ content: 'Forbidden update' });

  assert.equal(deniedRunbookUpdate.status, 403);

  const runbookUpdate = await request(server)
    .patch(`/api/runbooks/${runbookId}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      content: 'Check database health, capture logs, then restart safely.',
    });

  assert.equal(runbookUpdate.status, 200);

  assert.equal(
    (await request(server)
      .delete(`/api/services/${devopsServiceId}`)
      .set('Authorization', `Bearer ${devopsLogin.body.token}`)).status,
    204,
  );

  // Phase 3: Incident and audit lifecycle tests.

  const viewerRegistration = await request(server)
  .post('/api/auth/register')
  .send({ email: `incident-viewer-${email}`, password: 'viewer-password' });

  assert.equal(viewerRegistration.status, 201);

  const now = new Date();

  await Service.findByIdAndUpdate(serviceId, {
    $set: {
      status: 'healthy',
      lastHeartbeatAt: new Date(now.getTime() - 91_000),
    },
  });

  let scheduledCheck;

  const monitoring = startMonitoringJob({
    ServiceModel: Service,
    onServiceDown: (service) => createIncidentForOutage({
      ServiceModel: Service,
      IncidentModel: Incident,
      service,
      ioRef: { current: null },
    }),
    scheduler: {
      schedule(_expression, callback) {
        scheduledCheck = callback;
        return {
          stop() {},
          destroy() {},
        };
      },
    },
  });

  await scheduledCheck();

  assert.equal(
    await Incident.countDocuments({ service: serviceId, isActive: true }),
    1,
  );

  await scheduledCheck();

  assert.equal(
    await Incident.countDocuments({ service: serviceId, isActive: true }),
    1,
  );

  monitoring.stop();

  const incidentList = await request(server)
    .get('/api/incidents')
    .set('Authorization', `Bearer ${adminToken}`);

  assert.equal(incidentList.status, 200);
  assert.equal(incidentList.body.incidents.length, 1);

  const incidentId = incidentList.body.incidents[0]._id;

  assert.equal(incidentList.body.incidents[0].status, 'open');
  assert.equal(
    incidentList.body.incidents[0].auditEvents[0].action,
    'outage_detected',
  );
  assert.equal(
    incidentList.body.incidents[0].auditEvents[0].actorType,
    'system',
  );

  assert.equal(
    (await request(server)
      .post(`/api/incidents/${incidentId}/acknowledge`)
      .set('Authorization', `Bearer ${viewerRegistration.body.token}`)).status,
    403,
  );

  const acknowledged = await request(server)
    .post(`/api/incidents/${incidentId}/acknowledge`)
    .set('Authorization', `Bearer ${devopsLogin.body.token}`);

  assert.equal(acknowledged.status, 200);
  assert.equal(acknowledged.body.incident.status, 'acknowledged');
  assert.equal(
    acknowledged.body.incident.auditEvents[1].action,
    'acknowledged',
  );
  assert.equal(
    String(acknowledged.body.incident.auditEvents[1].actor),
    String(persistedUser._id),
  );

  assert.equal(
    (await request(server)
      .post(`/api/incidents/${incidentId}/acknowledge`)
      .set('Authorization', `Bearer ${devopsLogin.body.token}`)).status,
    409,
  );

  const invalidAssignee = await request(server)
    .post(`/api/incidents/${incidentId}/assign`)
    .set('Authorization', `Bearer ${devopsLogin.body.token}`)
    .send({ assigneeId: '000000000000000000000000' });

  assert.equal(invalidAssignee.status, 400);

  const assigned = await request(server)
    .post(`/api/incidents/${incidentId}/assign`)
    .set('Authorization', `Bearer ${devopsLogin.body.token}`)
    .send({ assigneeId: viewerRegistration.body.user.id });

  assert.equal(assigned.status, 200);

  assert.equal(
    String(assigned.body.incident.assignee),
    String(viewerRegistration.body.user.id),
  );

  assert.equal(assigned.body.incident.auditEvents[2].action, 'assigned');

  const invalidResolution = await request(server)
    .post(`/api/incidents/${incidentId}/resolve`)
    .set('Authorization', `Bearer ${devopsLogin.body.token}`)
    .send({ resolutionNote: '' });

  assert.equal(invalidResolution.status, 400);

  const resolved = await request(server)
    .post(`/api/incidents/${incidentId}/resolve`)
    .set('Authorization', `Bearer ${devopsLogin.body.token}`)
    .send({ resolutionNote: 'Restarted the checkout worker' });

  assert.equal(resolved.status, 200);
  assert.equal(resolved.body.incident.status, 'resolved');
  assert.equal(resolved.body.incident.isActive, false);
  assert.equal(
    resolved.body.incident.resolutionNote,
    'Restarted the checkout worker',
  );

  assert.deepEqual(
    resolved.body.incident.auditEvents.map((event) => event.action),
    ['outage_detected', 'acknowledged', 'assigned', 'resolved'],
  );

  assert.equal(
    (await request(server)
      .post(`/api/incidents/${incidentId}/resolve`)
      .set('Authorization', `Bearer ${devopsLogin.body.token}`)
      .send({ resolutionNote: 'Again' })).status,
    409,
  );

  await request(server)
    .post('/api/heartbeat')
    .set('x-heartbeat-token', rotatedToken);

  const latest = new Date();

  await Service.findByIdAndUpdate(serviceId, {
    $set: {
      status: 'healthy',
      lastHeartbeatAt: new Date(latest.getTime() - 91_000),
    },
  });

  await Promise.all([scheduledCheck(), scheduledCheck()]);

  assert.equal(
    await Incident.countDocuments({ service: serviceId }),
    2,
  );

  assert.equal(
    await Incident.countDocuments({ service: serviceId, isActive: true }),
    1,
  );

  const concurrentCreations = await Promise.all([
    createIncidentForOutage({
      ServiceModel: Service,
      IncidentModel: Incident,
      service: { _id: serviceId },
      ioRef: null,
    }),
    createIncidentForOutage({
      ServiceModel: Service,
      IncidentModel: Incident,
      service: { _id: serviceId },
      ioRef: null,
    }),
  ]);

  assert.equal(
    concurrentCreations.filter((result) => result.created).length,
    0,
  );

  assert.equal(
    await Incident.countDocuments({ service: serviceId, isActive: true }),
    1,
  );

  const raceServiceResponse = await request(server)
    .post('/api/services')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ name: 'Concurrent outage service' });

  assert.equal(raceServiceResponse.status, 201);

  const raceServiceId = raceServiceResponse.body.service._id;

  await Service.findByIdAndUpdate(raceServiceId, {
    $set: { status: 'down' },
  });

  const raceResults = await Promise.all([
    createIncidentForOutage({
      ServiceModel: Service,
      IncidentModel: Incident,
      service: { _id: raceServiceId },
      ioRef: { current: null },
    }),
    createIncidentForOutage({
      ServiceModel: Service,
      IncidentModel: Incident,
      service: { _id: raceServiceId },
      ioRef: { current: null },
    }),
  ]);

  assert.equal(
    raceResults.filter((result) => result.created).length,
    1,
  );

  assert.equal(
    await Incident.countDocuments({
      service: raceServiceId,
      isActive: true,
    }),
    1,
  );

  const staleServiceId = new mongoose.Types.ObjectId();

  const staleIncident = await createIncidentForOutage({
    ServiceModel: Service,
    IncidentModel: Incident,
    service: { _id: staleServiceId },
    ioRef: null,
  });

  assert.equal(staleIncident.created, false);
  assert.equal(staleIncident.incident, null);

  const fencedServiceResponse = await request(server)
    .post('/api/services')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ name: 'Incident reservation fence service' });

  assert.equal(fencedServiceResponse.status, 201);

  const fencedServiceId = fencedServiceResponse.body.service._id;

  await Service.findByIdAndUpdate(fencedServiceId, {
    $set: { status: 'down' },
  });

  let releaseIncidentInsert;
  let notifyIncidentInsertStarted;

  const incidentInsertStarted = new Promise((resolve) => {
    notifyIncidentInsertStarted = resolve;
  });

  const waitForIncidentInsert = new Promise((resolve) => {
    releaseIncidentInsert = resolve;
  });

  const delayedIncidentModel = {
    findOne: (...args) => Incident.findOne(...args),

    async create(...args) {
      notifyIncidentInsertStarted();
      await waitForIncidentInsert;
      return Incident.create(...args);
    },
  };

  const creatingFencedIncident = createIncidentForOutage({
    ServiceModel: Service,
    IncidentModel: delayedIncidentModel,
    service: { _id: fencedServiceId },
    ioRef: null,
  });

  await incidentInsertStarted;

  await Service.findByIdAndUpdate(fencedServiceId, {
    $set: { status: 'healthy' },
  });

  const deletionDuringIncidentInsert = await request(server)
    .delete(`/api/services/${fencedServiceId}`)
    .set('Authorization', `Bearer ${adminToken}`);

  assert.equal(deletionDuringIncidentInsert.status, 409);
  assert.ok(await Service.findById(fencedServiceId));

  releaseIncidentInsert();

  assert.equal((await creatingFencedIncident).created, true);

  const activeServiceDelete = await request(server)
    .delete(`/api/services/${serviceId}`)
    .set('Authorization', `Bearer ${adminToken}`);

  assert.equal(activeServiceDelete.status, 409);
  assert.match(activeServiceDelete.body.message, /incident history/i);
  assert.ok(await Service.findById(serviceId));

  const remainingActiveIncident = await Incident.findOne({
    service: serviceId,
    isActive: true,
  });

  assert.ok(remainingActiveIncident);

  const resolvedAgain = await request(server)
    .post(`/api/incidents/${remainingActiveIncident._id}/resolve`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      resolutionNote: 'Confirmed recovery after second outage',
    });

  assert.equal(resolvedAgain.status, 200);

  assert.equal(
    (await request(server)
      .post('/api/heartbeat')
      .set('x-heartbeat-token', rotatedToken)).status,
    200,
  );

  const historicalServiceDelete = await request(server)
    .delete(`/api/services/${serviceId}`)
    .set('Authorization', `Bearer ${adminToken}`);

  assert.equal(historicalServiceDelete.status, 409);
  assert.ok(await Service.findById(serviceId));

  assert.equal(
    await Incident.countDocuments({ service: serviceId }),
    2,
  );

  await Service.findByIdAndDelete(raceServiceId);
  await Incident.deleteMany({ service: raceServiceId });

  await Service.findByIdAndDelete(fencedServiceId);
  await Incident.deleteMany({ service: fencedServiceId });

  // Phase 4: Confirm service dependency cleanup after deletion.
  assert.equal(
    await Service.countDocuments({ dependencies: devopsServiceId }),
    0,
  );
});