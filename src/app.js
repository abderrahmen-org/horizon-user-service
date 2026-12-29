import express from 'express';
import { checkSignUp } from './sign-up.js';
import { createUser, toMe } from './users.js';

// Builds the HTTP app. server.js starts it with the real connections, and the tests pass in stand-ins.
export function createApp({ db, redis }) {
  const app = express();
  app.use(express.json());

  app.get('/health', (req, res) => res.json({ status: 'ok' }));

  app.post('/api/auth/register', async (req, res) => {
    const { error, person } = checkSignUp(req.body);
    if (error) return res.status(400).json({ error });

    const user = await createUser(db, person);
    if (!user) return res.status(409).json({ error: 'Email is already used' });

    res.status(201).json({ user: toMe(user) });
  });

  // Express sends every error here. The details go to our logs, never to the person.
  app.use((err, req, res, next) => {
    if (err.status < 500) return res.status(400).json({ error: 'The request is not valid' });
    console.error(err);
    res.status(500).json({ error: 'Something went wrong' });
  });

  return app;
}