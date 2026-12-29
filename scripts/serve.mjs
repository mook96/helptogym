// Tiny static server for local development: npm run dev. Mirrors how Cloudflare serves site/.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../site');
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml' };
const isFile = f => { try { return fs.statSync(f).isFile(); } catch { return false; } };
export const serve = (port, extra) => http.createServer((q, r) => {
  if (extra?.(q, r)) return;
  let p; try { p = decodeURIComponent(new URL(q.url, 'http://x').pathname); } catch { r.writeHead(400).end(); return; }
  const f = path.join(root, p === '/' ? 'index.html' : p);
  if (!f.startsWith(root + path.sep)) { r.writeHead(403).end(); return; }
  const hit = [f, f + '.html'].find(isFile), file = hit || path.join(root, '404.html');
  r.writeHead(hit ? 200 : 404, { 'content-type': types[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(file).on('error', () => r.end()).pipe(r);
}).listen(port, '127.0.0.1');
if (process.argv[1] === fileURLToPath(import.meta.url)) { const port = process.env.PORT || 5174; serve(port).on('listening', () => console.log(`http://localhost:${port}`)); }
