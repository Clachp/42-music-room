function requireEnv(key: string): string {
  const value = Bun.env[key];
  if (!value) throw new Error(`Missing required environment variable: ${key}`);
  return value;
}

const authConfig = {
  secret: requireEnv('AUTH_SECRET'),
  refresh_secret: requireEnv('AUTH_REFRESH_SECRET'),
};

export default authConfig;
