export function getConfig(env = process.env) {
  const jwtSecret = env.JWT_SECRET;
  if (!jwtSecret || jwtSecret.length < 32) {
    throw new Error('JWT_SECRET must be set and at least 32 characters long');
  }
  if (!env.MONGODB_URI) {
    throw new Error('MONGODB_URI must be set');
  }

  const hasAdminEmail = Boolean(env.ADMIN_EMAIL);
  const hasAdminPassword = Boolean(env.ADMIN_PASSWORD);
  if (hasAdminEmail !== hasAdminPassword) {
    throw new Error('Set both ADMIN_EMAIL and ADMIN_PASSWORD to bootstrap an Admin');
  }
  if (hasAdminPassword && env.ADMIN_PASSWORD.length < 12) {
    throw new Error('ADMIN_PASSWORD must be at least 12 characters long');
  }

  const port = Number(env.PORT || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be a valid TCP port');
  }

  return {
    mongoUri: env.MONGODB_URI,
    jwtSecret,
    port,
    clientOrigin: env.CLIENT_ORIGIN || '*',
    adminEmail: env.ADMIN_EMAIL || '',
    adminPassword: env.ADMIN_PASSWORD || '',
  };
}
