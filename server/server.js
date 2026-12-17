import 'dotenv/config';
import mongoose from 'mongoose';
import { pathToFileURL } from 'node:url';
import { createApp } from './app.js';
import { getConfig } from './env.js';
import { connectDatabase } from './db.js';
import { bootstrapAdmin } from './authService.js';
import User from './User.js';
import Service from './Service.js';
import { startMonitoringJob } from './monitorServices.js';

export async function startServer({
  config = getConfig(),
  UserModel = User,
  ServiceModel = Service,
  connect = connectDatabase,
  bootstrap = bootstrapAdmin,
  monitoringEnabled = false,
} = {}) {
  await connect(config.mongoUri);
  if (typeof UserModel.init === 'function') await UserModel.init();
  if (typeof ServiceModel.init === 'function') await ServiceModel.init();
  await bootstrap(UserModel, config.adminEmail, config.adminPassword);
  const app = createApp({ UserModel, ServiceModel, jwtSecret: config.jwtSecret });

  const server = await new Promise((resolve, reject) => {
    const listener = app.listen(config.port, () => resolve(listener));
    listener.once('error', reject);
  });
  const monitoringJob = monitoringEnabled ? startMonitoringJob({ ServiceModel }) : null;
  server.stopMonitoring = () => monitoringJob?.stop();
  console.log(`OpsPulse API listening on port ${server.address().port}`);
  return server;
}

async function start() {
  const server = await startServer({ monitoringEnabled: true });
  const shutdown = async () => {
    server.stopMonitoring();
    server.close(async () => {
      await mongoose.disconnect();
      process.exit(0);
    });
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
