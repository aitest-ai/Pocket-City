// 帳號、名冊、開放單元、進度的存取（資料都在 Vercel Blob 私有空間，本機在 /tmp/google-quest-store）
import crypto from 'node:crypto';
import {getJson, putJson} from './store.js';
const SECRET = () => process.env.SESSION_SECRET || 'dev-secret-change-me';
const b64 = s => Buffer.from(s).toString('base64url');
export function sign(p, hours = 12) {
  const body = b64(JSON.stringify({...p, e: Date.now() + hours * 3600e3}));
  return body + '.' + crypto.createHmac('sha256', SECRET()).update(body).digest('base64url');
}
export function verify(tok) {
  if (!tok || !String(tok).includes('.')) return null;
  const [body, sig] = String(tok).split('.');
  const want = crypto.createHmac('sha256', SECRET()).update(body).digest('base64url');
  if (!sig || sig.length !== want.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want))) return null;
  try { const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')); return p.e > Date.now() ? p : null; } catch { return null; }
}
export const who = req => verify(String(req.headers.authorization || '').replace(/^Bearer\s+/i, '') || new URL(req.url, 'http://x').searchParams.get('tok'));

const hash = (pw, salt) => crypto.scryptSync(String(pw), salt, 32).toString('hex');
export const mkPw = pw => { const salt = crypto.randomBytes(8).toString('hex'); return {salt, hash: hash(pw, salt)}; };
export const checkPw = (rec, pw) => { if (!rec) return false; const a = Buffer.from(hash(pw, rec.salt)), b = Buffer.from(rec.hash); return a.length === b.length && crypto.timingSafeEqual(a, b); };

export const SCHOOL = '東新國小';
const ACC = 'config/accounts.json';
// 民國學年度：8 月起算新學年
export const thisYear = () => { const d = new Date(); return String(d.getFullYear() - 1911 - (d.getMonth() < 7 ? 1 : 0)); };
export async function accounts() {
  const a = (await getJson(ACC)) || {};
  a.teachers = a.teachers || []; a.owners = a.owners || {}; a.school = SCHOOL; a.year = a.year || thisYear();
  a.years = [...new Set([...(a.years || []), a.year])].sort(); return a;
}
export const saveAccounts = a => putJson(ACC, a);
export const adminRec = a => a.admin || (process.env.ADMIN_PASSWORD ? {salt: 'init', hash: hash(process.env.ADMIN_PASSWORD, 'init')} : null);
export const YEAR_OK = y => /^\d{2,3}$/.test(String(y));
export const CLS_OK = c => typeof c === 'string' && c.length > 0 && c.length <= 20 && !/[\\/|?#%]/.test(c);
export async function roster(year) { const r = (await getJson(`roster/${year}.json`)) || {}; r.entries = r.entries || []; return r; }
export const saveRoster = (year, r) => putJson(`roster/${year}.json`, r);
export const ownKey = (year, cls) => `${year}|${cls}`;
export async function openOf(year, cls) { return (await getJson(`open/${year}/${cls}.json`)) || {}; }
export const saveOpen = (year, cls, o) => putJson(`open/${year}/${cls}.json`, o);
export const progPath = (year, cls, seat) => `prog/${year}/${cls}/${seat}.json`;
// 老師能管的班級（管理員是 null＝全部）
export const canCls = (a, au, year, cls) => au.r === 'a' || a.owners[ownKey(year, cls)] === au.u;
