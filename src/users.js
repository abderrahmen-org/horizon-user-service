import bcrypt from 'bcrypt';
import { ObjectId } from 'mongodb'
import { ROLE_FIELDS } from './sign-up.js';

// MongoDB itself refuses a second person with the same email, even when both sign-up at the same moment. 

export function prepareUsers(db) {
    return db.collection('users').createIndex({ email: 1}, {unique: true});
}

// Saves a new person. Answers null when the email is already used. 
export async function createUser(db, { password, ...person }) {
    const user = {
        ...person,
        passwordHash: await bcrypt.hash(password, 10),
        bio: '',
        connections: [],
        createdAt: new Date(),
    };
    try {
        const { insertedId } = await db.collection('users').insertOne(user);
        return { ...user, _id: insertedId};
    } catch (err) {
        if (err.code === 11000) return null; // MongoDB's code for a duplicate 
        throw err;
    }
}

// Compared when nobody has the email, so that a wrong email takes as long as a wrong password.
const nobodyHash = bcrypt.hash('nobody', 10);

// Finds the person with this email and password. Answers null when one of them is wrong.
export async function findByPassword(db, { email, password } = {}) {
  if (typeof email !== 'string' || typeof password !== 'string') return null;
  const user = await db.collection('users').findOne({ email: email.trim().toLowerCase() });
  const matches = await bcrypt.compare(password, user ? user.passwordHash : await nobodyHash);
  return user && matches ? user : null;
}

// Finds a person by id. Answers null when there is nobody, also when the id can't be one of ours.
export async function findById(db, id) {
  if (!/^[0-9a-f]{24}$/.test(id)) return null;
  return db.collection('users').findOne({ _id: new ObjectId(id) });
}

// Saves the changes, and answers with the person as they are now.
export function updateUser(db, id, changes) {
  return db.collection('users').findOneAndUpdate({ _id: new ObjectId(id) }, { $set: changes }, { returnDocument: 'after' });
}

// What everyone who is signed in can see of a person. It names every field, so nothing private can slip in.
export function toPerson(user) {
  const field = ROLE_FIELDS[user.role];
  return {
    id: String(user._id),
    name: user.name,
    role: user.role,
    [field]: user[field],
    bio: user.bio,
    connectionCount: user.connections.length,
  };
}

// My own profile: the same, plus what only I can see.
export function toMe(user) {
  return { ...toPerson(user), email: user.email, connections: user.connections.map(String) };
}