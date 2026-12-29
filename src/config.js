// Reads the settings from the environment, with defaults for running outside Docker.
// JWT_SECRET has no default: a secret written in public code would let anyone make a valid token.
export function readConfig(env) {
  if (!env.JWT_SECRET) throw new Error('JWT_SECRET is missing. Set it before you start user-service.');
  return {
    port: env.PORT || 3001,
    mongoUrl: env.MONGO_URL || 'mongodb://localhost:27017',
    redisUrl: env.REDIS_URL || 'redis://localhost:6379',
    jwtSecret: env.JWT_SECRET,
  };
}
