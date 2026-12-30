import express from 'express';
import { checkSignUp } from './sign-up.js';
import { createToken, requireToken, revokeToken } from './tokens.js';
import { createUser, findByPassword, toMe } from './users.js';

// Builds the HTTP app. server.js starts it with the real connections, and the tests pass in stand-ins.
export function createApp({ db, redis, jwtSecret }) {
  const app = express();
  app.use(express.json());

   // Signing up and signing in both answer with this.
  const session = (user) => ({ token: createToken(user, jwtSecret), user: toMe(user) });

  app.get('/health', (req, res) => res.json({ status: 'ok' }));

  app.post('/api/auth/register', async (req, res) => {
    const { error, person } = checkSignUp(req.body);
    if (error) return res.status(400).json({ error });

    const user = await createUser(db, person);
    if (!user) return res.status(409).json({ error: 'Email is already used' });

    res.status(201).json(session(user));
  });

  app.post('/api/auth/login', async (req, res) => {
    const user = await findByPassword(db, req.body);
    if (!user) return res.status(401).json({ error: 'Wrong email or password' });

    res.json(session(user));
  });
  
  const signedIn = requireToken(jwtSecret, redis);

  app.post('/api/auth/logout', signedIn, async (req, res) => {
    await revokeToken(redis, req.token);
    res.sendStatus(204);
  });

  // Every route about people needs a token.
  app.use('/api/users', signedIn);

  // Express sends every error here. The details go to our logs, never to the person.
  app.use((err, req, res, next) => {
    if (err.status < 500) return res.status(400).json({ error: 'The request is not valid' });
    console.error(err);
    res.status(500).json({ error: 'Something went wrong' });
  });

  return app;
}