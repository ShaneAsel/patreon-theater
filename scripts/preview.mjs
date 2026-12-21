import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
const root = process.cwd();
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
};
http
  .createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      let p = url.pathname;
      if (p === '/' || p.startsWith('/posts/') || p === '/feed') p = '/tests/fixture.html';
      const file = path.resolve(root, '.' + decodeURIComponent(p));
      const fixtureFiles = ['tests/fixture.html', 'tests/fixture.js', 'dist/content.js', 'dist/content.css'];
      if (!fixtureFiles.includes(path.relative(root, file))) throw Error();
      const data = await readFile(file);
      res.writeHead(200, {
        'Content-Type': types[path.extname(file)] || 'application/octet-stream',
      });
      res.end(data);
    } catch {
      res.writeHead(404);
      res.end('Not found');
    }
  })
  .listen(4317, '127.0.0.1', () => console.log('Fixture: http://127.0.0.1:4317/posts/demo-1'));
