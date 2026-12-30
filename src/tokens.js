import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';

// The token of API.md: it says who I am, and only someone with the secret can make one.
export function createToken(user, secret) {
  return jwt.sign({ name: user.name, role: user.role }, secret, {
    algorithm: 'HS256',
    subject: String(user._id),
    jwtid: randomUUID(),
    expiresIn: '1d',
  });
}

// API.md agrees on this name, because every service looks for it.
const revokedKey = (jti) => `revoked:${jti}`;

// Signs out: remembers the token's id in Redis, until the moment the token would have expired anyway.
export function revokeToken(redis, { jti, exp }) {
  return redis.set(revokedKey(jti), '1', { expiration: { type: 'EXAT', value: exp } });
}

// Protects the routes behind it: only a request with a valid token that isn't signed out gets through.
// They find who is asking in req.token: sub is the person's id.
export function requireToken(secret, redis) {
  return async (req, res, next) => {
    const refuse = () => res.status(401).json({ error: 'Sign in to continue' });
    const token = req.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];
    try {
      req.token = jwt.verify(token, secret, { algorithms: ['HS256'] });
    } catch {
      return refuse();
    }
    if (await redis.exists(revokedKey(req.token.jti))) return refuse();
    next();
  };
}