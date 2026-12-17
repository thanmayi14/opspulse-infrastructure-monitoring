import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createHeartbeatToken,
  hashHeartbeatToken,
  recordHeartbeat,
} from './heartbeatService.js';
import {
  checkExpiredServices,
  startMonitoringJob,
} from './monitorServices.js';

test('heartbeat tokens are high entropy and hashed before service lookup', async () => {
  const token = createHeartbeatToken();
  assert.equal(token.length, 43);
  assert.match(hashHeartbeatToken(token), /^[a-f0-9]{64}$/);
  assert.notEqual(hashHeartbeatToken(token), token);

  let lookup;
  const expectedService = { status: 'healthy', lastHeartbeatAt: new Date() };
  const ServiceModel = {
    findOneAndUpdate(filter, update, options) {
      lookup = { filter, update, options };
      return Promise.resolve(expectedService);
    },
  };
  assert.equal(await recordHeartbeat(ServiceModel, token), expectedService);
  assert.deepEqual(lookup.filter, { heartbeatTokenHash: hashHeartbeatToken(token) });
  assert.equal(lookup.update.$set.status, 'healthy');
  assert.ok(lookup.update.$set.lastHeartbeatAt instanceof Date);
  assert.equal(lookup.options.returnDocument, 'after');

  assert.equal(await recordHeartbeat(ServiceModel, 'too-short'), null);
});

test('health sweep marks only stale healthy services down, once and deterministically', async () => {
  const now = new Date('2026-12-17T12:00:00.000Z');
  const services = [
    {
      _id: 'stale',
      status: 'healthy',
      lastHeartbeatAt: new Date(now.getTime() - 121_000),
      heartbeatTimeoutSeconds: 120,
    },
    {
      _id: 'fresh',
      status: 'healthy',
      lastHeartbeatAt: new Date(now.getTime() - 30_000),
      heartbeatTimeoutSeconds: 120,
    },
  ];
  const ServiceModel = {
    find: () => ({
      lean: async () => services.filter((service) => service.status !== 'down'),
    }),
    findOneAndUpdate(filter, update) {
      return {
        lean: async () => {
          const service = services.find((candidate) => candidate._id === filter._id);
          if (
            !service
            || service.status === 'down'
            || service.lastHeartbeatAt.getTime() !== filter.lastHeartbeatAt.getTime()
            || service.heartbeatTimeoutSeconds !== filter.heartbeatTimeoutSeconds
          ) {
            return null;
          }
          Object.assign(service, update.$set);
          return service;
        },
      };
    },
  };

  assert.deepEqual(
    (await checkExpiredServices(ServiceModel, now)).map((service) => service._id),
    ['stale'],
  );
  assert.equal(services[0].status, 'down');
  assert.equal(services[1].status, 'healthy');
  assert.deepEqual(await checkExpiredServices(ServiceModel, now), []);
});

test('health sweep does not mark a service down if its heartbeat races with the sweep', async () => {
  const now = new Date('2026-12-17T12:00:00.000Z');
  const staleHeartbeat = new Date(now.getTime() - 121_000);
  const service = {
    _id: 'racing',
    status: 'healthy',
    lastHeartbeatAt: staleHeartbeat,
    heartbeatTimeoutSeconds: 120,
  };
  const ServiceModel = {
    find: () => ({ lean: async () => [service] }),
    findOneAndUpdate(filter) {
      return {
        lean: async () => {
          assert.equal(filter.lastHeartbeatAt, staleHeartbeat);
          service.lastHeartbeatAt = now;
          return null;
        },
      };
    },
  };

  assert.deepEqual(await checkExpiredServices(ServiceModel, now), []);
  assert.equal(service.status, 'healthy');
});

test('monitoring job exposes stop and destroy lifecycle hooks', () => {
  let scheduledCallback;
  let stopped = 0;
  let destroyed = 0;
  const fakeScheduler = {
    schedule(expression, callback) {
      assert.equal(expression, '*/15 * * * * *');
      scheduledCallback = callback;
      return {
        stop: () => { stopped += 1; },
        destroy: () => { destroyed += 1; },
      };
    },
  };
  const job = startMonitoringJob({
    ServiceModel: { find: () => ({ lean: async () => [] }) },
    scheduler: fakeScheduler,
  });

  job.stop();
  job.destroy();
  assert.equal(stopped, 1);
  assert.equal(destroyed, 1);
  assert.equal(typeof scheduledCallback, 'function');
});

test('scheduled health sweep runs independently of HTTP requests', async () => {
  const now = new Date();
  const service = {
    _id: 'without-dashboard',
    status: 'healthy',
    lastHeartbeatAt: new Date(now.getTime() - 10_000),
    heartbeatTimeoutSeconds: 5,
  };
  let scheduledCallback;
  const ServiceModel = {
    find: () => ({ lean: async () => [service] }),
    findOneAndUpdate(_filter, update) {
      return {
        lean: async () => {
          Object.assign(service, update.$set);
          return service;
        },
      };
    },
  };
  const job = startMonitoringJob({
    ServiceModel,
    scheduler: {
      schedule(_expression, callback) {
        scheduledCallback = callback;
        return { stop() {}, destroy() {} };
      },
    },
  });

  await scheduledCallback();
  job.stop();
  assert.equal(service.status, 'down');
});

test('monitoring job reports failures instead of swallowing them', async () => {
  let callback;
  const reported = [];
  const job = startMonitoringJob({
    ServiceModel: {
      find: () => ({ lean: async () => { throw new Error('database unavailable'); } }),
    },
    scheduler: {
      schedule(_expression, scheduledCallback) {
        callback = scheduledCallback;
        return { stop() {}, destroy() {} };
      },
    },
    logger: { error: (...args) => reported.push(args) },
  });

  await callback();
  job.stop();
  assert.equal(reported.length, 1);
  assert.match(reported[0][0], /monitoring failed/i);
  assert.match(reported[0][1].message, /database unavailable/);
});
