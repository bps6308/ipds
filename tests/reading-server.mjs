import { createServer } from 'vite';
const server = await createServer({
  cacheDir: 'node_modules/.vite-reading',
  server: { host: '127.0.0.1', port: 5197, strictPort: true },
});
await server.listen();
