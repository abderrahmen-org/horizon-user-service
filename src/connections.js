import { ObjectId } from 'mongodb';
import { forgetPerson } from './people.js';
import { findById } from './users.js';

const ONE_MINUTE = 60;
const savedKey = (id) => `connections:${id}`;

// The ids of someone's connections. post-service asks for them for every feed, so Redis keeps a copy.
// Answers null when there is nobody.
export async function getConnections(db, redis, id) {
  const saved = await redis.get(savedKey(id));
  if (saved) return JSON.parse(saved);

  const user = await findById(db, id);
  if (!user) return null;

  const connections = user.connections.map(String);
  await redis.set(savedKey(id), JSON.stringify(connections), { expiration: { type: 'EX', value: ONE_MINUTE } });
  return connections;
}

// A connection goes both ways, so each change is made to both people.
// Redis holds copies of their lists, and of their profiles with the number of connections. Those go too.
async function changeBoth(db, redis, change, id, otherId) {
  const changeOne = (person, connection) =>
    db.collection('users').updateOne({ _id: new ObjectId(person) }, { [change]: { connections: new ObjectId(connection) } });

  await Promise.all([changeOne(id, otherId), changeOne(otherId, id)]);
  await Promise.all([
    forgetPerson(redis, id),
    forgetPerson(redis, otherId),
    redis.del(savedKey(id)),
    redis.del(savedKey(otherId)),
  ]);
}

// $addToSet adds only what isn't in the list yet, so connecting twice counts once.
export const connect = (db, redis, id, otherId) => changeBoth(db, redis, '$addToSet', id, otherId);
export const disconnect = (db, redis, id, otherId) => changeBoth(db, redis, '$pull', id, otherId);