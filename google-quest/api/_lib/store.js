// 資料存放：線上用 Vercel Blob（私有），本機測試用資料夾。
import fs from 'node:fs/promises';
import path from 'node:path';
const LOCAL = !process.env.BLOB_READ_WRITE_TOKEN;
const DIR = process.env.LOCAL_STORE || '/tmp/google-quest-store';
let blob = null;
async function B() { if (!blob) blob = await import('@vercel/blob'); return blob; }

export async function getBuf(p) {
  if (LOCAL) { try { return await fs.readFile(path.join(DIR, p)); } catch { return null; } }
  const {get} = await B();
  try {
    const r = await get(p, {access: 'private', useCache: false});
    if (!r || r.statusCode !== 200) return null;
    return Buffer.from(await new Response(r.stream).arrayBuffer());
  } catch (e) { if (/not.?found/i.test(String(e && (e.name + e.message)))) return null; throw e; }
}
export async function putBuf(p, buf, type = 'application/octet-stream') {
  if (LOCAL) { await fs.mkdir(path.dirname(path.join(DIR, p)), {recursive: true}); await fs.writeFile(path.join(DIR, p), buf); return; }
  const {put} = await B();
  await put(p, buf, {access: 'private', allowOverwrite: true, addRandomSuffix: false, contentType: type, cacheControlMaxAge: 60});
}
export async function getJson(p) { const b = await getBuf(p); if (!b) return null; try { return JSON.parse(b.toString('utf8')); } catch { return null; } }
export const putJson = (p, o) => putBuf(p, Buffer.from(JSON.stringify(o)), 'application/json');
export async function del(p) {
  if (LOCAL) { try { await fs.unlink(path.join(DIR, p)); } catch { } return; }
  const {del: d, head} = await B(); try { const h = await head(p); await d(h.url); } catch { }
}
// 列出某個前綴底下的檔案：[{pathname, at}]
export async function list(prefix) {
  if (LOCAL) {
    const out = []; const root = path.join(DIR, prefix);
    async function walk(d) { let es = []; try { es = await fs.readdir(d, {withFileTypes: true}); } catch { return; }
      for (const e of es) { const f = path.join(d, e.name); if (e.isDirectory()) await walk(f); else { const s = await fs.stat(f); out.push({pathname: path.relative(DIR, f).split(path.sep).join('/'), at: s.mtimeMs}); } } }
    const base = prefix.endsWith('/') ? root : path.dirname(root);
    await walk(base); return out.filter(x => x.pathname.startsWith(prefix));
  }
  const {list: l} = await B(); const out = []; let cursor;
  do { const r = await l({prefix, cursor, limit: 1000}); r.blobs.forEach(b => out.push({pathname: b.pathname, at: new Date(b.uploadedAt).getTime()})); cursor = r.hasMore ? r.cursor : null; } while (cursor);
  return out;
}
