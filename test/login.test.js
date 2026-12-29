import { test } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { fakeDb, lina } from './fake-db.js';

const { email, password } = lina;

// An app where Lina already has an account.
async function appWithLina() {
  const app = createApp({ db: fakeDb(), redis: {}, jwtSecret: 'test' });
  const signUp = await request(app).post('/api/auth/register').send(lina).expect(201);
  return { signUp, login: (data) => request(app).post('/api/auth/login').send(data) };
}

test('the right email and password give a token and my profile', async () => {
  const { signUp, login } = await appWithLina();
  const res = await login({ email, password }).expect(200);
  assert.deepEqual(res.body.user, signUp.body.user);
  assert.ok(jwt.verify(res.body.token, 'test'));
});

test('the case of the email does not matter', async () => {
  const { login } = await appWithLina();
  await login({ email: 'LINA@Horizon.tn', password }).expect(200);
});

test('a wrong password and an unknown email give the same answer', async () => {
  const { login } = await appWithLina();
  for (const data of [{ email, password: 'wrong password' }, { email: 'omar@horizon.tn', password }]) {
    const res = await login(data).expect(401);
    assert.deepEqual(res.body, { error: 'Wrong email or password' });
  }
});

test('missing data, or data that is not text, is refused too', async () => {
  const { login } = await appWithLina();
  for (const data of [undefined, {}, { email }, { email: { $ne: null }, password }, { email, password: 12345678 }]) {
    await login(data).expect(401);
  }
});

test('signing up and signing in give a token as API.md describes it', async () => {
  const { signUp, login } = await appWithLina();
  const signIn = await login({ email, password }).expect(200);
  const [first, second] = [signUp, signIn].map((res) => jwt.verify(res.body.token, 'test', { algorithms: ['HS256'] }));
  for (const token of [first, second]) {
    assert.equal(token.sub, signUp.body.user.id);
    assert.equal(token.name, 'Lina Haddad');
    assert.equal(token.role, 'student');
    assert.equal(token.exp - token.iat, 24 * 60 * 60);
  }
  assert.notEqual(first.jti, second.jti);
});

test('a broken database gives 500, without the details', async (t) => {
  t.mock.method(console, 'error', () => {});
  const db = { collection: () => ({ findOne: async () => { throw new Error('secret details'); } }) };
  const app = createApp({ db, redis: {}, jwtSecret: 'test' });
  const res = await request(app).post('/api/auth/login').send({ email, password }).expect(500);
  assert.deepEqual(res.body, { error: 'Something went wrong' });
});