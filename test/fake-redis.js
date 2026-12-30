// Stands in for Redis: keeps the keys in a Map, and remembers the options of each one.
export function fakeRedis() {
  const keys = new Map();
  return {
    keys,
    async set(key, value, options) {
      keys.set(key, { value, options });
    },
    async exists(key) {
      return keys.has(key) ? 1 : 0;
    },
  };
}