import { test } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { fakeDb, lina } from './fake-db.js';
import { fakeRedis } from './fake-redis.js';

// An app where Lina has an account. signIn gives a new token each time.
async function appWithLina(redis = fakeRedis()) {
  const app = createApp({ db: fakeDb(), redis, jwtSecret: 'test' });
  await request(app).post('/api/auth/register').send(lina).expect(201);
  return {
    signIn: async () => (await request(app).post('/api/auth/login').send(lina).expect(200)).body.token,
    signOut: (token) => request(app).post('/api/auth/logout').set('Authorization', `Bearer ${token}`),
    signOutWithoutToken: () => request(app).post('/api/auth/logout'),
  };
}

test('after signing out, the same token gives 401', async () => {
  const { signIn, signOut } = await appWithLina();
  const token = await signIn();
  await signOut(token).expect(204);
  const res = await signOut(token).expect(401);
  assert.deepEqual(res.body, { error: 'Sign in to continue' });
});

test('signing out on one device leaves the others signed in', async () => {
  const { signIn, signOut } = await appWithLina();
  const [web, phone] = [await signIn(), await signIn()];
  await signOut(web).expect(204);
  await signOut(phone).expect(204); // a signed-out token would give 401
});

test('Redis forgets the token when it would have expired', async () => {
  const redis = fakeRedis();
  const { signIn, signOut } = await appWithLina(redis);
  const token = await signIn();
  await signOut(token).expect(204);
  const { jti, exp } = jwt.decode(token);
  assert.deepEqual(redis.keys.get(`revoked:${jti}`).options, { expiration: { type: 'EXAT', value: exp } });
});

test('signing out needs a token', async () => {
  const { signOutWithoutToken } = await appWithLina();
  await signOutWithoutToken().expect(401);
});

test('when Redis is broken, nobody gets through', async (t) => {
  t.mock.method(console, 'error', () => {});
  const redis = { exists: async () => { throw new Error('secret details'); } };
  const { signIn, signOut } = await appWithLina(redis);
  const res = await signOut(await signIn()).expect(500);
  assert.deepEqual(res.body, { error: 'Something went wrong' });
});