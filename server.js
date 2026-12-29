// Minimal static server, because browsers will not load ES modules from file://.
// It listens on this computer only and serves only the app's own files.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = new URL('./', import.meta.url);
const TYPES = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8' };
const PUBLIC = /^\/(?:index\.html|styles\.css|src\/[a-z]+\.js)$/;

export const server = createServer(async (req, res) => {
  const path = (req.url ?? '/').split('?')[0];
  const file = path === '/' ? '/index.html' : path;
  if (!['GET', 'HEAD'].includes(req.method) || !PUBLIC.test(file)) {
    res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
    return;
  }
  try {
    const body = await readFile(new URL(`.${file}`, root));
    res.writeHead(200, {
      'content-type': TYPES[file.split('.').pop()],
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
  }
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 4173;
  server.on('error', (error) => {
    console.error(error.code === 'EADDRINUSE' ? `Port ${port} is in use. Try: PORT=4174 npm start` : error.message);
    process.exitCode = 1;
  });
  server.listen(port, '127.0.0.1', () => console.log(`KelasKu StudyOps: http://localhost:${port}`));
}
