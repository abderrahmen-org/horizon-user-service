import express from 'express';
import { checkSignUp } from './sign-up.js';
import { createToken, requireToken, revokeToken } from './tokens.js';
import { createUser, findById, findByPassword, toMe, updateUser } from './users.js';
import { checkChanges } from './profile.js';
import { forgetPerson, getPerson, searchPeople } from './people.js';
import { connect, disconnect,getConnections } from './connections.js';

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

  // The token can be valid while the account is gone, for example after the database was emptied.
  const sendMe = (res, user) => (user ? res.json(toMe(user)) : res.status(401).json({ error: 'Sign in to continue' }));

  app.get('/api/users/me', async (req, res) => {
    sendMe(res, await findById(db, req.token.sub));
  });

  app.patch('/api/users/me', async (req, res) => {
    const { error, changes } = checkChanges(req.token.role, req.body);
    if (error) return res.status(400).json({ error });

    const user = await updateUser(db, req.token.sub, changes);
    await forgetPerson(redis, req.token.sub);
    sendMe(res, user);
  });

  app.get('/api/users/search', async (req,res) => {
    res.json(await searchPeople(db, req.query.q, req.token.sub));
  })

  //Keep this below the other /api/users routes 
  app.get('/api/users/:id', async (req, res) => {
    const person = await getPerson(db, redis, req.params.id);
    if (!person) return res.status(404).json({ error: 'This person does not exist' });

    res.json(person);
  })
    // Both routes change me and the person in the address.
  const changeConnection = (change) => async (req, res) => {
    const [me, other] = [req.token.sub, req.params.id];
    if (me === other) return res.status(400).json({ error: "You can't connect with yourself" });
    if (!(await findById(db, other))) return res.status(404).json({ error: 'This person does not exist' });

    await change(db, redis, me, other);
    res.sendStatus(204);
  };

  app.post('/api/users/:id/connect', changeConnection(connect));
  app.delete('/api/users/:id/connect', changeConnection(disconnect));
  app.get('/api/users/:id/connections', async (req, res) => {
    const connections = await getConnections(db, redis, req.params.id);
    if (!connections) return res.status(404).json({ error: 'This person does not exist' });

    res.json(connections);
  })

  // Express sends every error here. The details go to our logs, never to the person.
  app.use((err, req, res, next) => {
    if (err.status < 500) return res.status(400).json({ error: 'The request is not valid' });
    console.error(err);
    res.status(500).json({ error: 'Something went wrong' });
  });

  return app;
}