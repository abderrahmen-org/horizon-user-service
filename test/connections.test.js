import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { fakeDb, lina } from './fake-db.js';
import { fakeRedis } from './fake-redis.js';

// An app where Lina, Omar and Sonia have an account. Each of them can do these things.
async function threePeople() {
  const app = createApp({ db: fakeDb(), redis: fakeRedis(), jwtSecret: 'test' });
  const signUp = async (name) => {
    const { body } = await request(app).post('/api/auth/register').send({ ...lina, name, email: `${name}@horizon.tn` }).expect(201);
    const as = (req) => req.set('Authorization', `Bearer ${body.token}`);
    return {
      id: body.user.id,
      connect: (id) => as(request(app).post(`/api/users/${id}/connect`)),
      disconnect: (id) => as(request(app).delete(`/api/users/${id}/connect`)),
      connections: async () => (await as(request(app).get('/api/users/me')).expect(200)).body.connections,
      countOf: async (id) => (await as(request(app).get(`/api/users/${id}`)).expect(200)).body.connectionCount,
    };
  };
  return [await signUp('Lina'), await signUp('Omar'), await signUp('Sonia')];
}

test('connecting goes both ways at once', async () => {
  const [lina, omar, sonia] = await threePeople();
  await omar.connect(lina.id).expect(204);
  assert.deepEqual(await omar.connections(), [lina.id]);
  assert.deepEqual(await lina.connections(), [omar.id]);
  assert.deepEqual(await sonia.connections(), []);
});

test('connecting twice counts once, from both sides', async () => {
  const [lina, omar] = await threePeople();
  await omar.connect(lina.id).expect(204);
  await omar.connect(lina.id).expect(204);
  await lina.connect(omar.id).expect(204);
  assert.deepEqual(await omar.connections(), [lina.id]);
  assert.deepEqual(await lina.connections(), [omar.id]);
});

test('disconnecting removes it for both, and leaves the others', async () => {
  const [lina, omar, sonia] = await threePeople();
  await lina.connect(omar.id).expect(204);
  await lina.connect(sonia.id).expect(204);
  await omar.disconnect(lina.id).expect(204);
  assert.deepEqual(await omar.connections(), []);
  assert.deepEqual(await lina.connections(), [sonia.id]);
  assert.deepEqual(await sonia.connections(), [lina.id]);
});

test('disconnecting someone I am not connected with changes nothing', async () => {
  const [lina, omar] = await threePeople();
  await omar.disconnect(lina.id).expect(204);
  assert.deepEqual(await omar.connections(), []);
});

test('the number of connections is right at once on both profiles', async () => {
  const [lina, omar, sonia] = await threePeople();
  const counts = async () => [await sonia.countOf(lina.id), await sonia.countOf(omar.id)];
  assert.deepEqual(await counts(), [0, 0]);
  await omar.connect(lina.id).expect(204);
  assert.deepEqual(await counts(), [1, 1]);
  await lina.disconnect(omar.id).expect(204);
  assert.deepEqual(await counts(), [0, 0]);
});

test("I can't connect with myself", async () => {
  const [lina] = await threePeople();
  const res = await lina.connect(lina.id).expect(400);
  assert.deepEqual(res.body, { error: "You can't connect with yourself" });
  assert.deepEqual(await lina.connections(), []);
});

test('someone who does not exist gives 404', async () => {
  const [lina] = await threePeople();
  for (const id of ['0123456789abcdef01234567', 'nobody']) {
    for (const change of [lina.connect, lina.disconnect]) {
      assert.deepEqual((await change(id).expect(404)).body, { error: 'This person does not exist' });
    }
  }
  assert.deepEqual(await lina.connections(), []);
});