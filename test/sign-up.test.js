import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkSignUp } from '../src/sign-up.js';

const lina = {
  email: 'lina@horizon.tn',
  password: 'password',
  name: 'Lina Haddad',
  role: 'student',
  major: 'Computer science',
};
// Lina's data with some values changed.
const errorFor = (changes) => checkSignUp({ ...lina, ...changes }).error;

test('accepts a person of each role', () => {
  const { major, ...common } = lina;
  const people = [
    lina,
    { ...common, role: 'staff', adminRole: 'Library' },
    { ...common, role: 'teacher', speciality: 'Networks' },
  ];
  for (const person of people) assert.deepEqual(checkSignUp(person), { person });
});

test('refuses an unknown role', () => {
  for (const role of [undefined, '', 'admin', 'Student', 'toString', ['student']]) {
    assert.equal(errorFor({ role }), 'Role must be student, staff or teacher');
  }
});

test('the name has 1 to 100 characters', () => {
  for (const name of [undefined, '', '   ', 42, 'a'.repeat(101)]) {
    assert.equal(errorFor({ name }), 'Name must have 1 to 100 characters');
  }
  for (const name of ['a', 'a'.repeat(100)]) assert.equal(errorFor({ name }), undefined);
});

test("the role's own field has 1 to 100 characters", () => {
  for (const value of [undefined, '', '   ', 'a'.repeat(101)]) {
    assert.equal(errorFor({ major: value }), 'Major must have 1 to 100 characters');
    assert.equal(errorFor({ role: 'staff', adminRole: value }), 'Role in the administration must have 1 to 100 characters');
    assert.equal(errorFor({ role: 'teacher', speciality: value }), 'Speciality must have 1 to 100 characters');
  }
  for (const major of ['a', 'a'.repeat(100)]) assert.equal(errorFor({ major }), undefined);
});

test('the email is a valid address', () => {
  for (const email of [undefined, '', 'lina', 'lina@', '@horizon.tn', 'lina@horizon', 'li na@horizon.tn', 'a@b@horizon.tn']) {
    assert.equal(errorFor({ email }), 'Email is not valid');
  }
});

test('the email has 200 characters at most', () => {
  const end = '@horizon.tn';
  assert.equal(errorFor({ email: 'a'.repeat(200 - end.length) + end }), undefined);
  assert.equal(errorFor({ email: 'a'.repeat(201 - end.length) + end }), 'Email must have 200 characters at most');
});

test('the password has 8 to 72 characters', () => {
  for (const password of [undefined, 12345678, 'a'.repeat(7), 'a'.repeat(73)]) {
    assert.equal(errorFor({ password }), 'Password must have 8 to 72 characters');
  }
  for (const password of ['a'.repeat(8), 'a'.repeat(72)]) assert.equal(errorFor({ password }), undefined);
});

test('tidies the text, but never the password', () => {
  const { person } = checkSignUp({ ...lina, email: ' Lina@Horizon.TN ', name: ' Lina Haddad ', password: ' password ' });
  assert.equal(person.email, 'lina@horizon.tn');
  assert.equal(person.name, 'Lina Haddad');
  assert.equal(person.password, ' password ');
});

test("leaves out fields that don't belong to a sign-up", () => {
  assert.deepEqual(checkSignUp({ ...lina, speciality: 'Networks', connections: ['someone'] }), { person: lina });
});

test('refuses a request without data', () => {
  for (const data of [undefined, null, {}]) assert.ok(checkSignUp(data).error);
});