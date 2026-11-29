import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2',
  '.json': 'application/json', '.xml': 'application/xml', '.txt': 'text/plain',
};

export function serve(directory, port = 4400) {
  const root = path.resolve(directory);
  const server = http.createServer((request, response) => {
    let requested;
    try { requested = decodeURIComponent(new URL(request.url, 'http://localhost').pathname); }
    catch { response.writeHead(400).end('Bad request'); return; }
    const candidate = path.resolve(root, '.' + requested);
    const relative = path.relative(root, candidate);
    if (relative.startsWith('..') || path.isAbsolute(relative)) { response.writeHead(403).end(); return; }
    const options = [candidate, path.join(candidate, 'index.html'), candidate + '.html'];
    const target = options.find(file => { try { return fs.statSync(file).isFile(); } catch { return false; } });
    const file = target || path.join(root, '404.html');
    if (!fs.existsSync(file)) { response.writeHead(404).end('Page not found'); return; }
    response.writeHead(target ? 200 : 404, {
      'Content-Type': mime[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    fs.createReadStream(file).pipe(response);
  });
  return new Promise(resolve => server.listen(port, '127.0.0.1', () => resolve(server)));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const server = await serve(process.argv[2] || 'dist', Number(process.argv[3] || 4400));
  console.log(`Production preview: http://127.0.0.1:${server.address().port}/`);
}
