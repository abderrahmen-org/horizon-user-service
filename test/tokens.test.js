import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createToken, requireToken } from '../src/tokens.js';
import { fakeRedis } from './fake-redis.js';

const lina = { _id: 'id-1', name: 'Lina Haddad', role: 'student' };

// A small app with one protected route, which answers with the token it received.
const app = express();
app.get('/protected', requireToken('test', fakeRedis()), (req, res) => res.json(req.token));

async function assertRefused(authorization) {
  const req = request(app).get('/protected');
  if (authorization) req.set('Authorization', authorization);
  const res = await req.expect(401);
  assert.deepEqual(res.body, { error: 'Sign in to continue' });
}

test('a valid token gets through, and the route knows who is asking', async () => {
  const token = createToken(lina, 'test');
  const res = await request(app).get('/protected').set('Authorization', `Bearer ${token}`).expect(200);
  assert.equal(res.body.sub, 'id-1');
  assert.equal(res.body.name, 'Lina Haddad');
  assert.equal(res.body.role, 'student');
});

test('a missing token is refused', async () => {
  for (const authorization of [undefined, 'Bearer', 'Bearer ', createToken(lina, 'test')]) {
    await assertRefused(authorization);
  }
});

test('a wrong token is refused', async () => {
  await assertRefused('Bearer nonsense');
  await assertRefused(`Bearer ${createToken(lina, 'another secret')}`);
});

test('a token whose content was changed is refused', async () => {
  const [header, , signature] = createToken(lina, 'test').split('.');
  const content = Buffer.from(JSON.stringify({ sub: 'id-2' })).toString('base64url');
  await assertRefused(`Bearer ${header}.${content}.${signature}`);
});

test('a token without a signature is refused', async () => {
  await assertRefused(`Bearer ${jwt.sign({ sub: 'id-1' }, '', { algorithm: 'none' })}`);
});

test('an expired token is refused', async () => {
  await assertRefused(`Bearer ${jwt.sign({ sub: 'id-1' }, 'test', { expiresIn: -1 })}`);
});

test('the routes about people need a token, the health check does not', async () => {
  const horizon = createApp({ db: {}, redis: {}, jwtSecret: 'test' });
  await request(horizon).get('/api/users/me').expect(401);
  await request(horizon).get('/health').expect(200);
});