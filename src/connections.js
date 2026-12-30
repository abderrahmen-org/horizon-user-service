import { ObjectId } from 'mongodb';
import { forgetPerson } from './people.js';

// A connection goes both ways, so each change is made to both people.
// Their saved profiles show how many connections they have, so those copies go too.
async function changeBoth(db, redis, change, id, otherId) {
  const changeOne = (person, connection) =>
    db.collection('users').updateOne({ _id: new ObjectId(person) }, { [change]: { connections: new ObjectId(connection) } });

  await Promise.all([changeOne(id, otherId), changeOne(otherId, id)]);
  await Promise.all([forgetPerson(redis, id), forgetPerson(redis, otherId)]);
}

// $addToSet adds only what isn't in the list yet, so connecting twice counts once.
export const connect = (db, redis, id, otherId) => changeBoth(db, redis, '$addToSet', id, otherId);
export const disconnect = (db, redis, id, otherId) => changeBoth(db, redis, '$pull', id, otherId);