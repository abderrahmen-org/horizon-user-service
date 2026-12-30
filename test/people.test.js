import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { fakeDb, lina } from './fake-db.js';
import { fakeRedis } from './fake-redis.js';

const omar = { email: 'omar@horizon.tn', password: 'password', name: 'Omar Said', role: 'staff', adminRole: 'Library' };

// An app where Lina and Omar have an account. Omar looks at profiles, and Lina changes hers.
async function appWithTwoPeople() {
  const db = fakeDb();
  const redis = fakeRedis();
  const app = createApp({ db, redis, jwtSecret: 'test' });
  const signUp = async (person) => (await request(app).post('/api/auth/register').send(person).expect(201)).body;
  const [linaSession, omarSession] = [await signUp(lina), await signUp(omar)];
  return {
    db,
    redis,
    id: linaSession.user.id,
    show: (id) => request(app).get(`/api/users/${id}`).set('Authorization', `Bearer ${omarSession.token}`),
    linaChanges: (data) => request(app).patch('/api/users/me').set('Authorization', `Bearer ${linaSession.token}`).send(data),
  };
}

test("shows someone's profile, without the email or the password hash", async () => {
  const { id, show } = await appWithTwoPeople();
  const expected = { id, name: 'Lina Haddad', role: 'student', major: 'Computer science', bio: '', connectionCount: 0 };
  assert.deepEqual((await show(id).expect(200)).body, expected);
  assert.deepEqual((await show(id).expect(200)).body, expected); // this one comes from Redis
});

test('asks MongoDB only once, and keeps the answer for 5 minutes', async (t) => {
  const { db, redis, id, show } = await appWithTwoPeople();
  const findOne = t.mock.method(db.collection(), 'findOne');
  await show(id).expect(200);
  await show(id).expect(200);
  assert.equal(findOne.mock.callCount(), 1);
  assert.deepEqual(redis.keys.get(`user:${id}`).options, { expiration: { type: 'EX', value: 300 } });
});

test('the copy in Redis holds nothing private', async () => {
  const { redis, id, show } = await appWithTwoPeople();
  await show(id).expect(200);
  assert.doesNotMatch(redis.keys.get(`user:${id}`).value, /lina@horizon\.tn|passwordHash/);
});

test('a change shows right away', async () => {
  const { id, show, linaChanges } = await appWithTwoPeople();
  await show(id).expect(200);
  await linaChanges({ bio: 'I like maths.' }).expect(200);
  assert.equal((await show(id).expect(200)).body.bio, 'I like maths.');
});

test('an unknown id gives 404', async () => {
  const { show } = await appWithTwoPeople();
  for (const id of ['0123456789abcdef01234567', 'nobody', '42']) {
    const res = await show(id).expect(404);
    assert.deepEqual(res.body, { error: 'This person does not exist' });
  }
});

test('a broken Redis gives 500, without the details', async (t) => {
  t.mock.method(console, 'error', () => {});
  const { redis, id, show } = await appWithTwoPeople();
  t.mock.method(redis, 'get', async () => { throw new Error('secret details'); });
  const res = await show(id).expect(500);
  assert.deepEqual(res.body, { error: 'Something went wrong' });
});