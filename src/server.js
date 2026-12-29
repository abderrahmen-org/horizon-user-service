import { createApp } from './app.js';
import { readConfig } from './config.js';

let config;
try {
  config = readConfig(process.env);
} catch (err) {
  console.error(err.message);
  process.exit(1);
}

const server = createApp().listen(config.port, (err) => {
  if (err) throw err;
  console.log(`user-service listening on ${config.port}`);
});
// Docker and Kubernetes send SIGTERM before they stop a container: finish the open requests first.
process.on('SIGTERM', () => server.close(() => process.exit(0)));
