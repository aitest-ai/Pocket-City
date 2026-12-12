// 學生端 API：名冊（登入用）、登入、已開放的單元、單元內容、進度、全班星星
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {getJson, putJson} from './_lib/store.js';
import {sign, who, accounts, roster, openOf, progPath, canCls, YEAR_OK, CLS_OK} from './_lib/auth.js';
import {UNITS, unitById} from './_lib/catalog.js';
import {send, body, q} from './_lib/http.js';
const UNIT_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'units');
const sortCls = (a, b) => a.localeCompare(b, 'zh-Hant', {numeric: true});
const tries = {};
const err = (res, code, error, fix) => send(res, code, {error, fix});
const blankProg = () => ({levels: {}});
const LV = /^u\d{1,2}\.l\d{1,2}$/;

// 全班進度彙整（學生地圖上的全班星星、投影畫面共用）
export async function classStars(year, cls, rost) {
  const list = rost.entries.filter(e => e.cls === cls);
  const progs = await Promise.all(list.map(e => getJson(progPath(year, cls, e.seat))));
  return list.map((e, i) => ({seat: e.seat, levels: (progs[i] || blankProg()).levels}));
}

export default async function handler(req, res) {
  const Q = q(req), a = Q.a;
  try {
    if (a === 'roster') { // 只給班級、座號、姓名，不給學號
      const acc = await accounts(), r = await roster(acc.year), by = {};
      r.entries.forEach(e => { (by[e.cls] = by[e.cls] || []).push({seat: e.seat, name: e.name}); });
      return send(res, 200, {school: acc.school, year: acc.year, classes: Object.keys(by).sort(sortCls).map(c => ({cls: c, students: by[c].sort((x, y) => x.seat - y.seat)}))});
    }
    if (a === 'login' && req.method === 'POST') {
      const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0];
      const t = tries[ip] || {n: 0, at: Date.now()}; if (Date.now() - t.at > 60000) { t.n = 0; t.at = Date.now(); } t.n++; tries[ip] = t;
      if (t.n > 60) return err(res, 429, '這台電腦試太多次了', '等一分鐘再試。如果是全班同時登入，請老師告訴管理員。');
      const b = await body(req), acc = await accounts(), r = await roster(acc.year);
      const e = r.entries.find(x => x.cls === b.cls && String(x.seat) === String(b.seat));
      if (!e) return err(res, 400, '還沒選好班級和名字', '先在上面兩個選單選班級，再選自己的名字。');
      const sid = String(b.sid || '').trim().replace(/\s/g, '').toLowerCase();
      if (!sid) return err(res, 400, '還沒輸入學號', '在框框裡打你的學號。');
      if (sid !== String(e.sid).toLowerCase()) return err(res, 401, '學號不對喔', '再看一次學號，或請老師幫你查。');
      return send(res, 200, {token: sign({r: 's', y: acc.year, cls: e.cls, seat: e.seat, name: e.name}, 24 * 7), name: e.name, cls: e.cls, seat: e.seat});
    }
    const me = who(req);
    if (!me) return err(res, 401, '登入過期了', '重新選名字、輸入學號登入。');

    // 單元內容（JavaScript）：學生只拿得到已開放的；老師預覽可拿全部
    if (a === 'unit') {
      const u = unitById(String(Q.id || ''));
      if (!u || !u.ready) return err(res, 404, '這個單元還在製作中', '');
      if (me.r === 's') { const o = await openOf(me.y, me.cls); if (!o[u.id]) return err(res, 403, '這個單元還沒開放', '等老師開放。'); }
      else if (me.r !== 't' && me.r !== 'a') return err(res, 401, '請重新登入', '');
      const js = await fs.readFile(path.join(UNIT_DIR, u.id + '.js'), 'utf8');
      res.statusCode = 200; res.setHeader('Content-Type', 'text/javascript; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); return res.end(js);
    }
    if (me.r !== 's') return err(res, 401, '這裡是學生用的', '老師請從老師後台的「預覽」進入。');
    const P = progPath(me.y, me.cls, me.seat);

    if (a === 'home') { // 地圖畫面：開放的單元（沒開放的完全不給）、自己的進度、全班星星
      const [o, prog, r] = await Promise.all([openOf(me.y, me.cls), getJson(P), roster(me.y)]);
      const units = UNITS.filter(u => u.ready && o[u.id]).map(u => ({id: u.id, n: u.n, title: u.title, app: u.app, levels: u.levels}));
      const all = await classStars(me.y, me.cls, r); const ids = new Set(units.flatMap(u => u.levels.map(l => u.id + '.' + l.id)));
      let stars = 0, cells = 0; all.forEach(s => Object.entries(s.levels).forEach(([k, v]) => { if (ids.has(k) && v.done) { stars += v.stars || 1; cells++; } }));
      return send(res, 200, {me: {name: me.name, cls: me.cls, seat: me.seat, year: me.y}, units, prog: (prog || blankProg()).levels, cls: {stars, cells, goal: all.length * ids.size * 3, students: all.length}});
    }
    if ((a === 'start' || a === 'done') && req.method === 'POST') {
      const b = await body(req), k = String(b.lv || '');
      if (!LV.test(k)) return err(res, 400, '關卡代號不對', '重新整理頁面再試一次。');
      const o = await openOf(me.y, me.cls); if (!o[k.split('.')[0]]) return err(res, 403, '這個單元已經關閉了', '請等老師開放。');
      const prog = Object.assign(blankProg(), await getJson(P));
      const L = prog.levels[k] = prog.levels[k] || {tries: 0, done: false, stars: 0};
      if (a === 'start') { L.tries++; L.startAt = Date.now(); L.live = true; }
      else {
        const ms = Math.max(0, Math.min(3 * 3600e3, Number(b.ms) | 0)), errs = Math.max(0, Math.min(999, Number(b.err) | 0)), hints = Math.max(0, Math.min(99, Number(b.hints) | 0));
        const stars = Math.max(1, Math.min(3, Number(b.stars) | 0));
        if (!L.done) { L.firstMs = ms; L.firstErr = errs; L.firstAt = Date.now(); }
        L.done = true; L.live = false; L.ms = ms; L.err = errs; L.hints = hints; L.at = Date.now();
        L.stars = Math.max(L.stars || 0, stars);
        if (b.ans && typeof b.ans === 'object' && JSON.stringify(b.ans).length < 6000) L.ans = b.ans;
        L.log = (L.log || []).concat([{at: Date.now(), ms, err: errs, stars}]).slice(-10);
      }
      prog.at = Date.now();
      await putJson(P, prog); return send(res, 200, {ok: true, level: L});
    }
    err(res, 404, '沒有這個功能', '');
  } catch (e) { console.error(e); err(res, 500, '伺服器忙碌', '等幾秒再按一次。一直出現就請老師告訴管理員。'); }
}
