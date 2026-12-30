import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { fakeDb, lina } from './fake-db.js';
import { fakeRedis } from './fake-redis.js';

// An app where Lina and Omar have an account. Lina does everything here.
async function appWithTwoPeople() {
  const db = fakeDb();
  const redis = fakeRedis();
  const app = createApp({ db, redis, jwtSecret: 'test' });
  const signUp = async (email) => (await request(app).post('/api/auth/register').send({ ...lina, email }).expect(201)).body;
  const [me, omar] = [await signUp('lina@horizon.tn'), await signUp('omar@horizon.tn')];
  const as = (req) => req.set('Authorization', `Bearer ${me.token}`);
  return {
    db,
    redis,
    linaId: me.user.id,
    omarId: omar.user.id,
    list: (id) => as(request(app).get(`/api/users/${id}/connections`)),
    connect: () => as(request(app).post(`/api/users/${omar.user.id}/connect`)).expect(204),
    disconnect: () => as(request(app).delete(`/api/users/${omar.user.id}/connect`)).expect(204),
  };
}

test('connecting and disconnecting show at once in the lists of both', async () => {
  const { linaId, omarId, list, connect, disconnect } = await appWithTwoPeople();
  const lists = async () => [(await list(linaId).expect(200)).body, (await list(omarId).expect(200)).body];
  assert.deepEqual(await lists(), [[], []]);
  await connect();
  assert.deepEqual(await lists(), [[omarId], [linaId]]);
  await disconnect();
  assert.deepEqual(await lists(), [[], []]);
});

test('asks MongoDB only once, and keeps the answer for 1 minute', async (t) => {
  const { db, redis, linaId, list } = await appWithTwoPeople();
  const findOne = t.mock.method(db.collection(), 'findOne');
  await list(linaId).expect(200);
  await list(linaId).expect(200);
  assert.equal(findOne.mock.callCount(), 1);
  assert.deepEqual(redis.keys.get(`connections:${linaId}`).options, { expiration: { type: 'EX', value: 60 } });
});

test('someone who does not exist gives 404', async () => {
  const { list } = await appWithTwoPeople();
  for (const id of ['0123456789abcdef01234567', 'nobody']) {
    assert.deepEqual((await list(id).expect(404)).body, { error: 'This person does not exist' });
  }
});