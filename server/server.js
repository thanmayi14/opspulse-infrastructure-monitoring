import 'dotenv/config';
import mongoose from 'mongoose';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { createApp } from './app.js';
import { getConfig } from './env.js';
import { connectDatabase } from './db.js';
import { bootstrapAdmin } from './authService.js';
import User from './User.js';
import Service from './Service.js';
import Incident from './Incident.js';
import { createIncidentForOutage } from './incidentService.js';
import { createSocketServer } from './socket.js';
import { startMonitoringJob } from './monitorServices.js';

export async function startServer({
  config = getConfig(),
  UserModel = User,
  ServiceModel = Service,
  IncidentModel = Incident,
  connect = connectDatabase,
  bootstrap = bootstrapAdmin,
  monitoringEnabled = false,
} = {}) {
  await connect(config.mongoUri);
  if (typeof UserModel.init === 'function') await UserModel.init();
  if (typeof ServiceModel.init === 'function') await ServiceModel.init();
  if (typeof IncidentModel.init === 'function') await IncidentModel.init();
  await bootstrap(UserModel, config.adminEmail, config.adminPassword);
  const ioRef = { current: null };
  const app = createApp({
    UserModel,
    ServiceModel,
    IncidentModel,
    ioRef,
    jwtSecret: config.jwtSecret,
  });
  const server = createServer(app);
  const io = createSocketServer(server, {
    UserModel,
    jwtSecret: config.jwtSecret,
    corsOrigin: config.clientOrigin || '*',
  });
  ioRef.current = io;

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(config.port, () => {
      server.removeListener('error', reject);
      resolve();
    });
  });
  const monitoringJob = monitoringEnabled
    ? startMonitoringJob({
      ServiceModel,
      onServiceDown: (service) => createIncidentForOutage({
        ServiceModel,
        IncidentModel,
        service,
        ioRef,
      }),
    })
    : null;
  server.stopMonitoring = () => monitoringJob?.stop();
  server.stopSockets = () => new Promise((resolve) => io.close(resolve));
  console.log(`OpsPulse API listening on port ${server.address().port}`);
  return server;
}

async function start() {
  const server = await startServer({ monitoringEnabled: true });
  const shutdown = async () => {
    server.stopMonitoring();
    await server.stopSockets();
    await mongoose.disconnect();
    process.exit(0);
  };

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  start().catch((error) => {
    console.error('Unable to start OpsPulse API:', error.message);
    process.exitCode = 1;
  });
}
