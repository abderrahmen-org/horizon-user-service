import { ObjectId } from 'mongodb';

export const lina = {
  email: 'lina@horizon.tn',
  password: 'password',
  name: 'Lina Haddad',
  role: 'student',
  major: 'Computer science',
};

// Stands in for MongoDB: keeps the people in a list, and refuses a second one with the same email.
export function fakeDb() {
  const users = [];
  const find = (filter) => users.find((user) => Object.keys(filter).every((key) => String(user[key]) === String(filter[key])));
  const collection = {
    async insertOne(user) {
      if (find({ email: user.email })) throw Object.assign(new Error('duplicate key'), { code: 11000 });
      const insertedId = new ObjectId();
      users.push({ ...user, _id: insertedId });
      return { insertedId };
    },
    async findOne(filter) {
      return find(filter) ?? null;
    },
    // Understands only the search by name: { name: { $regex, $options }, _id: { $ne } }.
    find({ name, _id }) {
      const pattern = new RegExp(name.$regex, name.$options);
      let found = users.filter((user) => pattern.test(user.name) && String(user._id) !== String(_id.$ne));
      const cursor = {
        sort: () => { found.sort((a, b) => (a.name < b.name ? -1 : 1)); return cursor; },
        limit: (count) => { found = found.slice(0, count); return cursor; },
        toArray: async () => found,
      };
      return cursor;
    },
    // Understands only adding to a list and taking out of it.
    async updateOne(filter, { $addToSet, $pull }) {
      const user = find(filter);
      const { connections: id } = $addToSet ?? $pull;
      const others = user.connections.filter((other) => String(other) !== String(id));
      user.connections = $addToSet ? [...others, id] : others;
    },
    async findOneAndUpdate(filter, { $set }) {
      const user = find(filter);
      return user ? Object.assign(user, $set) : null;
    },
  };
  return { users, collection: () => collection };
}