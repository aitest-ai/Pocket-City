/* 楚漢戰棋 — 象棋規則與電腦棋手。
   純運算，不碰 DOM：主執行緒與 Web Worker 共用同一份 XQEngineFactory。 */
function XQEngineFactory() {
  'use strict';

  const K = 1, A = 2, B = 3, N = 4, R = 5, C = 6, P = 7;

  // 棋盤 10 列 × 9 行，row 0 是黑方底線，row 9 是紅方底線。紅 > 0，黑 < 0。
  const START = [
    -R, -N, -B, -A, -K, -A, -B, -N, -R,
     0,  0,  0,  0,  0,  0,  0,  0,  0,
     0, -C,  0,  0,  0,  0,  0, -C,  0,
    -P,  0, -P,  0, -P,  0, -P,  0, -P,
     0,  0,  0,  0,  0,  0,  0,  0,  0,
     0,  0,  0,  0,  0,  0,  0,  0,  0,
     P,  0,  P,  0,  P,  0,  P,  0,  P,
     0,  C,  0,  0,  0,  0,  0,  C,  0,
     0,  0,  0,  0,  0,  0,  0,  0,  0,
     R,  N,  B,  A,  K,  A,  B,  N,  R
  ];

  const sqOf = (r, c) => r * 9 + c;
  const rowOf = (s) => (s / 9) | 0;
  const colOf = (s) => s % 9;

  // ---------- 走法查表 ----------
  const RAYS = new Array(90), KM = new Array(90), AM = new Array(90);
  const BM = new Array(90), NM = new Array(90), NA = new Array(90);
  const PM = [new Array(90), new Array(90)];
  const inBoard = (r, c) => r >= 0 && r < 10 && c >= 0 && c < 9;
  const inPalace = (r, c) => c >= 3 && c <= 5 && ((r >= 0 && r <= 2) || (r >= 7 && r <= 9));

  for (let r = 0; r < 10; r++) for (let c = 0; c < 9; c++) {
    const s = sqOf(r, c);
    const rays = [[], [], [], []];
    for (let i = r - 1; i >= 0; i--) rays[0].push(sqOf(i, c));
    for (let i = r + 1; i < 10; i++) rays[1].push(sqOf(i, c));
    for (let i = c - 1; i >= 0; i--) rays[2].push(sqOf(r, i));
    for (let i = c + 1; i < 9; i++) rays[3].push(sqOf(r, i));
    RAYS[s] = rays;

    KM[s] = []; AM[s] = [];
    if (inPalace(r, c)) {
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]])
        if (inPalace(r + dr, c + dc)) KM[s].push(sqOf(r + dr, c + dc));
      for (const [dr, dc] of [[-1, -1], [-1, 1], [1, -1], [1, 1]])
        if (inPalace(r + dr, c + dc)) AM[s].push(sqOf(r + dr, c + dc));
    }

    BM[s] = [];
    for (const [dr, dc] of [[-2, -2], [-2, 2], [2, -2], [2, 2]]) {
      const rr = r + dr, cc = c + dc;
      if (inBoard(rr, cc) && (r <= 4) === (rr <= 4)) BM[s].push([sqOf(rr, cc), sqOf(r + dr / 2, c + dc / 2)]);
    }

    NM[s] = [];
    for (const [dr, dc] of [[-2, -1], [-2, 1], [2, -1], [2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2]]) {
      const rr = r + dr, cc = c + dc;
      if (!inBoard(rr, cc)) continue;
      const leg = Math.abs(dr) === 2 ? sqOf(r + dr / 2, c) : sqOf(r, c + dc / 2);
      NM[s].push([sqOf(rr, cc), leg]);
    }

    const pr = [], pb = [];
    if (r - 1 >= 0) pr.push(sqOf(r - 1, c));
    if (r <= 4) { if (c > 0) pr.push(sqOf(r, c - 1)); if (c < 8) pr.push(sqOf(r, c + 1)); }
    if (r + 1 <= 9) pb.push(sqOf(r + 1, c));
    if (r >= 5) { if (c > 0) pb.push(sqOf(r, c - 1)); if (c < 8) pb.push(sqOf(r, c + 1)); }
    PM[0][s] = pr; PM[1][s] = pb;
  }
  for (let s = 0; s < 90; s++) NA[s] = [];
  for (let f = 0; f < 90; f++) for (const [to, leg] of NM[f]) NA[to].push([f, leg]);

  // ---------- 子力位置分（紅方視角，row 0 為敵方底線） ----------
  const PST_SRC = {
    [K]: [
      0, 0, 0, 0, 0, 0, 0, 0, 0,   0, 0, 0, 0, 0, 0, 0, 0, 0,   0, 0, 0, 0, 0, 0, 0, 0, 0,
      0, 0, 0, 0, 0, 0, 0, 0, 0,   0, 0, 0, 0, 0, 0, 0, 0, 0,   0, 0, 0, 0, 0, 0, 0, 0, 0,
      0, 0, 0, 0, 0, 0, 0, 0, 0,
      0, 0, 0, 1, 1, 1, 0, 0, 0,
      0, 0, 0, 2, 2, 2, 0, 0, 0,
      0, 0, 0, 11, 15, 11, 0, 0, 0],
    [A]: [
      0, 0, 0, 0, 0, 0, 0, 0, 0,   0, 0, 0, 0, 0, 0, 0, 0, 0,   0, 0, 0, 0, 0, 0, 0, 0, 0,
      0, 0, 0, 0, 0, 0, 0, 0, 0,   0, 0, 0, 0, 0, 0, 0, 0, 0,   0, 0, 0, 0, 0, 0, 0, 0, 0,
      0, 0, 0, 0, 0, 0, 0, 0, 0,
      0, 0, 0, 20, 0, 20, 0, 0, 0,
      0, 0, 0, 0, 23, 0, 0, 0, 0,
      0, 0, 0, 20, 0, 20, 0, 0, 0],
    [B]: [
      0, 0, 0, 0, 0, 0, 0, 0, 0,   0, 0, 0, 0, 0, 0, 0, 0, 0,   0, 0, 0, 0, 0, 0, 0, 0, 0,
      0, 0, 0, 0, 0, 0, 0, 0, 0,   0, 0, 0, 0, 0, 0, 0, 0, 0,
      0, 0, 20, 0, 0, 0, 20, 0, 0,
      0, 0, 0, 0, 0, 0, 0, 0, 0,
      18, 0, 0, 0, 23, 0, 0, 0, 18,
      0, 0, 0, 0, 0, 0, 0, 0, 0,
      0, 0, 20, 0, 0, 0, 20, 0, 0],
    [N]: [
      90, 90, 90, 96, 90, 96, 90, 90, 90,
      90, 96, 103, 97, 94, 97, 103, 96, 90,
      92, 98, 99, 103, 99, 103, 99, 98, 92,
      93, 108, 100, 107, 100, 107, 100, 108, 93,
      90, 100, 99, 103, 104, 103, 99, 100, 90,
      90, 98, 101, 102, 103, 102, 101, 98, 90,
      92, 94, 98, 95, 98, 95, 98, 94, 92,
      93, 92, 94, 95, 92, 95, 94, 92, 93,
      85, 90, 92, 93, 78, 93, 92, 90, 85,
      88, 85, 90, 88, 90, 88, 90, 85, 88],
    [R]: [
      206, 208, 207, 213, 214, 213, 207, 208, 206,
      206, 212, 209, 216, 233, 216, 209, 212, 206,
      206, 208, 207, 214, 216, 214, 207, 208, 206,
      206, 213, 213, 216, 216, 216, 213, 213, 206,
      208, 211, 211, 214, 215, 214, 211, 211, 208,
      208, 212, 212, 214, 215, 214, 212, 212, 208,
      204, 209, 204, 212, 214, 212, 204, 209, 204,
      198, 208, 204, 212, 212, 212, 204, 208, 198,
      200, 208, 206, 212, 200, 212, 206, 208, 200,
      194, 206, 204, 212, 200, 212, 204, 206, 194],
    [C]: [
      100, 100, 96, 91, 90, 91, 96, 100, 100,
      98, 98, 96, 92, 89, 92, 96, 98, 98,
      97, 97, 96, 91, 92, 91, 96, 97, 97,
      96, 99, 99, 98, 100, 98, 99, 99, 96,
      96, 96, 96, 96, 100, 96, 96, 96, 96,
      95, 96, 99, 96, 100, 96, 99, 96, 95,
      96, 96, 96, 96, 96, 96, 96, 96, 96,
      97, 96, 100, 99, 101, 99, 100, 96, 97,
      96, 97, 98, 98, 98, 98, 98, 97, 96,
      96, 96, 97, 99, 99, 99, 97, 96, 96],
    [P]: [
      9, 9, 9, 11, 13, 11, 9, 9, 9,
      19, 24, 34, 42, 44, 42, 34, 24, 19,
      19, 24, 32, 37, 37, 37, 32, 24, 19,
      19, 23, 27, 29, 30, 29, 27, 23, 19,
      14, 18, 20, 27, 29, 27, 20, 18, 14,
      7, 0, 13, 0, 16, 0, 13, 0, 7,
      7, 0, 7, 0, 15, 0, 7, 0, 7,
      0, 0, 0, 0, 0, 0, 0, 0, 0,   0, 0, 0, 0, 0, 0, 0, 0, 0,   0, 0, 0, 0, 0, 0, 0, 0, 0]
  };
  const pidx = (p) => (p > 0 ? p - 1 : 6 - p);          // 0..6 紅, 7..13 黑
  const PST = [];
  for (let i = 0; i < 14; i++) PST.push(new Int16Array(90));
  for (let t = K; t <= P; t++) for (let s = 0; s < 90; s++) {
    PST[t - 1][s] = PST_SRC[t][s];
    PST[t + 6][s] = -PST_SRC[t][sqOf(9 - rowOf(s), colOf(s))];
  }
  const MVV = [0, 1000, 20, 20, 90, 200, 96, 30];

  // ---------- Zobrist ----------
  let seed = 0x9e3779b9;
  const rnd32 = () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) | 0;
  };
  const ZL = [], ZH = [];
  for (let i = 0; i < 14; i++) {
    const a = new Int32Array(90), b = new Int32Array(90);
    for (let s = 0; s < 90; s++) { a[s] = rnd32(); b[s] = rnd32(); }
    ZL.push(a); ZH.push(b);
  }
  const ZSL = rnd32(), ZSH = rnd32();

  // ---------- 局面 ----------
  class Position {
    constructor() {
      this.b = new Int8Array(90);
      this.kpos = [0, 0];
      this.stM = []; this.stCap = []; this.stLo = []; this.stHi = []; this.stScore = []; this.stClock = [];
      this.load(START, 1);
    }
    load(arr, side) {
      this.side = side; this.hLo = 0; this.hHi = 0; this.score = 0; this.clock = 0;
      this.stM.length = this.stCap.length = this.stLo.length = this.stHi.length = 0;
      this.stScore.length = this.stClock.length = 0;
      for (let s = 0; s < 90; s++) {
        const p = arr[s]; this.b[s] = p;
        if (!p) continue;
        const i = pidx(p);
        this.hLo ^= ZL[i][s]; this.hHi ^= ZH[i][s]; this.score += PST[i][s];
        if (p === K) this.kpos[0] = s; else if (p === -K) this.kpos[1] = s;
      }
      if (side < 0) { this.hLo ^= ZSL; this.hHi ^= ZSH; }
    }
    get ply() { return this.stM.length; }
    make(m) {
      const from = m & 127, to = m >> 7, b = this.b, p = b[from], cap = b[to];
      this.stM.push(m); this.stCap.push(cap); this.stLo.push(this.hLo); this.stHi.push(this.hHi);
      this.stScore.push(this.score); this.stClock.push(this.clock);
      const i = pidx(p);
      this.hLo ^= ZL[i][from] ^ ZL[i][to] ^ ZSL; this.hHi ^= ZH[i][from] ^ ZH[i][to] ^ ZSH;
      this.score += PST[i][to] - PST[i][from];
      if (cap) {
        const j = pidx(cap);
        this.hLo ^= ZL[j][to]; this.hHi ^= ZH[j][to]; this.score -= PST[j][to]; this.clock = 0;
      } else this.clock++;
      b[to] = p; b[from] = 0;
      if (p === K) this.kpos[0] = to; else if (p === -K) this.kpos[1] = to;
      this.side = -this.side;
    }
    unmake() {
      const m = this.stM.pop(), cap = this.stCap.pop();
      this.hLo = this.stLo.pop(); this.hHi = this.stHi.pop();
      this.score = this.stScore.pop(); this.clock = this.stClock.pop();
      this.side = -this.side;
      if (m < 0) return;
      const from = m & 127, to = m >> 7, b = this.b, p = b[to];
      b[from] = p; b[to] = cap;
      if (p === K) this.kpos[0] = from; else if (p === -K) this.kpos[1] = from;
    }
    makeNull() {
      this.stM.push(-1); this.stCap.push(0); this.stLo.push(this.hLo); this.stHi.push(this.hHi);
      this.stScore.push(this.score); this.stClock.push(this.clock);
      this.hLo ^= ZSL; this.hHi ^= ZSH; this.clock = 0; this.side = -this.side;
    }
    inCheck(side) {
      const b = this.b, ks = this.kpos[side > 0 ? 0 : 1], e = -side;
      const rays = RAYS[ks];
      for (let d = 0; d < 4; d++) {
        const ray = rays[d]; let seen = 0;
        for (let i = 0; i < ray.length; i++) {
          const p = b[ray[i]];
          if (p === 0) continue;
          if (seen === 0) {
            if (p === e * R || p === e * K) return true;   // 車，或王見王
            seen = 1;
          } else { if (p === e * C) return true; break; }
        }
      }
      const ep = e * P;
      if (b[ks - 1] === ep || b[ks + 1] === ep) return true;
      if (side > 0 ? b[ks - 9] === ep : b[ks + 9] === ep) return true;
      const na = NA[ks], en = e * N;
      for (let i = 0; i < na.length; i++) if (b[na[i][0]] === en && b[na[i][1]] === 0) return true;
      return false;
    }
    gen(capsOnly) {
      const b = this.b, red = this.side > 0, out = [];
      for (let s = 0; s < 90; s++) {
        const p = b[s];
        if (p === 0 || (p > 0) !== red) continue;
        const t = p > 0 ? p : -p;
        if (t === R) {
          const rays = RAYS[s];
          for (let d = 0; d < 4; d++) {
            const ray = rays[d];
            for (let i = 0; i < ray.length; i++) {
              const to = ray[i], tp = b[to];
              if (tp === 0) { if (!capsOnly) out.push(s | to << 7); }
              else { if ((tp > 0) !== red) out.push(s | to << 7); break; }
            }
          }
        } else if (t === C) {
          const rays = RAYS[s];
          for (let d = 0; d < 4; d++) {
            const ray = rays[d]; let i = 0;
            for (; i < ray.length; i++) {
              if (b[ray[i]] !== 0) break;
              if (!capsOnly) out.push(s | ray[i] << 7);
            }
            for (i++; i < ray.length; i++) {
              const tp = b[ray[i]];
              if (tp !== 0) { if ((tp > 0) !== red) out.push(s | ray[i] << 7); break; }
            }
          }
        } else if (t === N) {
          const list = NM[s];
          for (let i = 0; i < list.length; i++) {
            if (b[list[i][1]] !== 0) continue;
            const to = list[i][0], tp = b[to];
            if (tp === 0 ? !capsOnly : (tp > 0) !== red) out.push(s | to << 7);
          }
        } else if (t === B) {
          const list = BM[s];
          for (let i = 0; i < list.length; i++) {
            if (b[list[i][1]] !== 0) continue;
            const to = list[i][0], tp = b[to];
            if (tp === 0 ? !capsOnly : (tp > 0) !== red) out.push(s | to << 7);
          }
        } else {
          const list = t === K ? KM[s] : t === A ? AM[s] : PM[red ? 0 : 1][s];
          for (let i = 0; i < list.length; i++) {
            const to = list[i], tp = b[to];
            if (tp === 0 ? !capsOnly : (tp > 0) !== red) out.push(s | to << 7);
          }
        }
      }
      return out;
    }
    legal() {
      const out = [], side = this.side, ms = this.gen(false);
      for (let i = 0; i < ms.length; i++) {
        this.make(ms[i]);
        if (!this.inCheck(side)) out.push(ms[i]);
        this.unmake();
      }
      return out;
    }
    legalFrom(sq) { return this.legal().filter((m) => (m & 127) === sq); }
    // 目前局面在歷史中（同一方行棋）出現過幾次，不含自己
    repetitions() {
      let n = 0;
      for (let i = this.stM.length - 2; i >= 0; i -= 2)
        if (this.stLo[i] === this.hLo && this.stHi[i] === this.hHi) n++;
      return n;
    }
    repeatedInSearch() {
      const stop = this.stM.length - this.clock;
      for (let i = this.stM.length - 2; i >= stop && i >= 0; i -= 2)
        if (this.stLo[i] === this.hLo && this.stHi[i] === this.hHi) return true;
      return false;
    }
    majors(side) {
      let n = 0; const b = this.b;
      for (let s = 0; s < 90; s++) { const p = b[s] * side; if (p === R || p === N || p === C) n++; }
      return n;
    }
    perft(d) {
      if (d === 0) return 1;
      const ms = this.legal(); if (d === 1) return ms.length;
      let n = 0;
      for (let i = 0; i < ms.length; i++) { this.make(ms[i]); n += this.perft(d - 1); this.unmake(); }
      return n;
    }
  }

  // ---------- 搜尋 ----------
  const MATE = 30000, INF = 32000, MAXPLY = 48;
  const TT_BITS = 18, TT_SIZE = 1 << TT_BITS, TT_MASK = TT_SIZE - 1;
  const ttLo = new Int32Array(TT_SIZE), ttHi = new Int32Array(TT_SIZE);
  const ttMove = new Int16Array(TT_SIZE), ttScore = new Int16Array(TT_SIZE);
  const ttDepth = new Int8Array(TT_SIZE), ttFlag = new Int8Array(TT_SIZE);
  const history = new Int32Array(1 << 14);
  const killers = new Int32Array(MAXPLY * 2 + 4);
  let pos = null, nodes = 0, deadline = 0, stopped = false;
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

  function orderMoves(ms, hashMove, ply) {
    const b = pos.b, n = ms.length, sc = new Array(n);
    const k1 = killers[ply * 2], k2 = killers[ply * 2 + 1];
    for (let i = 0; i < n; i++) {
      const m = ms[i], cap = b[m >> 7];
      if (m === hashMove) sc[i] = 1e7;
      else if (cap) sc[i] = 1e6 + MVV[cap > 0 ? cap : -cap] * 16 - MVV[Math.abs(b[m & 127])];
      else if (m === k1) sc[i] = 9e5;
      else if (m === k2) sc[i] = 8e5;
      else sc[i] = history[m];
    }
    for (let i = 1; i < n; i++) {           // 插入排序，走法數不多
      const m = ms[i], s = sc[i]; let j = i - 1;
      while (j >= 0 && sc[j] < s) { ms[j + 1] = ms[j]; sc[j + 1] = sc[j]; j--; }
      ms[j + 1] = m; sc[j + 1] = s;
    }
  }

  function quiesce(alpha, beta, ply) {
    nodes++;
    const stand = pos.side * pos.score;
    if (ply >= MAXPLY) return stand;
    if (stand >= beta) return stand;
    if (stand > alpha) alpha = stand;
    const side = pos.side, ms = pos.gen(true);
    orderMoves(ms, 0, MAXPLY);
    for (let i = 0; i < ms.length; i++) {
      pos.make(ms[i]);
      if (pos.inCheck(side)) { pos.unmake(); continue; }
      const v = -quiesce(-beta, -alpha, ply + 1);
      pos.unmake();
      if (v >= beta) return v;
      if (v > alpha) alpha = v;
    }
    return alpha;
  }

  function ab(depth, alpha, beta, ply, canNull) {
    if ((++nodes & 2047) === 0 && now() > deadline) stopped = true;
    if (stopped) return 0;
    if (pos.repeatedInSearch()) return 0;
    if (ply >= MAXPLY) return pos.side * pos.score;
    const side = pos.side, inChk = pos.inCheck(side);
    if (inChk) depth++;
    if (depth <= 0) return quiesce(alpha, beta, ply);

    const idx = pos.hLo & TT_MASK;
    let hashMove = 0;
    if (ttLo[idx] === pos.hLo && ttHi[idx] === pos.hHi) {
      hashMove = ttMove[idx];
      if (ttDepth[idx] >= depth) {
        let s = ttScore[idx];
        if (s > MATE - 200) s -= ply; else if (s < -MATE + 200) s += ply;
        const f = ttFlag[idx];
        if (f === 0) return s;
        if (f === 1 && s >= beta) return s;
        if (f === 2 && s <= alpha) return s;
      }
    }

    if (canNull && !inChk && depth >= 3 && beta < MATE - 200 && pos.majors(side) > 0) {
      pos.makeNull();
      const v = -ab(depth - 3, -beta, -beta + 1, ply + 1, false);
      pos.unmake();
      if (stopped) return 0;
      if (v >= beta) return beta;
    }

    const ms = pos.gen(false);
    orderMoves(ms, hashMove, ply);
    let best = -INF, bestMove = 0, flag = 2, legal = 0;
    for (let i = 0; i < ms.length; i++) {
      const m = ms[i], isCap = pos.b[m >> 7] !== 0;
      pos.make(m);
      if (pos.inCheck(side)) { pos.unmake(); continue; }
      legal++;
      let v;
      if (legal === 1) v = -ab(depth - 1, -beta, -alpha, ply + 1, true);
      else {
        let red = 0;
        if (depth >= 3 && legal > 4 && !isCap && !inChk) red = 1;
        v = -ab(depth - 1 - red, -alpha - 1, -alpha, ply + 1, true);
        if (v > alpha && (red || v < beta)) v = -ab(depth - 1, -beta, -alpha, ply + 1, true);
      }
      pos.unmake();
      if (stopped) return 0;
      if (v > best) {
        best = v; bestMove = m;
        if (v > alpha) {
          alpha = v; flag = 0;
          if (v >= beta) {
            flag = 1;
            if (!isCap) {
              history[m] += depth * depth;
              if (killers[ply * 2] !== m) { killers[ply * 2 + 1] = killers[ply * 2]; killers[ply * 2] = m; }
            }
            break;
          }
        }
      }
    }
    if (legal === 0) return -MATE + ply;       // 將死或困斃，皆判負
    let s = best;
    if (s > MATE - 200) s += ply; else if (s < -MATE + 200) s -= ply;
    ttLo[idx] = pos.hLo; ttHi[idx] = pos.hHi; ttMove[idx] = bestMove; ttScore[idx] = s;
    ttDepth[idx] = depth; ttFlag[idx] = flag;
    return best;
  }

  const LEVELS = [
    { name: '新兵', maxDepth: 2, timeMs: 400, jitter: 45 },
    { name: '校尉', maxDepth: 4, timeMs: 900, jitter: 10 },
    { name: '元帥', maxDepth: 12, timeMs: 2200, jitter: 3 }
  ];

  function think(position, level, rand) {
    const cfg = LEVELS[level] || LEVELS[1];
    rand = rand || Math.random;
    pos = position; nodes = 0; stopped = false;
    const t0 = now(); deadline = t0 + cfg.timeMs;
    history.fill(0); killers.fill(0);
    const side = pos.side;
    let root = pos.legal().map((m) => ({ m, j: Math.round((rand() * 2 - 1) * cfg.jitter), s: 0 }));
    if (!root.length) return null;
    for (let i = root.length - 1; i > 0; i--) { const k = (rand() * (i + 1)) | 0; const t = root[i]; root[i] = root[k]; root[k] = t; }
    let bestMove = root[0].m, bestScore = 0, reached = 0;
    for (let depth = 1; depth <= cfg.maxDepth; depth++) {
      let alpha = -INF, itBest = null;
      for (let i = 0; i < root.length; i++) {
        const rm = root[i];
        pos.make(rm.m);
        const v = -ab(depth - 1, -INF, -(alpha - rm.j), 1, true) + rm.j;
        pos.unmake();
        if (stopped) break;
        rm.s = v;
        if (v > alpha) { alpha = v; itBest = rm; }
      }
      if (itBest) { bestMove = itBest.m; bestScore = itBest.s; }
      if (stopped) break;
      reached = depth;
      root.sort((a, b) => b.s - a.s);
      for (let i = 1; i < root.length; i++) root[i].s = -INF;   // 後面的分數只是上界，下輪維持順序即可
      if (Math.abs(bestScore) > MATE - 200) break;
    }
    void side;
    return { move: bestMove, score: bestScore, depth: reached, nodes, ms: now() - t0 };
  }

  // ---------- 中文記譜 ----------
  const NAMES = {
    1: ['', '帥', '仕', '相', '傌', '俥', '炮', '兵'],
    '-1': ['', '將', '士', '象', '馬', '車', '包', '卒']
  };
  const CN_NUM = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  const AR_NUM = ['', '１', '２', '３', '４', '５', '６', '７', '８', '９'];
  const pieceName = (p) => NAMES[p > 0 ? 1 : -1][Math.abs(p)];

  function notate(position, m) {
    const b = position.b, from = m & 127, to = m >> 7, p = b[from];
    const side = p > 0 ? 1 : -1, t = Math.abs(p);
    const num = side > 0 ? CN_NUM : AR_NUM;
    const file = (c) => (side > 0 ? 9 - c : c + 1);
    const fr = rowOf(from), fc = colOf(from), tr = rowOf(to), tc = colOf(to);
    let head = pieceName(p) + num[file(fc)];
    if (t === R || t === N || t === C || t === P) {
      const same = [];
      for (let r = 0; r < 10; r++) if (b[sqOf(r, fc)] === p) same.push(r);
      if (same.length > 1) {
        if (side < 0) same.reverse();             // 排成「前 → 後」
        const i = same.indexOf(fr);
        const tag = same.length === 2 ? ['前', '後'] : same.length === 3 ? ['前', '中', '後'] : ['前', '二', '三', '四', '後'];
        head = tag[Math.min(i, tag.length - 1)] + pieceName(p);
      }
    }
    const forward = side > 0 ? tr < fr : tr > fr;
    if (tr === fr) return head + '平' + num[file(tc)];
    const act = forward ? '進' : '退';
    if (t === N || t === B || t === A) return head + act + num[file(tc)];
    return head + act + num[Math.abs(tr - fr)];
  }

  return {
    K, A, B, N, R, C, P, START, LEVELS, MATE,
    Position, think, notate, pieceName, sqOf, rowOf, colOf,
    from: (m) => m & 127, to: (m) => m >> 7, mv: (f, t) => f | t << 7
  };
}

// Worker 進入點：由主頁面把 factory 原始碼串成 blob 後呼叫。
function XQWorkerMain(factory) {
  const XQ = factory();
  self.onmessage = (e) => {
    const { id, moves, level } = e.data;
    const p = new XQ.Position();
    for (const m of moves) p.make(m);
    const res = XQ.think(p, level);
    self.postMessage({ id, result: res });
  };
}

if (typeof module !== 'undefined') module.exports = { XQEngineFactory, XQWorkerMain };
