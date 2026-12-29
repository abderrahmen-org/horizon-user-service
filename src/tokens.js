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

// Protects the routes behind it: only a request with a valid token gets through.
// They find who is asking in req.token: sub is the person's id.
export function requireToken(secret) {
  return (req, res, next) => {
    const token = req.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];
    try {
      req.token = jwt.verify(token, secret, { algorithms: ['HS256'] });
    } catch {
      return res.status(401).json({ error: 'Sign in to continue' });
    }
    next();
  };
}