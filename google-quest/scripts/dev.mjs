// 本機測試伺服器：靜態檔＋ /api/*（資料存在 /tmp/google-quest-store，管理員密碼 admin1234）
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUB = path.join(ROOT, 'public');
process.env.ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin1234';
await import('./art-manifest.mjs');
const TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2'};
http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  let p = decodeURIComponent(u.pathname);
  try {
    if (p.startsWith('/api/')) {
      const f = path.join(ROOT, 'api', p.slice(5).replace(/[^a-z0-9_]/gi, '') + '.js');
      if (!fs.existsSync(f)) { res.statusCode = 404; return res.end('no api'); }
      const mod = await import(f + '?t=' + fs.statSync(f).mtimeMs);
      return await mod.default(req, res);
    }
    if (p.endsWith('/')) p += 'index.html';
    const fp = path.join(PUB, p);
    if (!fp.startsWith(PUB) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.statusCode = 404; return res.end('not found'); }
    res.setHeader('Content-Type', TYPES[path.extname(fp)] || 'application/octet-stream');
    fs.createReadStream(fp).pipe(res);
  } catch (e) { console.error(e); res.statusCode = 500; res.end('error'); }
}).listen(Number(process.argv[2] || 8640), '127.0.0.1', () => console.log('dev on', process.argv[2] || 8640));
