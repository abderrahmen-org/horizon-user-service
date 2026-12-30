import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { fakeDb, lina } from './fake-db.js';
import { fakeRedis } from './fake-redis.js';

// Signs someone up, and gives what they need to read and change their profile.
async function signUp(person = lina) {
  const db = fakeDb();
  const app = createApp({ db, redis: fakeRedis(), jwtSecret: 'test' });
  const { body } = await request(app).post('/api/auth/register').send(person).expect(201);
  const authorization = `Bearer ${body.token}`;
  return {
    db,
    me: body.user,
    read: () => request(app).get('/api/users/me').set('Authorization', authorization),
    change: (data) => request(app).patch('/api/users/me').set('Authorization', authorization).send(data),
  };
}

test('shows my own profile', async () => {
  const { me, read } = await signUp();
  const res = await read().expect(200);
  assert.deepEqual(res.body, me);
});

test("changes my name, my bio and my role's own field", async () => {
  const { me, read, change } = await signUp();
  const changes = { name: 'Lina H.', bio: 'I like maths.', major: 'Data science' };
  const res = await change(changes).expect(200);
  assert.deepEqual(res.body, { ...me, ...changes });
  assert.deepEqual((await read()).body, res.body);
});

test('one change leaves the rest as it was', async () => {
  const { me, change } = await signUp();
  const res = await change({ bio: ' Hello ' }).expect(200);
  assert.deepEqual(res.body, { ...me, bio: 'Hello' });
});

test('the bio can be emptied again', async () => {
  const { change } = await signUp();
  await change({ bio: 'Hello' }).expect(200);
  const res = await change({ bio: '' }).expect(200);
  assert.equal(res.body.bio, '');
});

test('each role changes its own field', async () => {
  const { major, ...common } = lina;
  const teacher = await signUp({ ...common, role: 'teacher', speciality: 'Networks' });
  await teacher.change({ speciality: 'Security' }).expect(200);
  await teacher.change({ major: 'Maths' }).expect(400);
});

test('nothing else can change', async () => {
  const { me, read, change } = await signUp();
  for (const data of [{ email: 'new@horizon.tn' }, { role: 'teacher' }, { connections: ['id'] }, { passwordHash: 'x' }, { name: 'Lina', role: 'staff' }]) {
    const res = await change(data).expect(400);
    assert.deepEqual(res.body, { error: 'You can only change: name, major, bio' });
  }
  assert.deepEqual((await read()).body, me);
});

test('wrong values give 400', async () => {
  const { change } = await signUp();
  const wrong = [
    [{ name: '  ' }, 'Name must have 1 to 100 characters'],
    [{ name: 'a'.repeat(101) }, 'Name must have 1 to 100 characters'],
    [{ major: '' }, 'Major must have 1 to 100 characters'],
    [{ bio: 'a'.repeat(501) }, 'Bio must have 0 to 500 characters'],
    [{ bio: 42 }, 'Bio must have 0 to 500 characters'],
  ];
  for (const [data, error] of wrong) assert.deepEqual((await change(data).expect(400)).body, { error });
  await change({ bio: 'a'.repeat(500) }).expect(200);
});

test('a request without changes gives 400', async () => {
  const { change } = await signUp();
  for (const data of [undefined, {}]) await change(data).expect(400);
});

test('a token of an account that is gone gives 401', async () => {
  const { db, read, change } = await signUp();
  db.users.length = 0;
  await read().expect(401);
  await change({ bio: 'Hello' }).expect(401);
});