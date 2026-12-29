import { test } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcrypt';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { prepareUsers } from '../src/users.js';

const lina = {
  email: 'lina@horizon.tn',
  password: 'password',
  name: 'Lina Haddad',
  role: 'student',
  major: 'Computer science',
};

// Stands in for MongoDB: keeps the people in a list, and refuses a second one with the same email.
function fakeDb() {
  const users = [];
  const collection = {
    async insertOne(user) {
      if (users.some((other) => other.email === user.email)) {
        throw Object.assign(new Error('duplicate key'), { code: 11000 });
      }
      users.push(user);
      return { insertedId: `id-${users.length}` };
    },
  };
  return { users, collection: () => collection };
}

const register = (db, data) => request(createApp({ db, redis: {} })).post('/api/auth/register').send(data);

test('creates an account and answers with my profile', async () => {
  const res = await register(fakeDb(), lina).expect(201);
  assert.deepEqual(res.body, {
    user: {
      id: 'id-1',
      name: 'Lina Haddad',
      role: 'student',
      major: 'Computer science',
      bio: '',
      connectionCount: 0,
      email: 'lina@horizon.tn',
      connections: [],
    },
  });
});

test('stores the password only as a bcrypt hash', async () => {
  const db = fakeDb();
  await register(db, lina).expect(201);
  const [saved] = db.users;
  assert.equal(saved.password, undefined);
  assert.ok(await bcrypt.compare('password', saved.passwordHash));
});

test('wrong data gives 400, and saves nobody', async () => {
  const db = fakeDb();
  const res = await register(db, { ...lina, password: 'short' }).expect(400);
  assert.deepEqual(res.body, { error: 'Password must have 8 to 72 characters' });
  assert.equal(db.users.length, 0);
});

test('a request that is not JSON gives 400', async () => {
  const res = await register(fakeDb(), '{ oops').type('json').expect(400);
  assert.deepEqual(res.body, { error: 'The request is not valid' });
});

test('an email that is already used gives 409, in any case', async () => {
  const db = fakeDb();
  await register(db, lina).expect(201);
  const res = await register(db, { ...lina, email: 'LINA@horizon.tn' }).expect(409);
  assert.deepEqual(res.body, { error: 'Email is already used' });
});

test('two sign-ups at the same moment create one account', async () => {
  const db = fakeDb();
  const answers = await Promise.all([register(db, lina), register(db, lina)]);
  assert.deepEqual(answers.map((res) => res.status).sort(), [201, 409]);
  assert.equal(db.users.length, 1);
});

test('asks MongoDB to keep every email unique', async () => {
  const calls = [];
  await prepareUsers({ collection: (name) => ({ createIndex: (...args) => calls.push([name, ...args]) }) });
  assert.deepEqual(calls, [['users', { email: 1 }, { unique: true }]]);
});

test('a broken database gives 500, without the details', async (t) => {
  t.mock.method(console, 'error', () => {});
  const db = { collection: () => ({ insertOne: async () => { throw new Error('secret details'); } }) };
  const res = await register(db, lina).expect(500);
  assert.deepEqual(res.body, { error: 'Something went wrong' });
});