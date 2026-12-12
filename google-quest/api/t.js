// 老師端 API：管理員發老師帳號、學年度；老師管理自己的班級名單、開放單元、看每關進度
import {getJson, putJson} from './_lib/store.js';
import {sign, who, mkPw, checkPw, accounts, saveAccounts, adminRec, roster, saveRoster, openOf, saveOpen, progPath, canCls, ownKey, YEAR_OK, CLS_OK} from './_lib/auth.js';
import {UNITS, unitById} from './_lib/catalog.js';
import {classStars} from './s.js';
import {send, body, q} from './_lib/http.js';
const TID = /^[a-z0-9_]{2,20}$/;
const sortCls = (a, b) => a.localeCompare(b, 'zh-Hant', {numeric: true});
const tries = {};
const err = (res, code, error, fix) => send(res, code, {error, fix});

export default async function handler(req, res) {
  const Q = q(req), a = Q.a;
  try {
    const b = req.method === 'POST' ? await body(req) : {};
    if (a === 'login') {
      const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0];
      const t = tries[ip] || {n: 0, at: Date.now()}; if (Date.now() - t.at > 60000) { t.n = 0; t.at = Date.now(); } t.n++; tries[ip] = t;
      if (t.n > 10) return err(res, 429, '試太多次了', '等一分鐘再試。');
      const acc = await accounts(), u = String(b.u || '').trim().toLowerCase(), p = String(b.p || '');
      if (u === 'admin') {
        const rec = adminRec(acc);
        if (!rec) return err(res, 500, '管理員密碼還沒設定', '在 Vercel 專案的環境變數加上 ADMIN_PASSWORD，重新部署後再登入。');
        if (!checkPw(rec, p)) return err(res, 401, '帳號或密碼不對', '注意大小寫。忘記密碼請找管理員重設。');
        return send(res, 200, {token: sign({r: 'a', u: 'admin'}), role: 'admin', name: '系統管理員'});
      }
      const tc = acc.teachers.find(x => x.id === u);
      if (!tc || !checkPw(tc, p)) return err(res, 401, '帳號或密碼不對', '注意大小寫。忘記密碼請找管理員重設。');
      return send(res, 200, {token: sign({r: 't', u: tc.id}), role: 'teacher', name: tc.name});
    }
    const au = who(req); if (!au || (au.r !== 'a' && au.r !== 't')) return err(res, 401, '登入過期了', '請重新登入。');
    const acc = await accounts(), admin = au.r === 'a';
    if (!admin && !acc.teachers.some(x => x.id === au.u)) return err(res, 401, '這個帳號已被刪除', '請找管理員。');
    const year = YEAR_OK(Q.y || b.y) ? String(Q.y || b.y) : acc.year;
    const r = await roster(year);
    const allCls = [...new Set(r.entries.map(e => e.cls))].sort(sortCls);
    const can = c => canCls(acc, au, year, c);
    const needCls = c => { if (!CLS_OK(c) || !allCls.includes(c)) { err(res, 404, `${year} 學年度沒有「${c}」這個班`, '到「班級名單」確認班級名稱，或切換學年度。'); return false; } if (!can(c)) { err(res, 403, '這個班級不是你的', '請管理員到「老師帳號」把班級指定給你。'); return false; } return true; };

    if (a === 'me') {
      const me = admin ? {name: '系統管理員', role: 'admin'} : {name: acc.teachers.find(x => x.id === au.u).name, role: 'teacher'};
      return send(res, 200, {...me, school: acc.school, year, curYear: acc.year, years: acc.years, classes: allCls.filter(can), allClasses: admin ? allCls : undefined,
        owners: admin ? Object.fromEntries(Object.entries(acc.owners).filter(([k]) => k.startsWith(year + '|')).map(([k, v]) => [k.split('|')[1], v])) : undefined,
        teachers: admin ? acc.teachers.map(x => ({id: x.id, name: x.name})) : undefined, adminDefault: admin && !acc.admin,
        units: UNITS.map(u => ({id: u.id, n: u.n, title: u.title, app: u.app, ready: !!u.ready, levels: u.levels})), preview: sign({r: au.r, u: au.u}, 6)});
    }
    if (a === 'pw') {
      if (String(b.np || '').length < 6) return err(res, 400, '新密碼太短', '新密碼至少 6 個字。');
      if (admin) { if (!checkPw(adminRec(acc), b.op)) return err(res, 401, '舊密碼不對', ''); acc.admin = mkPw(b.np); }
      else { const tc = acc.teachers.find(x => x.id === au.u); if (!checkPw(tc, b.op)) return err(res, 401, '舊密碼不對', ''); Object.assign(tc, mkPw(b.np)); }
      await saveAccounts(acc); return send(res, 200, {ok: true});
    }
    if (a === 'year') { // 管理員：設定目前學年度（學生登入時看到的名單）
      if (!admin) return err(res, 403, '只有管理員可以', '');
      const y = String(b.year || '').trim(); if (!YEAR_OK(y)) return err(res, 400, '學年度要是數字', '例如 115。');
      acc.year = y; acc.years = [...new Set([...acc.years, y])].sort(); await saveAccounts(acc); return send(res, 200, {ok: true});
    }
    if (a === 'teacher') {
      if (!admin) return err(res, 403, '只有管理員可以', '');
      const id = String(b.id || '').trim().toLowerCase();
      if (b.op === 'add') {
        if (!TID.test(id)) return err(res, 400, '帳號格式不對', '只能用英文小寫、數字、底線，2～20 個字。');
        if (acc.teachers.some(x => x.id === id) || id === 'admin') return err(res, 400, '這個帳號已經有人用了', '換一個帳號名稱。');
        if (String(b.pw || '').length < 6) return err(res, 400, '密碼太短', '初始密碼至少 6 個字。');
        acc.teachers.push({id, name: String(b.name || id).trim().slice(0, 20) || id, ...mkPw(b.pw)});
      } else if (b.op === 'reset') {
        const tc = acc.teachers.find(x => x.id === id); if (!tc) return err(res, 404, '找不到這位老師', '');
        if (String(b.pw || '').length < 6) return err(res, 400, '密碼太短', '至少 6 個字。'); Object.assign(tc, mkPw(b.pw));
      } else if (b.op === 'del') {
        acc.teachers = acc.teachers.filter(x => x.id !== id); Object.keys(acc.owners).forEach(k => { if (acc.owners[k] === id) delete acc.owners[k]; });
      } else if (b.op === 'assign') {
        const c = String(b.cls || ''); if (!allCls.includes(c)) return err(res, 404, '沒有這個班級', '');
        if (id) { if (!acc.teachers.some(x => x.id === id)) return err(res, 404, '找不到這位老師', ''); acc.owners[ownKey(year, c)] = id; } else delete acc.owners[ownKey(year, c)];
      } else return err(res, 400, '不知道要做什麼', '');
      await saveAccounts(acc); return send(res, 200, {ok: true});
    }
    if (a === 'roster') {
      if (req.method === 'GET') return send(res, 200, {year, entries: r.entries.filter(e => can(e.cls))});
      const cls = String(b.cls || '').trim();
      if (!CLS_OK(cls)) return err(res, 400, '班級名稱不對', '請填像「四年一班」這樣的名稱，不能有 / \\ | ? # % 符號，最多 20 字。');
      if (allCls.includes(cls) && !can(cls)) return err(res, 403, '這個班級是別的老師的', '請管理員處理。');
      if (b.remove) { r.entries = r.entries.filter(e => e.cls !== cls); delete acc.owners[ownKey(year, cls)]; await saveAccounts(acc); await saveRoster(year, r); return send(res, 200, {ok: true}); }
      const list = (Array.isArray(b.students) ? b.students : []).map(s => ({cls, seat: Number(s.seat) | 0, name: String(s.name || '').trim().slice(0, 12), sid: String(s.sid || '').trim().slice(0, 12)})).filter(s => s.seat > 0 && s.seat < 100 && s.name && s.sid);
      if (!list.length) return err(res, 400, '沒有讀到學生資料', '每位學生要有座號、姓名、學號三項。');
      const seats = new Set(); for (const s of list) { if (seats.has(s.seat)) return err(res, 400, `座號 ${s.seat} 重複了`, '檢查名單裡是不是有兩個人同一個座號。'); seats.add(s.seat); }
      r.entries = r.entries.filter(e => e.cls !== cls).concat(list); await saveRoster(year, r);
      if (!admin && !acc.owners[ownKey(year, cls)]) { acc.owners[ownKey(year, cls)] = au.u; await saveAccounts(acc); }
      return send(res, 200, {ok: true, n: list.length});
    }
    if (a === 'open') { // 讀取／設定某班開放的單元
      const c = String(Q.cls || b.cls || ''); if (!needCls(c)) return;
      const o = await openOf(year, c);
      if (req.method === 'POST') {
        const u = unitById(String(b.unit || '')); if (!u) return err(res, 404, '沒有這個單元', '');
        if (b.on && !u.ready) return err(res, 400, '這個單元還在製作中', '做好之後才能開放。');
        if (b.on) o[u.id] = Date.now(); else delete o[u.id];
        await saveOpen(year, c, o);
      }
      return send(res, 200, {open: o});
    }
    if (a === 'progress') { // 一個班所有學生的關卡紀錄
      const c = String(Q.cls || ''); if (!needCls(c)) return;
      const list = r.entries.filter(e => e.cls === c).sort((x, y) => x.seat - y.seat);
      const progs = await Promise.all(list.map(e => getJson(progPath(year, c, e.seat))));
      return send(res, 200, {cls: c, open: await openOf(year, c), students: list.map((e, i) => ({seat: e.seat, name: e.name, levels: (progs[i] || {}).levels || {}}))});
    }
    if (a === 'reset' && req.method === 'POST') { // 清除某位學生某關的紀錄
      const c = String(b.cls || ''); if (!needCls(c)) return;
      const seat = Number(b.seat) | 0, k = String(b.lv || ''); const P = progPath(year, c, seat);
      const p = (await getJson(P)) || {levels: {}}; delete p.levels[k]; await putJson(P, p); return send(res, 200, {ok: true});
    }
    if (a === 'board') { // 投影畫面：只給座號和星星，不給姓名
      const c = String(Q.cls || ''); if (!needCls(c)) return;
      const o = await openOf(year, c), all = await classStars(year, c, r);
      return send(res, 200, {cls: c, open: o, units: UNITS.filter(u => u.ready && o[u.id]).map(u => ({id: u.id, n: u.n, title: u.title, levels: u.levels})), students: all});
    }
    err(res, 404, '沒有這個功能', '');
  } catch (e) { console.error(e); err(res, 500, '伺服器忙碌', '等幾秒再試。一直出現請把畫面截圖給管理員。'); }
}
