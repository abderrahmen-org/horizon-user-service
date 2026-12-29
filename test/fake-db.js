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
  const collection = {
    async insertOne(user) {
      if (users.some((other) => other.email === user.email)) {
        throw Object.assign(new Error('duplicate key'), { code: 11000 });
      }
      const insertedId = `id-${users.length + 1}`;
      users.push({ ...user, _id: insertedId });
      return { insertedId };
    },
    async findOne({ email }) {
      return users.find((user) => user.email === email) ?? null;
    },
  };
  return { users, collection: () => collection };
}