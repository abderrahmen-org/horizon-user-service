import bcrypt from 'bcrypt';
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

// My own profile, as API.md describes it. It names every field, so the password hash can't slip it 
export function toMe(user) {
    const field = ROLE_FIELDS[user.role];
    return {
        id: String(user._id),
        name: user.name,
        role: user.role,
        [field]: user[field],
        bio: user.bio,
        connectionCount: user.connections.length,
        email: user.email,
        connections: user.connections.map(String),
    };
}