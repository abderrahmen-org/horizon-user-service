import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ObjectId } from 'mongodb';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { fakeDb, lina } from './fake-db.js';
import { fakeRedis } from './fake-redis.js';

// Lina searches among people with these names. Answers with the whole list that she gets.
async function search(names, query) {
  const db = fakeDb();
  const app = createApp({ db, redis: fakeRedis(), jwtSecret: 'test' });
  const { body } = await request(app).post('/api/auth/register').send(lina).expect(201);
  for (const name of names) {
    db.users.push({ _id: new ObjectId(), email: name, passwordHash: 'x', name, role: 'teacher', speciality: 'Networks', bio: '', connections: [] });
  }
  const res = await request(app).get('/api/users/search').query(query).set('Authorization', `Bearer ${body.token}`).expect(200);
  return res.body;
}
const namesFor = async (names, q) => (await search(names, { q })).map((person) => person.name);

test('part of a name is enough, in upper or lower case', async () => {
  const names = ['Karim Haddad', 'Omar Chaabane', 'Sonia Jaziri'];
  assert.deepEqual(await namesFor(names, 'ha'), ['Karim Haddad', 'Omar Chaabane']);
  assert.deepEqual(await namesFor(names, 'HADD'), ['Karim Haddad']);
  assert.deepEqual(await namesFor(names, ' sonia '), ['Sonia Jaziri']);
  assert.deepEqual(await namesFor(names, 'nobody'), []);
});

test('I never find myself', async () => {
  assert.deepEqual(await namesFor(['Lina Trabelsi'], 'lina'), ['Lina Trabelsi']);
});

test('answers with 20 people at most, in alphabetical order', async () => {
  const names = Array.from({ length: 25 }, (_, i) => `Person ${String.fromCharCode(65 + i)}`);
  assert.deepEqual(await namesFor(names.toReversed(), 'person'), names.slice(0, 20));
});

test('signs count as ordinary characters', async () => {
  const names = ['Omar', 'O. Said', 'A*', 'C++ (club)', 'back\\slash'];
  assert.deepEqual(await namesFor(names, '.'), ['O. Said']);
  assert.deepEqual(await namesFor(names, '*'), ['A*']);
  assert.deepEqual(await namesFor(names, '+ ('), ['C++ (club)']);
  assert.deepEqual(await namesFor(names, '\\'), ['back\\slash']);
  assert.deepEqual(await namesFor(names, '.*'), []);
});

test('an empty search finds nobody', async () => {
  for (const query of [{}, { q: '' }, { q: '  ' }, { q: ['a', 'b'] }]) assert.deepEqual(await search(['Omar'], query), []);
});

test('shows only what everyone can see', async () => {
  const [person] = await search(['Omar Said'], { q: 'omar' });
  assert.deepEqual(Object.keys(person), ['id', 'name', 'role', 'speciality', 'bio', 'connectionCount']);
});