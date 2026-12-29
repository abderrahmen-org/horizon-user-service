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