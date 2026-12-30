import { findById, toPerson } from './users.js';
import { ObjectId } from 'mongodb';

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
// Signs such as "." and "*" mean something special in a pattern. A "\" in front makes them ordinary characters.
const asPlainText = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Finds up to 20 people whose name contains the text, in upper or lower case, and never the person who asks.
export async function searchPeople(db, text, myId) {
  if (typeof text !== 'string' || !text.trim()) return [];
  const users = await db
    .collection('users')
    .find({ name: { $regex: asPlainText(text.trim()), $options: 'i' }, _id: { $ne: new ObjectId(myId) } })
    .sort({ name: 1 })
    .limit(20)
    .toArray();
  return users.map(toPerson);
}