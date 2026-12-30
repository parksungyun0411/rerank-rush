// 의존성 없는 로컬 서버. GitHub Pages 처럼 하위 경로(/rerank-rush/)로 연다.
// 실행: npm start  (PORT 로 포트를 바꿀 수 있다)
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BASE = '/rerank-rush/';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };

export function serve(port) {
  const server = createServer(async (req, res) => {
    const { pathname } = new URL(req.url, 'http://localhost');
    if (!pathname.startsWith(BASE)) {
      res.writeHead(pathname === '/' ? 302 : 404, pathname === '/' ? { location: BASE } : {}).end();
      return;
    }
    const file = normalize(join(ROOT, decodeURIComponent(pathname.slice(BASE.length)) || 'index.html'));
    try {
      if (!file.startsWith(ROOT) || file.split(sep).includes('.git')) throw new Error('밖의 파일');
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  return new Promise((done) => server.listen(port, '127.0.0.1', () => done(server)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 4173);
  await serve(port);
  console.log(`http://127.0.0.1:${port}${BASE}`);
}
