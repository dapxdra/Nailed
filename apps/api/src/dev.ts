import { createServer } from 'node:http';
import { buffer } from 'node:stream/consumers';
import { createApp } from './app.ts';
import { connect } from './db/client.ts';
import { GOOGLE_KEYS } from './google.ts';

// Local server. Vite sends it everything under /api.
const PORT = 8787;

const url = process.env['DATABASE_URL'];
if (!url) {
  console.error('DATABASE_URL is missing in .env.local: the game will work without connection.');
  process.exit(1);
}
const app = createApp({
  db: connect(url),
  secret: process.env['API_SECRET'] ?? 'only for development',
  googleKeys: GOOGLE_KEYS,
  now: () => new Date(),
});

createServer((request, response) => {
  void (async () => {
    const { method = 'GET', headers } = request;
    const hasBody = method !== 'GET' && method !== 'HEAD';
    const answer = await app.fetch(
      new Request(`http://localhost:${PORT}${request.url ?? '/'}`, {
        method,
        headers: Object.entries(headers).flatMap(([name, value]): [string, string][] =>
          typeof value === 'string' ? [[name, value]] : [],
        ),
        ...(hasBody && { body: new Uint8Array(await buffer(request)) }),
      }),
    );
    response.writeHead(answer.status, Object.fromEntries(answer.headers));
    response.end(Buffer.from(await answer.arrayBuffer()));
  })();
}).listen(PORT, '127.0.0.1', () => console.log(`API at http://localhost:${PORT}`));
