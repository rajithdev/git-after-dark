// Development server. Serves web/ at the root and src/ beside it, the same shape as the published site.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)), types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png', '.gif': 'image/gif' };
export function serve(port = 4173) {
  const server = createServer(async (req, res) => {
    let path;
    try { path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)); } catch { res.writeHead(400).end(); return; }
    if (path.endsWith('/')) path += 'index.html';
    const file = path.startsWith('/src/') ? join(root, path) : join(root, 'web', path);
    if (!file.startsWith(path.startsWith('/src/') ? join(root, 'src') : join(root, 'web'))) { res.writeHead(403).end(); return; }
    try { const body = await readFile(file); res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(body); }
    catch { res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found'); }
  });
  return new Promise((ok, fail) => { server.once('error', fail); server.listen(port, '127.0.0.1', () => ok(server)); });
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const port = Number(process.env.PORT) || 4173; await serve(port); console.log(`Git After Dark on http://localhost:${port}`); }
