import express from 'express';

// Builds the HTTP app. server.js starts it with the real connections, and the tests pass in stand-ins.
export function createApp({ db, redis }) {
  const app = express();
  app.get('/health', (req, res) => res.json({ status: 'ok' }));
  return app;
}