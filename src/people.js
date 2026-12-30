import { findById, toPerson } from './users.js';

const FIVE_MINUTES = 5 * 60;
const savedKey = (id) => `user:${id}`;

// Someone's profile. The copy in Redis is used first, so popular profiles don't ask MongoDB every time.
// Answers null when there is nobody.
export async function getPerson(db, redis, id) {
  const saved = await redis.get(savedKey(id));
  if (saved) return JSON.parse(saved);

  const user = await findById(db, id);
  if (!user) return null;

  const person = toPerson(user);
  await redis.set(savedKey(id), JSON.stringify(person), { expiration: { type: 'EX', value: FIVE_MINUTES } });
  return person;
}

// Call this after every change to a person, so that nobody sees the old profile.
export function forgetPerson(redis, id) {
  return redis.del(savedKey(id));
}