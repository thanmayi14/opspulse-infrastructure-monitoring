import cron from 'node-cron';

export async function checkExpiredServices(ServiceModel, now = new Date()) {
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
    throw new TypeError('now must be a valid Date');
  }

  const candidates = await ServiceModel.find({ status: { $ne: 'down' } }).lean();
  const newlyDown = [];
  for (const candidate of candidates) {
    const lastHeartbeatAt = candidate.lastHeartbeatAt || candidate.createdAt;
    const expiresAt = new Date(
      lastHeartbeatAt.getTime() + candidate.heartbeatTimeoutSeconds * 1000,
    );
    if (expiresAt > now) continue;

    const updated = await ServiceModel.findOneAndUpdate(
      {
        _id: candidate._id,
        status: { $ne: 'down' },
        lastHeartbeatAt: candidate.lastHeartbeatAt,
        heartbeatTimeoutSeconds: candidate.heartbeatTimeoutSeconds,
      },
      { $set: { status: 'down' } },
      { returnDocument: 'after' },
    ).lean();
    if (updated) newlyDown.push(updated);
  }
  return newlyDown;
}

export function startMonitoringJob({
  ServiceModel,
  onServiceDown,
  scheduler = cron,
  logger = console,
  expression = '*/15 * * * * *',
}) {
  if (!ServiceModel) throw new Error('ServiceModel is required to start monitoring');

  const task = scheduler.schedule(expression, async () => {
    try {
      await checkExpiredServices(ServiceModel);
      if (onServiceDown) {
        const downServices = await ServiceModel.find({ status: 'down' }).lean();
        for (const service of downServices) {
          try {
            await onServiceDown(service);
          } catch (error) {
            logger.error(`Incident creation failed for service ${service._id}:`, error);
          }
        }
      }
    } catch (error) {
      logger.error('Service health monitoring failed:', error);
    }
  });
  return {
    stop: () => task.stop(),
    destroy: () => task.destroy(),
  };
}
