/* 楚漢戰棋 — 3D 場景、戰鬥演出、音效與介面。規則與電腦棋手在 engine.js。 */
(function () {
  'use strict';

  const XQ = XQEngineFactory();
  const { K, A, B, N, R, C, P } = XQ;
  const $ = (s) => document.querySelector(s);
  const reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- 小工具 ----------
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const E = {
    lin: (t) => t,
    inQ: (t) => t * t,
    outQ: (t) => 1 - (1 - t) * (1 - t),
    inC: (t) => t * t * t,
    outC: (t) => 1 - Math.pow(1 - t, 3),
    io: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
    outBack: (t) => { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); }
  };
  const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const lin = (hex) => new THREE.Color(hex).convertSRGBToLinear();
  const C3 = (hex) => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
  const UP = V3(0, 1, 0);
  const NAME = { 1: ['', '帥', '仕', '相', '傌', '俥', '炮', '兵'], '-1': ['', '將', '士', '象', '馬', '車', '包', '卒'] };
  const pname = (code) => NAME[code > 0 ? 1 : -1][Math.abs(code)];
  const SKILL = { [K]: '天威降臨', [A]: '雙刃斬', [B]: '巨象踐踏', [N]: '躍馬踏營', [R]: '鐵騎衝陣', [C]: '隔山砲擊', [P]: '長槍突刺' };
  const SIDE_NAME = { 1: '紅方', '-1': '黑方' };
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 無痕模式等 */ } }
  };

  // ---------- 渲染器 ----------
  const canvas = $('#gl');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (e) {
    const d = document.createElement('div');
    d.id = 'nogl';
    d.textContent = '這個瀏覽器無法啟用 3D 繪圖（WebGL）。請改用新版的 Chrome、Edge、Safari 或 Firefox 開啟。';
    document.body.appendChild(d);
    $('#loading').remove();
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(0x000000, 0);
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0a0b10, 45, 90);
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 120);

  // ---------- 貼圖 ----------
  function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function canvasTex(cv, srgb = true) {
    const t = new THREE.CanvasTexture(cv);
    if (srgb) t.encoding = THREE.sRGBEncoding;
    t.anisotropy = maxAniso;
    return t;
  }
  function radialTex(size, stops) {
    const cv = makeCanvas(size, size), g = cv.getContext('2d');
    const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    for (const [o, c] of stops) gr.addColorStop(o, c);
    g.fillStyle = gr; g.fillRect(0, 0, size, size);
    return canvasTex(cv, false);
  }
  const TEX = {};
  function buildFxTextures() {
    TEX.soft = radialTex(64, [[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,255,255,0.55)'], [1, 'rgba(255,255,255,0)']]);
    TEX.glow = radialTex(128, [[0, 'rgba(255,255,255,1)'], [0.18, 'rgba(255,255,255,0.6)'], [0.45, 'rgba(255,255,255,0.15)'], [1, 'rgba(255,255,255,0)']]);
    TEX.ring = radialTex(256, [[0, 'rgba(255,255,255,0)'], [0.6, 'rgba(255,255,255,0)'], [0.8, 'rgba(255,255,255,0.55)'], [0.86, 'rgba(255,255,255,1)'], [0.9, 'rgba(255,255,255,0.4)'], [1, 'rgba(255,255,255,0)']]);
    TEX.dot = radialTex(128, [[0, 'rgba(255,255,255,1)'], [0.28, 'rgba(255,255,255,0.95)'], [0.36, 'rgba(255,255,255,0.35)'], [1, 'rgba(255,255,255,0)']]);
    // 刀光：一彎由粗到細的新月
    {
      const S = 256, cv = makeCanvas(S, S), g = cv.getContext('2d');
      g.translate(S / 2, S / 2);
      g.shadowColor = 'rgba(255,255,255,0.9)'; g.shadowBlur = 18;
      for (let i = 0; i < 26; i++) {
        const t = i / 25, a0 = -2.4 + t * 3.6, a1 = a0 + 0.2;
        g.strokeStyle = `rgba(255,255,255,${0.25 + 0.75 * Math.sin(t * Math.PI)})`;
        g.lineWidth = 2 + 16 * Math.sin(t * Math.PI);
        g.beginPath(); g.arc(0, 0, S * 0.36, a0, a1); g.stroke();
      }
      TEX.slash = canvasTex(cv, false);
    }
    // 地裂
    {
      const S = 512, cv = makeCanvas(S, S), g = cv.getContext('2d');
      const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S * 0.3);
      gr.addColorStop(0, 'rgba(20,8,4,0.85)'); gr.addColorStop(1, 'rgba(20,8,4,0)');
      g.fillStyle = gr; g.fillRect(0, 0, S, S);
      g.lineCap = 'round'; g.lineJoin = 'round';
      const branch = (x, y, ang, len, w) => {
        if (len < 10 || w < 0.6) return;
        g.strokeStyle = 'rgba(18,8,4,0.95)'; g.lineWidth = w;
        g.beginPath(); g.moveTo(x, y);
        let cx = x, cy = y;
        const steps = 5;
        for (let i = 0; i < steps; i++) {
          ang += rand(-0.45, 0.45);
          cx += Math.cos(ang) * len / steps; cy += Math.sin(ang) * len / steps;
          g.lineTo(cx, cy);
        }
        g.stroke();
        branch(cx, cy, ang + rand(-0.6, 0.6), len * 0.62, w * 0.62);
        if (Math.random() < 0.55) branch(cx, cy, ang + rand(-1.2, 1.2), len * 0.45, w * 0.5);
      };
      for (let i = 0; i < 9; i++) branch(S / 2, S / 2, (i / 9) * Math.PI * 2 + rand(-0.2, 0.2), rand(90, 150), rand(5, 9));
      TEX.crack = canvasTex(cv, true);
    }
    // 光柱
    {
      const cv = makeCanvas(8, 256), g = cv.getContext('2d');
      const gr = g.createLinearGradient(0, 0, 0, 256);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,1)');
      g.fillStyle = gr; g.fillRect(0, 0, 8, 256);
      TEX.beam = canvasTex(cv, false);
    }
  }

  // 木紋：一條條帶點擺動的細線
  function woodGrain(g, W, H, base, dark, light, n, vertical) {
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    for (let i = 0; i < n; i++) {
      g.strokeStyle = Math.random() < 0.55 ? dark : light;
      g.globalAlpha = rand(0.04, 0.13);
      g.lineWidth = rand(1, 3.5);
      g.beginPath();
      const L = vertical ? H : W;
      let p = Math.random() * (vertical ? W : H);
      const ph = Math.random() * 10, fr = rand(0.002, 0.006);
      for (let s = 0; s <= L; s += 24) {
        p += Math.sin(s * fr + ph) * 0.9 + rand(-0.6, 0.6);
        if (vertical) (s ? g.lineTo(p, s) : g.moveTo(p, s)); else (s ? g.lineTo(s, p) : g.moveTo(s, p));
      }
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  const DISPLAY_FONT = '"Noto Serif TC", "Noto Serif CJK TC", "Songti TC", "PMingLiU", serif';

  function boardTexture() {
    const PPU = 176, W = Math.round(10.2 * PPU), H = Math.round(11.2 * PPU);
    const cv = makeCanvas(W, H), g = cv.getContext('2d');
    woodGrain(g, W, H, '#cf9f5e', '#7a4520', '#f4cf8f', 520, true);
    // 拼板接縫
    g.strokeStyle = 'rgba(70,35,12,0.25)'; g.lineWidth = 2;
    for (let i = 1; i < 6; i++) { const x = (W / 6) * i + rand(-20, 20); g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
    // 四周略暗
    const vg = g.createRadialGradient(W / 2, H / 2, W * 0.3, W / 2, H / 2, W * 0.78);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(60,25,5,0.35)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);

    const X = (c) => (c - 4 + 5.1) * PPU, Y = (r) => (r - 4.5 + 5.6) * PPU;
    const ink = 'rgba(42,20,8,0.92)';
    g.strokeStyle = ink; g.fillStyle = ink; g.lineCap = 'square';
    g.lineWidth = 11; g.strokeRect(X(0) - 0.3 * PPU, Y(0) - 0.3 * PPU, 8.6 * PPU, 9.6 * PPU);
    g.lineWidth = 6; g.strokeRect(X(0), Y(0), 8 * PPU, 9 * PPU);
    g.lineWidth = 4;
    const line = (x0, y0, x1, y1) => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
    for (let r = 1; r < 9; r++) line(X(0), Y(r), X(8), Y(r));
    for (let c = 1; c < 8; c++) { line(X(c), Y(0), X(c), Y(4)); line(X(c), Y(5), X(c), Y(9)); }
    line(X(3), Y(0), X(5), Y(2)); line(X(5), Y(0), X(3), Y(2));
    line(X(3), Y(7), X(5), Y(9)); line(X(5), Y(7), X(3), Y(9));
    // 炮位與兵位的十字花
    const mark = (r, c) => {
      const d = 0.09 * PPU, l = 0.2 * PPU;
      for (const sx of [-1, 1]) {
        if ((sx < 0 && c === 0) || (sx > 0 && c === 8)) continue;
        for (const sy of [-1, 1]) {
          const x = X(c) + sx * d, y = Y(r) + sy * d;
          g.beginPath(); g.moveTo(x + sx * l, y); g.lineTo(x, y); g.lineTo(x, y + sy * l); g.stroke();
        }
      }
    };
    g.lineWidth = 3.5;
    for (const r of [2, 7]) for (const c of [1, 7]) mark(r, c);
    for (const r of [3, 6]) for (const c of [0, 2, 4, 6, 8]) mark(r, c);
    // 楚河漢界：楚河朝黑方，漢界朝紅方
    g.font = `900 ${0.62 * PPU}px ${DISPLAY_FONT}`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(48,22,8,0.82)';
    g.save(); g.translate(X(2), Y(4.5)); g.rotate(Math.PI); g.fillText('楚　河', 0, 0); g.restore();
    g.fillText('漢　界', X(6), Y(4.5));
    // 路數
    g.font = `700 ${0.3 * PPU}px ${DISPLAY_FONT}`;
    g.fillStyle = 'rgba(48,22,8,0.75)';
    const red = '九八七六五四三二一';
    for (let c = 0; c < 9; c++) {
      g.fillText(red[c], X(c), Y(9) + 0.58 * PPU);
      g.save(); g.translate(X(c), Y(0) - 0.58 * PPU); g.rotate(Math.PI); g.fillText(String(c + 1), 0, 0); g.restore();
    }
    return canvasTex(cv);
  }

  // 棋子頂面。uv 與 CylinderGeometry 頂蓋相同：u ↔ +z，v ↔ +x，半徑 CAP_R 對到貼圖邊緣。
  function glyphTextures(code) {
    const side = code > 0 ? 1 : -1, S = 512;
    const cv = makeCanvas(S, S), g = cv.getContext('2d');
    const bump = makeCanvas(S, S), b = bump.getContext('2d');
    g.fillStyle = side > 0 ? '#9a2216' : '#1a1f24'; g.fillRect(0, 0, S, S);
    g.save(); g.beginPath(); g.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2); g.clip();
    woodGrain(g, S, S, '#ead9b4', '#a27a45', '#fff3d6', 70, false);
    const sh = g.createRadialGradient(S * 0.4, S * 0.36, S * 0.05, S / 2, S / 2, S / 2);
    sh.addColorStop(0, 'rgba(255,250,235,0.35)'); sh.addColorStop(0.75, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(90,50,10,0.35)');
    g.fillStyle = sh; g.fillRect(0, 0, S, S);
    g.restore();
    b.fillStyle = '#fff'; b.fillRect(0, 0, S, S);
    const inkCol = side > 0 ? '#b0241a' : '#15181b';
    const draw = (ctx, color, dx, dy) => {
      ctx.strokeStyle = color; ctx.fillStyle = color;
      ctx.lineWidth = S * 0.022;
      ctx.beginPath(); ctx.arc(S / 2 + dx, S / 2 + dy, S * 0.405, 0, Math.PI * 2); ctx.stroke();
      ctx.font = `900 ${S * 0.56}px ${DISPLAY_FONT}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(pname(code), S / 2 + dx, S / 2 + dy + S * 0.035);
    };
    draw(g, 'rgba(255,248,230,0.7)', 3, 3);     // 刻痕下緣的反光
    draw(g, inkCol, 0, 0);
    draw(b, '#202020', 0, 0);
    return { map: canvasTex(cv), bump: canvasTex(bump, false) };
  }

  function bannerTexture(side) {
    const W = 512, H = 900, cv = makeCanvas(W, H), g = cv.getContext('2d');
    const field = side > 0 ? '#a8231a' : '#161b22', trim = side > 0 ? '#e2b25e' : '#8cc8d4';
    g.fillStyle = field; g.fillRect(0, 0, W, H);
    // 布紋
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(0,0,0,${rand(0.02, 0.06)})`; g.fillRect(0, rand(0, H), W, 1); }
    for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(255,255,255,${rand(0.01, 0.03)})`; g.fillRect(rand(0, W), 0, 1, H); }
    // 鋸齒火焰邊
    g.fillStyle = side > 0 ? '#2a0f0b' : '#0b0d10';
    g.fillRect(0, 0, 46, H); g.fillRect(W - 46, 0, 46, H);
    g.fillStyle = trim;
    for (let y = 0; y < H; y += 46) {
      for (const x of [46, W - 46]) {
        const d = x < W / 2 ? 1 : -1;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + d * 22, y + 23); g.lineTo(x, y + 46); g.fill();
      }
    }
    g.strokeStyle = trim; g.lineWidth = 6; g.strokeRect(70, 30, W - 140, H - 60);
    g.lineWidth = 2; g.strokeRect(82, 42, W - 164, H - 84);
    // 主字
    g.beginPath(); g.arc(W / 2, H * 0.44, 165, 0, Math.PI * 2);
    g.fillStyle = side > 0 ? '#1c0d0a' : '#f0e6cf'; g.fill();
    g.lineWidth = 10; g.strokeStyle = trim; g.stroke();
    g.font = `900 230px ${DISPLAY_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = side > 0 ? '#f3c66f' : '#141a20';
    g.fillText(side > 0 ? '漢' : '楚', W / 2, H * 0.44 + 12);
    g.font = `900 64px ${DISPLAY_FONT}`; g.fillStyle = trim;
    g.fillText(side > 0 ? '紅　軍' : '黑　軍', W / 2, H * 0.8);
    return canvasTex(cv);
  }

  // ---------- 場景 ----------
  const PIECE = { R: 0.435, H: 0.284, CAP_R: 0.398 };
  const pieceGroup = new THREE.Group();
  const decalGroup = new THREE.Group();
  scene.add(pieceGroup, decalGroup);
  const MAT = {};
  const GEO = {};
  const world = { braziers: [], banners: [], key: null, flashLight: null };

  function buildEnvironment() {
    const env = new THREE.Scene();
    // 天穹用頂點色：內建材質會替 PMREM 的 RGBE 目標正確編碼
    const skyGeo = new THREE.SphereGeometry(20, 32, 16);
    const sp = skyGeo.attributes.position, cols = new Float32Array(sp.count * 3);
    const top = new THREE.Color(0.07, 0.09, 0.15), hor = new THREE.Color(0.32, 0.16, 0.09), bot = new THREE.Color(0.03, 0.02, 0.02), tc = new THREE.Color();
    for (let i = 0; i < sp.count; i++) {
      const h = sp.getY(i) / 20;
      if (h > 0) tc.copy(hor).lerp(top, Math.pow(h, 0.55)); else tc.copy(hor).lerp(bot, Math.pow(-h, 0.4));
      cols[i * 3] = tc.r; cols[i * 3 + 1] = tc.g; cols[i * 3 + 2] = tc.b;
    }
    skyGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    const sky = new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }));
    env.add(sky);
    const panel = (color, x, y, z, w, h) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m);
    };
    panel(new THREE.Color(3.2, 2.4, 1.6), 7, 9, 8, 8, 5);
    panel(new THREE.Color(1.8, 0.5, 0.25), -9, 1.5, 6, 6, 2.5);
    panel(new THREE.Color(0.3, 0.8, 1.3), 6, 2, -10, 6, 2.5);
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(env, 0.03).texture;
    pm.dispose();
  }

  function buildWorld() {
    buildEnvironment();
    scene.add(new THREE.HemisphereLight(lin(0x7f8fb5), lin(0x2b140b), 0.5));
    const key = new THREE.DirectionalLight(lin(0xffe0b5), 2.6);
    key.position.set(4.5, 13, 7.5);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -8.5, right: 8.5, top: 8.5, bottom: -8.5, near: 2, far: 30 });
    key.shadow.bias = -0.0004; key.shadow.normalBias = 0.025;
    scene.add(key, key.target);
    world.key = key;
    const rimR = new THREE.PointLight(lin(0xff5a30), 1.4, 18, 2); rimR.position.set(0, 2.6, 9);
    const rimB = new THREE.PointLight(lin(0x3fa8ff), 1.2, 18, 2); rimB.position.set(0, 2.6, -9);
    scene.add(rimR, rimB);
    world.flashLight = new THREE.PointLight(lin(0xffb060), 0, 9, 2);
    scene.add(world.flashLight);

    // 棋盤
    MAT.board = new THREE.MeshStandardMaterial({ map: boardTexture(), roughness: 0.58, metalness: 0 });
    MAT.lacquer = new THREE.MeshStandardMaterial({ color: lin(0x3a0f0b), roughness: 0.28, metalness: 0.05 });
    MAT.ebony = new THREE.MeshStandardMaterial({ color: lin(0x15100f), roughness: 0.35, metalness: 0.05 });
    MAT.gold = new THREE.MeshStandardMaterial({ color: lin(0xd8a650), roughness: 0.3, metalness: 1 });
    MAT.stone = new THREE.MeshStandardMaterial({ color: lin(0x2a2826), roughness: 0.9, metalness: 0 });
    MAT.bronze = new THREE.MeshStandardMaterial({ color: lin(0x9c6a34), roughness: 0.38, metalness: 0.9 });
    const box = (w, h, d, mat, x, y, z, shadow = true) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z); m.receiveShadow = true; m.castShadow = shadow; scene.add(m); return m;
    };
    box(10.2, 0.3, 11.2, [MAT.lacquer, MAT.lacquer, MAT.board, MAT.lacquer, MAT.lacquer, MAT.lacquer], 0, -0.15, 0, false);
    const fw = 0.32, fh = 0.36, fy = 0.05 - fh / 2;
    box(10.2 + fw * 2, fh, fw, MAT.lacquer, 0, fy, 5.6 + fw / 2);
    box(10.2 + fw * 2, fh, fw, MAT.lacquer, 0, fy, -5.6 - fw / 2);
    box(fw, fh, 11.2, MAT.lacquer, 5.1 + fw / 2, fy, 0);
    box(fw, fh, 11.2, MAT.lacquer, -5.1 - fw / 2, fy, 0);
    const gt = 0.035;
    box(10.2 + fw * 2 + gt, gt, gt, MAT.gold, 0, 0.05, 5.6 + fw, false);
    box(10.2 + fw * 2 + gt, gt, gt, MAT.gold, 0, 0.05, -5.6 - fw, false);
    box(gt, gt, 11.2 + fw * 2 + gt, MAT.gold, 5.1 + fw, 0.05, 0, false);
    box(gt, gt, 11.2 + fw * 2 + gt, MAT.gold, -5.1 - fw, 0.05, 0, false);
    box(11.6, 0.55, 12.6, MAT.ebony, 0, -0.525, 0);
    box(11.7, 0.06, 12.7, MAT.gold, 0, -0.33, 0, false);
    box(13.8, 0.32, 15.2, MAT.stone, 0, -0.96, 0);

    // 火盆
    const bowlGeo = new THREE.LatheGeometry([[0.05, 0], [0.3, 0.05], [0.44, 0.22], [0.48, 0.34], [0.44, 0.34], [0.38, 0.24], [0.05, 0.14]].map(([x, y]) => new THREE.Vector2(x, y)), 24);
    const coalMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.55, 0.15), toneMapped: false });
    for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const g = new THREE.Group();
      g.position.set(sx * 6.25, -0.8, sz * 6.95);
      const legGeo = new THREE.CylinderGeometry(0.03, 0.04, 0.95, 6);
      for (let i = 0; i < 3; i++) {
        const leg = new THREE.Mesh(legGeo, MAT.bronze);
        const a = (i / 3) * Math.PI * 2;
        leg.position.set(Math.cos(a) * 0.2, 0.45, Math.sin(a) * 0.2);
        leg.rotation.set(Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25);
        leg.castShadow = true; g.add(leg);
      }
      const bowl = new THREE.Mesh(bowlGeo, MAT.bronze); bowl.position.y = 0.88; bowl.castShadow = true; g.add(bowl);
      const coal = new THREE.Mesh(new THREE.CircleGeometry(0.38, 20), coalMat); coal.rotation.x = -Math.PI / 2; coal.position.y = 1.12; g.add(coal);
      const light = new THREE.PointLight(lin(0xff8a3a), 1.6, 9, 2); light.position.y = 1.6; g.add(light);
      scene.add(g);
      world.braziers.push({ group: g, light, top: V3(g.position.x, g.position.y + 1.16, g.position.z), acc: 0, seed: Math.random() * 100 });
    }

    // 軍旗：每方一面，立在己方底線後
    for (const side of [1, -1]) {
      const g = new THREE.Group();
      g.position.set(0, -0.8, side * 7.25);
      if (side > 0) g.rotation.y = Math.PI;      // 紅旗面朝黑方
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 4.6, 10), MAT.ebony);
      pole.position.y = 2.3; pole.castShadow = true; g.add(pole);
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.0, 8), MAT.ebony);
      bar.rotation.z = Math.PI / 2; bar.position.y = 4.3; g.add(bar);
      for (const x of [-1, 1]) {
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), MAT.gold); cap.position.set(x, 4.3, 0); g.add(cap);
      }
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.4, 8), MAT.gold); tip.position.y = 4.8; g.add(tip);
      const geo = new THREE.PlaneGeometry(1.7, 3.0, 12, 24); geo.translate(0, -1.5, 0);
      const cloth = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: bannerTexture(side), side: THREE.DoubleSide, roughness: 0.85, metalness: 0 }));
      cloth.position.set(0, 4.25, 0.02); cloth.castShadow = true;
      g.add(cloth);
      scene.add(g);
      world.banners.push({ group: g, geo, base: Float32Array.from(geo.attributes.position.array), phase: side > 0 ? 0 : 2.1 });
    }

    // 棋子幾何與材質
    GEO.body = new THREE.LatheGeometry([[0, 0], [0.405, 0], [0.425, 0.012], [0.435, 0.045], [0.435, 0.215], [0.427, 0.25], [0.412, 0.27], [0.398, 0.278], [0, 0.278]].map(([x, y]) => new THREE.Vector2(x, y)), 56);
    GEO.cap = new THREE.CylinderGeometry(PIECE.CAP_R, PIECE.CAP_R, 0.008, 64); GEO.cap.translate(0, 0.28, 0);
    GEO.plane = new THREE.PlaneGeometry(1, 1); GEO.plane.rotateX(-Math.PI / 2);
    GEO.vplane = new THREE.PlaneGeometry(1, 1);
    MAT.body = {
      1: new THREE.MeshStandardMaterial({ color: lin(0xa3261a), roughness: 0.3, metalness: 0.05, side: THREE.DoubleSide }),
      '-1': new THREE.MeshStandardMaterial({ color: lin(0x1e252b), roughness: 0.3, metalness: 0.1, side: THREE.DoubleSide })
    };
    MAT.cap = {};
    for (const side of [1, -1]) for (let t = K; t <= P; t++) {
      const { map, bump } = glyphTextures(side * t);
      MAT.cap[side * t] = new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 0.012, roughness: 0.5, metalness: 0 });
    }
    MAT.wood = new THREE.MeshStandardMaterial({ color: lin(0x6b4423), roughness: 0.7 });
    MAT.steel = new THREE.MeshStandardMaterial({ color: lin(0xd8dde2), roughness: 0.2, metalness: 1, emissive: lin(0x332211) });
    MAT.tassel = { 1: new THREE.MeshStandardMaterial({ color: lin(0xd83020), roughness: 0.8 }), '-1': new THREE.MeshStandardMaterial({ color: lin(0x2a3a48), roughness: 0.8 }) };
  }

  // ---------- 粒子 ----------
  class Particles {
    constructor(max, blending, tex) {
      this.max = max; this.list = [];
      this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3);
      this.size = new Float32Array(max); this.alpha = new Float32Array(max);
      const geo = new THREE.BufferGeometry();
      const attr = (arr, n) => new THREE.BufferAttribute(arr, n).setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('position', attr(this.pos, 3));
      geo.setAttribute('aColor', attr(this.col, 3));
      geo.setAttribute('aSize', attr(this.size, 1));
      geo.setAttribute('aAlpha', attr(this.alpha, 1));
      geo.setDrawRange(0, 0);
      this.uniforms = { uMap: { value: tex }, uScale: { value: 600 } };
      const mat = new THREE.ShaderMaterial({
        uniforms: this.uniforms, transparent: true, depthWrite: false, blending,
        vertexShader: 'attribute vec3 aColor; attribute float aSize; attribute float aAlpha; uniform float uScale; varying vec3 vC; varying float vA; void main(){ vC = aColor; vA = aAlpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * uScale / max(0.2, -mv.z); gl_Position = projectionMatrix * mv; }',
        fragmentShader: 'uniform sampler2D uMap; varying vec3 vC; varying float vA; void main(){ vec4 t = texture2D(uMap, gl_PointCoord); float a = t.a * vA; if (a < 0.004) discard; gl_FragColor = vec4(vC * t.rgb, a); }'
      });
      this.geo = geo;
      this.points = new THREE.Points(geo, mat);
      this.points.frustumCulled = false;
      this.points.renderOrder = 5;
      scene.add(this.points);
    }
    spawn(p, v, life, s0, s1, c0, c1, alpha, grav, drag) {
      if (this.list.length >= this.max) this.list.shift();
      this.list.push({ x: p.x, y: p.y, z: p.z, vx: v.x, vy: v.y, vz: v.z, t: 0, life, s0, s1, c0, c1: c1 || c0, a: alpha, g: grav || 0, d: drag || 0 });
    }
    update(dt) {
      const L = this.list; let n = 0;
      for (let i = 0; i < L.length; i++) {
        const p = L[i];
        p.t += dt;
        if (p.t >= p.life) continue;
        const k = p.t / p.life, damp = Math.max(0, 1 - p.d * dt);
        p.vy -= p.g * dt; p.vx *= damp; p.vy *= damp; p.vz *= damp;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.y < -0.9 && p.g > 0) { p.y = -0.9; p.vy *= -0.3; }
        const j = n * 3;
        this.pos[j] = p.x; this.pos[j + 1] = p.y; this.pos[j + 2] = p.z;
        this.col[j] = lerp(p.c0[0], p.c1[0], k); this.col[j + 1] = lerp(p.c0[1], p.c1[1], k); this.col[j + 2] = lerp(p.c0[2], p.c1[2], k);
        this.size[n] = lerp(p.s0, p.s1, k);
        this.alpha[n] = p.a * Math.min(1, k * 10) * (1 - k);
        L[n++] = p;
      }
      L.length = n;
      this.geo.setDrawRange(0, n);
      for (const key of ['position', 'aColor', 'aSize', 'aAlpha']) this.geo.attributes[key].needsUpdate = true;
    }
  }
  let glowP, smokeP;
  const randDir = () => { const z = rand(-1, 1), a = rand(0, Math.PI * 2), r = Math.sqrt(1 - z * z); return V3(r * Math.cos(a), z, r * Math.sin(a)); };
  const SIDE_GLOW = { 1: 0xff6a3a, '-1': 0x5cc8ff };

  function sparks(p, n, colA = 0xfff0b8, colB = 0xff6a20, speed = 1) {
    for (let i = 0; i < n; i++) {
      const d = randDir(), s = rand(2, 6.5) * speed;
      glowP.spawn(p, V3(d.x * s, Math.abs(d.y) * s * 0.7 + rand(0.5, 2.5), d.z * s), rand(0.25, 0.6), rand(0.07, 0.13), 0.02, C3(colA), C3(colB), 1, 9, 1.6);
    }
  }
  function fireBurst(p, n, power = 1) {
    for (let i = 0; i < n; i++) {
      const d = randDir(), s = rand(0.6, 3.2) * power;
      glowP.spawn(V3(p.x + d.x * 0.15, p.y + Math.abs(d.y) * 0.1, p.z + d.z * 0.15), V3(d.x * s, Math.abs(d.y) * s + rand(0.5, 1.8), d.z * s), rand(0.35, 0.85), rand(0.35, 0.75) * power, 0.1, C3(0xfff1b0), C3(0xc0300a), 0.9, -1.2, 2.6);
    }
  }
  function smoke(p, n, power = 1, col = 0x3a302a, rise = 0.8) {
    for (let i = 0; i < n; i++) {
      const d = randDir(), s = rand(0.3, 1.4) * power;
      smokeP.spawn(V3(p.x + d.x * 0.2, p.y + 0.05, p.z + d.z * 0.2), V3(d.x * s, Math.abs(d.y) * s * 0.5 + rand(0.2, 0.6) * rise, d.z * s), rand(0.9, 1.7), rand(0.35, 0.6) * power, rand(0.9, 1.5) * power, C3(col), C3(0x16120f), 0.55, -0.15, 1.4);
    }
  }
  function landDust(p, power = 1) {
    const n = Math.round(14 * power);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand(-0.2, 0.2), s = rand(0.8, 1.7) * power;
      smokeP.spawn(V3(p.x + Math.cos(a) * 0.38, 0.05, p.z + Math.sin(a) * 0.38), V3(Math.cos(a) * s, rand(0.1, 0.45), Math.sin(a) * s), rand(0.5, 0.95), 0.22 * power, 0.6 * power, C3(0x9c8466), C3(0x5a4a3c), 0.4, 0, 3.2);
    }
  }
  function dustRing(p, power = 1) {
    const n = Math.round(30 * power);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, s = rand(2.5, 4.2) * power;
      smokeP.spawn(V3(p.x + Math.cos(a) * 0.5, 0.08, p.z + Math.sin(a) * 0.5), V3(Math.cos(a) * s, rand(0.2, 0.9), Math.sin(a) * s), rand(0.7, 1.3), 0.35 * power, 1.1 * power, C3(0xa48c6c), C3(0x4a3e34), 0.5, 0, 2.6);
    }
  }
  function motes(p, n, col = 0xffe08a, up = 1) {
    for (let i = 0; i < n; i++) {
      const d = randDir();
      glowP.spawn(V3(p.x + d.x * 0.35, p.y + rand(0, 0.3), p.z + d.z * 0.35), V3(d.x * 0.4, rand(0.8, 2.4) * up, d.z * 0.4), rand(0.6, 1.3), rand(0.08, 0.16), 0.02, C3(0xffffff), C3(col), 1, -0.4, 0.8);
    }
  }

  // ---------- 一次性特效物件 ----------
  const fx = [];
  function addFx(update) { fx.push({ update }); }
  function flash(p, color, size, dur) {
    const mat = new THREE.SpriteMaterial({ map: TEX.glow, color, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true, toneMapped: false });
    const s = new THREE.Sprite(mat); s.position.copy(p); s.renderOrder = 8; scene.add(s);
    let t = 0;
    addFx((dt) => {
      t += dt; const k = t / dur;
      if (k >= 1) { scene.remove(s); mat.dispose(); return false; }
      s.scale.setScalar(size * (0.6 + 0.8 * E.outQ(k))); mat.opacity = 1 - k; return true;
    });
    const L = world.flashLight;
    L.position.copy(p).add(V3(0, 0.6, 0)); L.color.setHex(color).convertSRGBToLinear(); L.intensity = 6 * size;
  }
  function shockRing(p, color, size, dur, y = 0.03, vertical = null) {
    const mat = new THREE.MeshBasicMaterial({ map: TEX.ring, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
    const m = new THREE.Mesh(vertical ? GEO.vplane : GEO.plane, mat);
    m.position.copy(p); if (!vertical) m.position.y = y;
    if (vertical) m.lookAt(p.clone().add(vertical));
    m.renderOrder = 6; scene.add(m);
    let t = 0;
    addFx((dt) => {
      t += dt; const k = t / dur;
      if (k >= 1) { scene.remove(m); mat.dispose(); return false; }
      m.scale.setScalar(lerp(0.3, size, E.outC(k))); mat.opacity = 1 - E.inQ(k); return true;
    });
  }
  function crack(p, size) {
    const mat = new THREE.MeshBasicMaterial({ map: TEX.crack, transparent: true, depthWrite: false, opacity: 0.9, polygonOffset: true, polygonOffsetFactor: -2 });
    const m = new THREE.Mesh(GEO.plane, mat);
    m.position.set(p.x, 0.004, p.z); m.rotation.y = rand(0, Math.PI * 2); m.scale.setScalar(size);
    decalGroup.add(m);
    let t = 0;
    addFx((dt) => {
      t += dt;
      if (t > 4.5) { decalGroup.remove(m); mat.dispose(); return false; }
      mat.opacity = 0.9 * (t < 3.2 ? 1 : 1 - (t - 3.2) / 1.3); return true;
    });
  }
  let shakeAmp = 0, hitstop = 0, speed = 1, slowmo = 1;
  function addShake(a) { shakeAmp = Math.max(shakeAmp, reduceMotion ? a * 0.25 : a); }
  function screenFlash(a) {
    const el = $('#flash');
    el.style.transition = 'none'; el.style.opacity = String(reduceMotion ? a * 0.4 : a);
    void el.offsetWidth;
    el.style.transition = 'opacity .45s ease-out'; el.style.opacity = '0';
  }
  function impact(p, o = {}) {
    const power = o.power == null ? 1 : o.power;
    hitstop = Math.max(hitstop, o.stop == null ? 0.08 : o.stop);
    addShake(o.shake == null ? 0.2 * power : o.shake);
    flash(p, o.flash || 0xffcf8a, 1.8 * power, 0.3);
    if (o.ring !== false) shockRing(p, o.ringColor || 0xffc070, 2.6 * power, 0.5);
    sparks(p, Math.round((o.sparks || 46) * power), o.sparkA, o.sparkB);
    screenFlash(o.screen == null ? 0.22 * power : o.screen);
    Sfx.play(o.sound || 'hit', power);
  }

  // 棋子碎片：楔形擠出幾何，頂面 uv 對齊原棋子
  function floorAt(x, z) {
    const ax = Math.abs(x), az = Math.abs(z);
    if (ax < 5.1 && az < 5.6) return 0;
    if (ax < 5.42 && az < 5.92) return 0.05;
    if (ax < 5.8 && az < 6.3) return -0.25;
    if (ax < 6.9 && az < 7.6) return -0.8;
    return -9;
  }
  function wedgeGeo(t0, t1, jag) {
    const R0 = PIECE.R, H = PIECE.H, CR = PIECE.CAP_R;
    const pt = (r, th) => [r * Math.sin(th), -r * Math.cos(th)];
    const shape = new THREE.Shape();
    const mid = (t0 + t1) / 2;
    const c0 = jag ? pt(rand(0, 0.05), mid) : [0, 0];
    shape.moveTo(c0[0], c0[1]);
    if (jag) { const m0 = pt(R0 * rand(0.35, 0.6), t0 + rand(-0.12, 0.12)); shape.lineTo(m0[0], m0[1]); }
    const segs = Math.max(2, Math.ceil(((t1 - t0) / (Math.PI * 2)) * 40));
    for (let s = 0; s <= segs; s++) { const q = pt(R0, t0 + ((t1 - t0) * s) / segs); shape.lineTo(q[0], q[1]); }
    if (jag) { const m1 = pt(R0 * rand(0.35, 0.6), t1 + rand(-0.12, 0.12)); shape.lineTo(m1[0], m1[1]); }
    const geo = new THREE.ExtrudeGeometry(shape, { depth: H, bevelEnabled: false, curveSegments: 1 });
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position, uv = geo.attributes.uv, g0 = geo.groups[0];
    for (let i = g0.start; i < g0.start + g0.count; i++) uv.setXY(i, 0.5 + pos.getZ(i) / (2 * CR), 0.5 + pos.getX(i) / (2 * CR));
    geo.computeBoundingBox();
    const c = geo.boundingBox.getCenter(V3());
    geo.translate(-c.x, -c.y, -c.z);
    return { geo, c };
  }
  const tmpQ = new THREE.Quaternion();
  function addShard(mesh, v, w, life) {
    mesh.castShadow = true;
    scene.add(mesh);
    let t = 0;
    const wl = w.length(), axis = wl > 0 ? w.clone().divideScalar(wl) : V3(1, 0, 0);
    let spin = wl;
    addFx((dt) => {
      t += dt;
      v.y -= 18 * dt;
      mesh.position.addScaledVector(v, dt);
      const fl = floorAt(mesh.position.x, mesh.position.z) + 0.05;
      if (mesh.position.y < fl && v.y < 0) {
        mesh.position.y = fl; v.y *= -0.3; v.x *= 0.55; v.z *= 0.55; spin *= 0.55;
      }
      mesh.quaternion.premultiply(tmpQ.setFromAxisAngle(axis, spin * dt));
      if (t > life - 0.35) mesh.scale.setScalar(Math.max(0.001, (life - t) / 0.35));
      if (t >= life) { scene.remove(mesh); mesh.geometry.dispose(); return false; }
      return true;
    });
  }
  function shatter(obj, mode, o = {}) {
    obj.root.updateMatrixWorld(true);
    const center = V3().setFromMatrixPosition(obj.root.matrixWorld);
    const faceM = obj.face.matrixWorld.clone();
    pieceGroup.remove(obj.root);
    obj.dead = true;
    const dir = o.dir || V3();
    const power = o.power || 1;
    const mats = [MAT.cap[obj.code], MAT.body[obj.side]];
    const pieces = [];
    if (mode === 'split') {
      const a = o.angle == null ? rand(0, Math.PI) : o.angle;
      pieces.push([a, a + Math.PI, false], [a + Math.PI, a + Math.PI * 2, false]);
    } else {
      const n = o.n || 7, cuts = [];
      const a0 = rand(0, Math.PI * 2);
      for (let i = 0; i < n; i++) cuts.push(a0 + ((i + rand(-0.3, 0.3)) / n) * Math.PI * 2);
      for (let i = 0; i < n; i++) pieces.push([cuts[i], i === n - 1 ? cuts[0] + Math.PI * 2 : cuts[i + 1], true]);
    }
    for (const [t0, t1, jag] of pieces) {
      const { geo, c } = wedgeGeo(t0, t1, jag);
      const mesh = new THREE.Mesh(geo, mats);
      const m4 = faceM.clone().multiply(new THREE.Matrix4().makeTranslation(c.x, c.y, c.z));
      const scl = V3();
      m4.decompose(mesh.position, mesh.quaternion, scl);
      const out = mesh.position.clone().sub(center).setY(0);
      if (out.lengthSq() < 1e-6) out.copy(randDir()).setY(0);
      out.normalize();
      let v, w, life = rand(1.5, 2.1);
      if (mode === 'split') {
        v = out.clone().multiplyScalar(1.3).add(V3(0, 1.6, 0));
        w = UP.clone().cross(out).multiplyScalar(3.2);
        life = 1.9;
      } else if (mode === 'crush') {
        v = out.clone().multiplyScalar(rand(3, 5.2) * power).add(V3(0, rand(1, 2.6), 0));
        w = randDir().multiplyScalar(rand(6, 14));
      } else if (mode === 'explode') {
        v = out.clone().multiplyScalar(rand(3, 6) * power).add(V3(0, rand(5, 9) * power, 0)).addScaledVector(dir, 1.2);
        w = randDir().multiplyScalar(rand(8, 18));
      } else {
        v = out.clone().multiplyScalar(rand(2, 3.6)).addScaledVector(dir, rand(1.5, 3.5) * power).add(V3(0, rand(2.8, 5.2), 0));
        if (o.motion) v.addScaledVector(o.motion, 0.35);
        w = randDir().multiplyScalar(rand(6, 14));
      }
      addShard(mesh, v, w, life);
    }
    // 木屑小塊
    if (!GEO.chip) GEO.chip = new THREE.TetrahedronGeometry(0.06);
    const chips = mode === 'split' ? 4 : 10;
    for (let i = 0; i < chips; i++) {
      const m = new THREE.Mesh(GEO.chip, MAT.body[obj.side]);
      m.position.copy(center).add(V3(rand(-0.2, 0.2), rand(0.1, 0.25), rand(-0.2, 0.2)));
      m.scale.setScalar(rand(0.6, 1.4));
      const d = randDir();
      addShardChip(m, V3(d.x * rand(2, 5), rand(2, 6), d.z * rand(2, 5)).addScaledVector(dir, 1.5));
    }
    const glowCol = SIDE_GLOW[obj.side];
    const mid = center.clone().add(V3(0, 0.18, 0));
    sparks(mid, 26, 0xffffff, glowCol, 0.9);
    smoke(mid, mode === 'explode' ? 18 : 8, 0.8, 0x6b5640);
    motes(mid, 14, glowCol);
    Sfx.play('shatter', power);
    obj.root.traverse((n) => { if (n.geometry && n.geometry !== GEO.body && n.geometry !== GEO.cap) n.geometry.dispose(); });
  }
  function addShardChip(m, v) {
    scene.add(m);
    const w = randDir(); let t = 0; const life = rand(1, 1.6);
    addFx((dt) => {
      t += dt; v.y -= 18 * dt; m.position.addScaledVector(v, dt);
      const fl = floorAt(m.position.x, m.position.z) + 0.03;
      if (m.position.y < fl && v.y < 0) { m.position.y = fl; v.y *= -0.35; v.x *= 0.6; v.z *= 0.6; }
      m.rotateOnAxis(w, dt * 9);
      if (t > life - 0.3) m.scale.multiplyScalar(0.9);
      if (t >= life) { scene.remove(m); return false; }
      return true;
    });
  }

  // ---------- 補間 ----------
  const tweens = new Set();
  function tween(d, fn, ease = E.io) {
    let tw;
    const p = new Promise((res) => {
      tw = { t: 0, d: Math.max(d, 1e-4), fn, ease, res };
      fn(ease(0), 0);
      tweens.add(tw);
    });
    p.cancel = () => { if (tweens.delete(tw)) tw.res(); };
    return p;
  }
  const wait = (d) => tween(d, () => {});
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  function updateTweens(dt) {
    for (const tw of Array.from(tweens)) {
      tw.t += dt;
      const k = Math.min(1, tw.t / tw.d);
      tw.fn(tw.ease(k), k);
      if (k >= 1) { tweens.delete(tw); tw.res(); }
    }
  }

  // ---------- 棋子 ----------
  const sqPos = (sq, out = V3()) => out.set(XQ.colOf(sq) - 4, 0, XQ.rowOf(sq) - 4.5);
  let objs = new Array(90).fill(null);
  function makePiece(code, sq) {
    const side = code > 0 ? 1 : -1, type = Math.abs(code);
    const root = new THREE.Group(), face = new THREE.Group();
    root.add(face);
    const body = new THREE.Mesh(GEO.body, MAT.body[side]);
    body.castShadow = true; body.receiveShadow = true;
    const cap = new THREE.Mesh(GEO.cap, [MAT.body[side], MAT.cap[code], MAT.body[side]]);
    cap.receiveShadow = true;
    face.add(body, cap);
    sqPos(sq, root.position);
    const obj = { code, side, type, sq, root, face, body, cap, dead: false, lift: null };
    body.userData.obj = obj; cap.userData.obj = obj;
    pieceGroup.add(root);
    return obj;
  }
  function clearPieces() {
    for (const o of objs) if (o) pieceGroup.remove(o.root);
    objs = new Array(90).fill(null);
  }
  function moveTo(o, to, d, ease = E.io, arcH = 0) {
    const from = o.root.position.clone();
    return tween(d, (k) => {
      o.root.position.lerpVectors(from, to, k);
      if (arcH) o.root.position.y = lerp(from.y, to.y, k) + Math.sin(Math.PI * k) * arcH;
    }, ease);
  }
  const tiltAxis = (dir) => V3(dir.z, 0, -dir.x);   // 正角度 → 前緣下壓
  const setTilt = (o, axis, ang) => o.root.quaternion.setFromAxisAngle(axis, ang);
  function trailOn(o, dust) {
    let acc = 0, alive = true;
    const col = SIDE_GLOW[o.side];
    addFx((dt) => {
      if (!alive) return false;
      acc += dt;
      while (acc > 0.02) {
        acc -= 0.02;
        const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.32, depthWrite: false, toneMapped: false });
        const g = new THREE.Mesh(GEO.body, mat);
        g.position.copy(o.root.position); g.quaternion.copy(o.root.quaternion); scene.add(g);
        let t = 0;
        addFx((d2) => {
          t += d2; const k = t / 0.3;
          if (k >= 1) { scene.remove(g); mat.dispose(); return false; }
          mat.opacity = 0.32 * (1 - k); g.scale.setScalar(1 + k * 0.15); return true;
        });
        if (dust) smokeP.spawn(o.root.position.clone().add(V3(rand(-0.3, 0.3), 0.04, rand(-0.3, 0.3))), V3(rand(-0.3, 0.3), rand(0.2, 0.6), rand(-0.3, 0.3)), rand(0.5, 0.9), 0.25, 0.7, C3(0x9c8466), C3(0x4a3e34), 0.45, 0, 2);
      }
      return true;
    });
    return () => { alive = false; };
  }
  function squash(v, d) {
    return tween(d, (k) => v.root.scale.set(1 + 0.35 * k, 1 - 0.6 * k, 1 + 0.35 * k), E.outQ);
  }
  function jolt(center, radius, except) {
    for (const o of objs) {
      if (!o || except.includes(o)) continue;
      const d = o.root.position.distanceTo(center);
      if (d > radius) continue;
      const base = o.root.position.y, h = 0.16 * (1 - d / radius) + 0.04;
      wait(d * 0.05).then(() => tween(0.28, (k) => { o.root.position.y = base + Math.sin(Math.PI * k) * h; }, E.lin));
    }
  }

  // ---------- 兵器道具 ----------
  function glowSprite(color, size) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
    s.scale.setScalar(size); return s;
  }
  function makeSpear(side) {
    const g = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.95, 8).rotateX(Math.PI / 2), MAT.wood); shaft.position.z = 0.02;
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.22, 10).rotateX(Math.PI / 2), MAT.steel); head.position.z = 0.6;
    const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.14, 8).rotateX(-Math.PI / 2), MAT.tassel[side]); tassel.position.z = 0.45;
    const tip = glowSprite(SIDE_GLOW[side], 0.4); tip.position.z = 0.68;
    g.add(shaft, head, tassel, tip);
    shaft.castShadow = head.castShadow = true;
    return g;
  }
  function makeCannon() {
    const base = new THREE.Group();
    const mount = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.09, 16), MAT.bronze); mount.position.y = 0.045; base.add(mount);
    const pivot = new THREE.Group(); pivot.position.y = 0.13; base.add(pivot);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.095, 0.62, 18).rotateX(Math.PI / 2), MAT.bronze); barrel.position.z = 0.16; barrel.castShadow = true; pivot.add(barrel);
    for (const z of [-0.08, 0.2, 0.44]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(z > 0.4 ? 0.08 : 0.095, 0.018, 8, 18), MAT.gold); ring.position.z = z; pivot.add(ring);
    }
    const muzzle = new THREE.Object3D(); muzzle.position.z = 0.5; pivot.add(muzzle);
    base.userData = { pivot, muzzle };
    return base;
  }
  function slashFx(p, angle, color) {
    const mat = new THREE.MeshBasicMaterial({ map: TEX.slash, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false, toneMapped: false, side: THREE.DoubleSide });
    const m = new THREE.Mesh(GEO.vplane, mat);
    m.position.copy(p); m.renderOrder = 9; scene.add(m);
    let t = 0;
    addFx((dt) => {
      t += dt; const k = t / 0.26;
      if (k >= 1) { scene.remove(m); mat.dispose(); return false; }
      m.quaternion.copy(camera.quaternion);
      m.rotateZ(angle + lerp(-0.7, 0.35, E.outC(k)));
      m.scale.setScalar(lerp(1.0, 1.75, E.outC(k)));
      mat.opacity = k < 0.25 ? 1 : 1 - (k - 0.25) / 0.75;
      return true;
    });
  }
  function makeBeam() {
    const g = new THREE.Group();
    const outerGeo = new THREE.CylinderGeometry(0.6, 0.6, 10, 32, 1, true); outerGeo.translate(0, -5, 0);
    const innerGeo = new THREE.CylinderGeometry(0.17, 0.17, 10, 16, 1, true); innerGeo.translate(0, -5, 0);
    const mo = new THREE.MeshBasicMaterial({ map: TEX.beam, color: 0xffa838, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, opacity: 0.38 });
    const mi = new THREE.MeshBasicMaterial({ map: TEX.beam, color: 0xffe6b0, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, opacity: 0.75 });
    g.add(new THREE.Mesh(outerGeo, mo), new THREE.Mesh(innerGeo, mi));
    g.userData = { mats: [mo, mi], geos: [outerGeo, innerGeo] };
    return g;
  }

  // ---------- 鏡頭 ----------
  const defaultEl = () => (window.innerWidth / window.innerHeight < 0.8 ? 1.16 : 0.98);
  const orbit = { az: 0, el: 0.98, zoom: 1, target: V3(0, 0, 0.15) };
  const cine = { w: 0, pos: V3(), look: V3() };
  const view = { x: 0, y: 0, w: 1, h: 1, W: 1, H: 1 };
  const userPos = V3(), userLook = V3(), camPos = V3(), camLook = V3();
  function layoutView() {
    const W = window.innerWidth, H = window.innerHeight;
    let top = 0, bottom = H, right = W;
    const bar = $('.top').getBoundingClientRect();
    top = bar.bottom + 4;
    const st = $('#status').getBoundingClientRect();
    const rep = $('.report').getBoundingClientRect();
    if (W <= 820) bottom = Math.min(st.top, rep.top) - 4;
    else { bottom = st.top - 4; right = rep.left - 8; }
    view.W = W; view.H = H; view.x = 0; view.y = top; view.w = right; view.h = Math.max(200, bottom - top);
  }
  function fitDistance() {
    const vf = THREE.MathUtils.degToRad(camera.fov);
    const tanV = Math.tan(vf / 2) * (view.h / view.H);
    const tanH = Math.tan(vf / 2) * (view.w / view.H);
    const el = orbit.el;
    const halfW = 5.75, halfD = 6.15;
    const projH = halfD * Math.sin(el) + 0.45 * Math.cos(el);
    const dW = halfW / tanH + halfD * Math.cos(el) * 0.95;
    const dH = projH / tanV + halfD * Math.cos(el) * 0.75;
    return Math.max(dW, dH) * 1.02;
  }
  function resize() {
    const W = window.innerWidth, H = window.innerHeight;
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    layoutView();
    const cx = view.x + view.w / 2, cy = view.y + view.h / 2;
    camera.setViewOffset(W, H, W / 2 - cx, H / 2 - cy, W, H);
    camera.updateProjectionMatrix();
    const scale = renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    glowP.uniforms.uScale.value = scale; smokeP.uniforms.uScale.value = scale;
  }
  function updateCamera(realDt) {
    const d = fitDistance() * orbit.zoom;
    userPos.set(Math.sin(orbit.az) * Math.cos(orbit.el) * d, Math.sin(orbit.el) * d, Math.cos(orbit.az) * Math.cos(orbit.el) * d).add(orbit.target);
    userLook.copy(orbit.target);
    const w = E.io(cine.w);
    camPos.lerpVectors(userPos, cine.pos, w);
    camLook.lerpVectors(userLook, cine.look, w);
    camera.position.copy(camPos);
    if (shakeAmp > 0.001) {
      camera.position.add(V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(shakeAmp * 0.35));
      shakeAmp *= Math.exp(-realDt * 10);
    }
    camera.lookAt(camLook);
  }
  // 特寫機位：橫螢幕從側面拍，直螢幕從攻方身後拍；距離依視角算到兩端都入鏡
  function cineAim(A, D, rise = 0) {
    const M = A.clone().add(D).multiplyScalar(0.5);
    const dir = D.clone().sub(A); const len = Math.max(1, dir.length()); dir.normalize();
    const vHalf = THREE.MathUtils.degToRad(camera.fov / 2) * 0.82;
    const aspect = view.w / view.h;
    const hHalf = Math.atan(Math.tan(vHalf) * aspect);
    const look = M.clone().add(V3(0, 0.3 + rise * 0.5, 0));
    if (aspect >= 1) {
      const side = V3(dir.z, 0, -dir.x);
      const toUser = userPos.clone().sub(M).setY(0).normalize();
      if (side.dot(toUser) < 0) side.negate();
      const need = Math.max((len / 2 + 0.9) / Math.tan(hHalf), (0.9 + rise) / Math.tan(vHalf), 3.6);
      const off = side.multiplyScalar(0.82).addScaledVector(toUser, 0.5).normalize();
      cine.pos.copy(look).addScaledVector(off, need * 0.9).add(V3(0, need * 0.42, 0));
    } else {
      const back = dir.clone().negate();
      const side = V3(dir.z, 0, -dir.x);
      const need = Math.max((0.9 + rise) / Math.tan(hHalf) * 0.5, (len / 2 + 1.4) / Math.tan(vHalf) * 0.95, 4.8);
      cine.pos.copy(look).addScaledVector(back, need * 0.62).addScaledVector(side, need * 0.18).add(V3(0, need * 0.78, 0));
    }
    cine.look.copy(look);
  }
  function cineIn(A, D, d = 0.45, rise = 0) {
    if (!settings.cine) return Promise.resolve();
    const from = cine.w;
    const p0 = camPos.clone(), l0 = camLook.clone();
    if (from < 0.01) { cineAim(A, D, rise); return tween(d, (k) => { cine.w = k; }, E.lin); }
    // 已在特寫中：平移到新目標
    cineAim(A, D, rise);
    const p1 = cine.pos.clone(), l1 = cine.look.clone();
    return tween(d, (k) => { cine.pos.lerpVectors(p0, p1, E.io(k)); cine.look.lerpVectors(l0, l1, E.io(k)); cine.w = 1; }, E.lin);
  }
  function cineOut(d = 0.55) {
    if (cine.w <= 0) return Promise.resolve();
    const from = cine.w;
    return tween(d, (k) => { cine.w = from * (1 - k); }, E.lin);
  }

  // ---------- 音效（全部即時合成） ----------
  const Sfx = {
    ctx: null, out: null, nb: null, on: true,
    init() {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -16; comp.ratio.value = 4;
        this.out = this.ctx.createGain(); this.out.gain.value = 0.75;
        this.out.connect(comp); comp.connect(this.ctx.destination);
        const len = this.ctx.sampleRate * 2, b = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = b.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this.nb = b;
      } catch (e) { this.ctx = null; }
    },
    env(g, t, a, d, peak) {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    },
    noise(t, o) {
      const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      const dur = o.dur || 0.3, a = o.a || 0.004;
      s.buffer = this.nb;
      f.type = o.type || 'bandpass'; f.Q.value = o.q || 1;
      f.frequency.setValueAtTime(o.f0 || 1000, t);
      f.frequency.exponentialRampToValueAtTime(o.f1 || o.f0 || 1000, t + a + dur);
      this.env(g, t, a, dur, o.gain || 0.3);
      s.connect(f); f.connect(g); g.connect(this.out);
      s.start(t, Math.random() * 1.2); s.stop(t + a + dur + 0.05);
    },
    tone(t, o) {
      const c = this.ctx, s = c.createOscillator(), g = c.createGain();
      const dur = o.dur || 0.3, a = o.a || 0.004;
      s.type = o.type || 'sine';
      s.frequency.setValueAtTime(o.f0 || 440, t);
      s.frequency.exponentialRampToValueAtTime(o.f1 || o.f0 || 440, t + a + dur);
      this.env(g, t, a, dur, o.gain || 0.2);
      s.connect(g); g.connect(this.out);
      s.start(t); s.stop(t + a + dur + 0.05);
    },
    play(name, k = 1) {
      if (!this.on || !this.ctx || this.ctx.state !== 'running') return;
      const t = this.ctx.currentTime + 0.005;
      const Nz = (o) => this.noise(t + (o.at || 0), o), T = (o) => this.tone(t + (o.at || 0), o);
      k = clamp(k, 0.2, 2);
      switch (name) {
        case 'select': T({ type: 'triangle', f0: 660, f1: 990, dur: 0.07, gain: 0.08 }); Nz({ type: 'highpass', f0: 5000, dur: 0.03, gain: 0.05 }); break;
        case 'place': Nz({ f0: 1800, f1: 1100, q: 2.5, dur: 0.07, gain: 0.5 * k }); T({ f0: 260, f1: 140, dur: 0.09, gain: 0.25 * k }); break;
        case 'whoosh': Nz({ f0: 300, f1: 2600, q: 1.1, dur: 0.3, a: 0.12, gain: 0.3 * k }); break;
        case 'rumble': Nz({ type: 'lowpass', f0: 320, f1: 120, dur: 0.5, a: 0.12, gain: 0.55 * k }); T({ f0: 55, f1: 45, dur: 0.5, a: 0.1, gain: 0.25 * k }); break;
        case 'hit': T({ f0: 150, f1: 42, dur: 0.38, gain: 0.85 * k }); Nz({ type: 'lowpass', f0: 2600, f1: 180, dur: 0.28, gain: 0.6 * k }); break;
        case 'clash':
          [1220, 1730, 2450, 3310].forEach((f, i) => T({ type: 'triangle', f0: f, f1: f * 0.985, dur: 0.5 - i * 0.07, gain: 0.07 * k }));
          Nz({ type: 'highpass', f0: 3500, dur: 0.12, gain: 0.35 * k }); break;
        case 'slash': Nz({ f0: 1600, f1: 6500, q: 2, dur: 0.15, a: 0.03, gain: 0.42 * k }); T({ type: 'sawtooth', f0: 2600, f1: 1300, dur: 0.1, gain: 0.025 }); break;
        case 'boom': T({ f0: 95, f1: 28, dur: 0.9, gain: 0.95 * k }); Nz({ type: 'lowpass', f0: 1500, f1: 60, dur: 1.1, gain: 0.85 * k }); break;
        case 'shot': T({ f0: 140, f1: 40, dur: 0.45, gain: 0.7 }); Nz({ type: 'lowpass', f0: 3000, f1: 200, dur: 0.4, gain: 0.6 }); Nz({ type: 'highpass', f0: 2000, dur: 0.08, gain: 0.3 }); break;
        case 'shatter':
          for (let i = 0; i < 7; i++) Nz({ at: Math.random() * 0.25, f0: rand(1400, 4400), q: 6, dur: rand(0.04, 0.1), gain: 0.22 * k });
          Nz({ type: 'highpass', f0: 2500, dur: 0.18, gain: 0.2 * k }); break;
        case 'drum':
          for (const at of [0, 0.19]) { T({ at, f0: 125, f1: 55, dur: 0.55, gain: at ? 0.75 : 1 }); Nz({ at, type: 'lowpass', f0: 700, f1: 120, dur: 0.12, gain: 0.45 }); }
          break;
        case 'gong':
          [196, 263, 391, 528, 702, 1047].forEach((f, i) => T({ f0: f, f1: f * 0.996, dur: 3.2 - i * 0.35, a: 0.012, gain: [0.38, 0.24, 0.18, 0.11, 0.07, 0.05][i] }));
          Nz({ f0: 900, q: 0.7, dur: 0.5, gain: 0.12 }); break;
        case 'magic': [523, 659, 784, 1047, 1319].forEach((f, i) => T({ at: i * 0.055, f0: f, f1: f * 1.01, dur: 0.9, gain: 0.07 })); break;
        case 'beam': Nz({ f0: 500, f1: 3200, q: 4, dur: 0.6, a: 0.2, gain: 0.3 }); T({ type: 'sawtooth', f0: 110, f1: 220, dur: 0.6, a: 0.1, gain: 0.04 }); break;
        case 'charge': T({ type: 'sawtooth', f0: 120, f1: 600, dur: 0.28, a: 0.22, gain: 0.05 }); Nz({ f0: 400, f1: 3000, q: 3, dur: 0.28, a: 0.22, gain: 0.12 }); break;
        case 'draw': Nz({ type: 'highpass', f0: 3000, f1: 7000, dur: 0.18, a: 0.05, gain: 0.18 }); T({ type: 'triangle', f0: 1800, f1: 2500, dur: 0.2, gain: 0.03 }); break;
        case 'rewind': T({ f0: 900, f1: 300, dur: 0.35, gain: 0.1 }); Nz({ f0: 3000, f1: 700, q: 3, dur: 0.35, gain: 0.1 }); break;
        case 'hint': [784, 1175].forEach((f, i) => T({ at: i * 0.09, type: 'triangle', f0: f, dur: 0.35, gain: 0.07 })); break;
      }
    }
  };

  // ---------- 對局狀態 ----------
  const settings = Object.assign({ mode: 'ai', human: 1, level: 1, cine: !reduceMotion, sound: true }, store.get('chuhan:settings') || {});
  let pos = new XQ.Position();
  let history = [];            // { m, text, side, cap }
  let over = null;             // { winner, reason }
  let busy = true, animating = false, thinking = false;
  let token = 0, aiJob = null;
  let selected = -1, targets = [];
  const humanTurn = () => !over && (settings.mode === 'pvp' || pos.side === settings.human);
  const aiTurn = () => !over && settings.mode === 'ai' && pos.side !== settings.human;

  // ---------- 電腦棋手（Web Worker，失敗時退回主執行緒） ----------
  let worker = null, reqId = 0;
  const pending = new Map();
  try {
    const src = '(' + XQWorkerMain.toString() + ')(' + XQEngineFactory.toString() + ');';
    worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    worker.onmessage = (e) => { const r = pending.get(e.data.id); if (r) { pending.delete(e.data.id); r(e.data.result); } };
    worker.onerror = () => {
      worker = null;
      for (const [, job] of pending) job(null);
      pending.clear();
    };
  } catch (e) { worker = null; }
  function askEngine(moves, level) {
    return new Promise((resolve) => {
      const local = () => setTimeout(() => {
        const p = new XQ.Position();
        for (const m of moves) p.make(m);
        resolve(XQ.think(p, level));
      }, 30);
      if (!worker) { local(); return; }
      const id = ++reqId;
      pending.set(id, (r) => (r ? resolve(r) : local()));
      worker.postMessage({ id, moves, level });
    });
  }
  const moveList = () => history.map((h) => h.m);

  // ---------- 棋盤標記 ----------
  const markers = [];
  let selRing = null, lastMarks = [], checkRing = null, hintObjs = [];
  function decal(tex, color, size, sq, opacity = 1, add = true) {
    const mat = new THREE.MeshBasicMaterial({ map: tex, color, transparent: true, opacity, depthWrite: false, toneMapped: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
    const m = new THREE.Mesh(GEO.plane, mat);
    sqPos(sq, m.position); m.position.y = 0.012; m.scale.setScalar(size); m.renderOrder = 3;
    m.userData = { sq, base: size, opacity };
    decalGroup.add(m);
    return m;
  }
  function removeDecal(m) { if (!m) return; decalGroup.remove(m); m.material.dispose(); }
  function clearMarkers() { while (markers.length) removeDecal(markers.pop()); removeDecal(selRing); selRing = null; }
  function showLast() {
    lastMarks.forEach(removeDecal); lastMarks = [];
    const h = history[history.length - 1];
    if (!h) return;
    lastMarks.push(decal(TEX.ring, 0xf3d9a0, 0.95, h.m & 127, 0.5), decal(TEX.ring, SIDE_GLOW[h.side], 1.25, h.m >> 7, 0.55));
  }
  function showCheck() {
    removeDecal(checkRing); checkRing = null;
    const inChk = !over && pos.inCheck(pos.side);
    $('#checkglow').classList.toggle('on', inChk);
    if (inChk) checkRing = decal(TEX.ring, 0xff2a10, 1.5, pos.kpos[pos.side > 0 ? 0 : 1], 1);
  }
  function clearHint() { hintObjs.forEach((m) => { if (m.isMesh && m.geometry !== GEO.plane) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); } else removeDecal(m); }); hintObjs = []; }

  function select(sq) {
    deselect(true);
    const o = objs[sq];
    if (!o) return;
    selected = sq;
    targets = pos.legalFrom(sq);
    Sfx.play('select');
    if (o.lift) o.lift.cancel();
    const y0 = o.root.position.y;
    o.lift = tween(0.22, (k) => { o.root.position.y = lerp(y0, 0.26, k); }, E.outBack);
    selRing = decal(TEX.ring, 0xffd27a, 1.3, sq, 0.95);
    for (const m of targets) {
      const to = m >> 7;
      markers.push(pos.b[to] ? decal(TEX.ring, 0xff4a2a, 1.45, to, 1) : decal(TEX.dot, 0xffcf7a, 0.42, to, 0.9));
    }
    if (!targets.length) setStatus(`這枚${pname(o.code)}目前無路可走`, pos.side);
  }
  function deselect(silent) {
    if (selected >= 0 && objs[selected]) {
      const o = objs[selected];
      if (o.lift) o.lift.cancel();
      const y0 = o.root.position.y;
      o.lift = tween(0.16, (k) => { o.root.position.y = lerp(y0, 0, k); }, E.outQ);
      o.face.position.y = 0;
    }
    selected = -1; targets = [];
    clearMarkers();
    if (!silent) updateStatus();
  }

  // ---------- 戰鬥演出 ----------
  function showCaption(o, v) {
    const el = $('#caption');
    el.className = o.side > 0 ? 'r' : 'b';
    el.querySelector('.who').textContent = pname(o.code);
    el.querySelector('.skill').textContent = SKILL[o.type];
    el.querySelector('.vs').textContent = `擊破 ${pname(v.code)}`;
    void el.offsetWidth; el.classList.add('on');
  }
  function showBanner(big, sub, side, stamp) {
    const el = $('#banner');
    el.className = side < 0 ? 'black' : '';
    el.querySelector('.big').textContent = big;
    el.querySelector('.sub').textContent = sub;
    el.querySelector('.stamp').textContent = stamp || '令';
    void el.offsetWidth; el.classList.add('on');
  }

  const ATTACKS = {
    [P]: async ({ o, v, A, D, dir }) => {
      const spear = makeSpear(o.side);
      spear.rotation.order = "YXZ"; spear.rotation.y = Math.atan2(dir.x, dir.z);
      spear.position.set(0, 0.38, 0); spear.rotation.x = 0.12; spear.scale.setScalar(0.01);
      o.root.add(spear);
      Sfx.play('draw');
      const back = A.clone().addScaledVector(dir, -0.2).setY(0.1);
      await Promise.all([moveTo(o, back, 0.3, E.outQ), tween(0.3, (k) => spear.scale.setScalar(Math.max(0.01, k)), E.outBack)]);
      await wait(0.08);
      Sfx.play('whoosh', 0.8);
      const strike = D.clone().addScaledVector(dir, -0.98).setY(0.06);
      const off = (k) => spear.position.set(dir.x * 0.55 * k, 0.38, dir.z * 0.55 * k);
      await Promise.all([moveTo(o, strike, 0.13, E.inQ), tween(0.13, off, E.inQ)]);
      const hitP = D.clone().addScaledVector(dir, -0.3).setY(0.22);
      impact(hitP, { power: 0.9, stop: 0.08, shake: 0.18, sound: 'clash', ringColor: SIDE_GLOW[o.side] });
      Sfx.play('hit', 0.6);
      shatter(v, 'burst', { dir });
      await wait(0.16);
      const shrink = tween(0.25, (k) => { spear.scale.setScalar(Math.max(0.01, 1 - k)); off(1 - k); }, E.inQ);
      await moveTo(o, D, 0.32, E.io, 0.28);
      await shrink;
      o.root.remove(spear);
      landDust(D, 0.7); Sfx.play('place');
    },

    [R]: async ({ o, v, A, D, dir, len }) => {
      const axis = tiltAxis(dir);
      Sfx.play('rumble');
      const back = A.clone().addScaledVector(dir, -0.32).setY(0.1);
      await Promise.all([moveTo(o, back, 0.32, E.outQ), tween(0.32, (k) => setTilt(o, axis, -0.38 * k), E.outQ)]);
      const stop = trailOn(o, true);
      Sfx.play('whoosh', 1.1);
      const hit = D.clone().addScaledVector(dir, -0.86).setY(0.06);
      const dash = 0.1 + len * 0.032;
      await Promise.all([moveTo(o, hit, dash, E.inQ), tween(dash, (k) => setTilt(o, axis, lerp(-0.38, 0.18, k)), E.lin)]);
      const contact = D.clone().addScaledVector(dir, -0.43).setY(0.18);
      impact(contact, { power: 1.15, stop: 0.1, shake: 0.32, ringColor: SIDE_GLOW[o.side] });
      shockRing(contact, SIDE_GLOW[o.side], 1.8, 0.35, 0, dir);
      Sfx.play('clash', 0.6);
      const flight = new Promise((res) => {
        const vel = dir.clone().multiplyScalar(2.3).setY(6.2);
        const spinAxis = tiltAxis(dir);
        let spin = 0;
        addFx((dt) => {
          vel.y -= 16 * dt;
          v.root.position.addScaledVector(vel, dt);
          spin += dt * 11;
          v.root.quaternion.setFromAxisAngle(spinAxis, spin);
          if (vel.y < 0 && v.root.position.y < floorAt(v.root.position.x, v.root.position.z) + 0.05) {
            const p = v.root.position.clone();
            shatter(v, 'burst', { dir, motion: vel, power: 0.8 });
            flash(p.clone().setY(0.2), 0xffb070, 1.2, 0.25);
            shockRing(p, 0xffb070, 1.6, 0.4);
            landDust(p, 0.8);
            addShake(0.12);
            res();
            return false;
          }
          return true;
        });
      });
      await Promise.all([moveTo(o, D, 0.34, E.outQ), tween(0.34, (k) => setTilt(o, axis, 0.18 * (1 - k)), E.outQ)]);
      stop();
      landDust(D, 0.8); Sfx.play('place');
      await flight;
    },

    [N]: async ({ o, v, A, D, dir }) => {
      const axis = tiltAxis(dir);
      Sfx.play('whoosh', 0.5);
      await Promise.all([moveTo(o, A.clone().setY(0.18), 0.32, E.outQ), tween(0.32, (k) => setTilt(o, axis, -0.8 * k), E.outQ)]);
      landDust(A, 0.5);
      await wait(0.06);
      Sfx.play('whoosh', 1);
      const top = D.clone().setY(PIECE.H * 0.85);
      await Promise.all([moveTo(o, top, 0.5, E.io, 1.6), tween(0.5, (k) => setTilt(o, axis, lerp(-0.8, 0.32, k)), E.io)]);
      const hitP = D.clone().setY(0.18);
      impact(hitP, { power: 1.3, stop: 0.11, shake: 0.42, ringColor: 0xffb070 });
      crack(D, 1.7); dustRing(D, 1.1);
      jolt(D, 1.6, [o, v]);
      await squash(v, 0.07);
      shatter(v, 'crush');
      await Promise.all([moveTo(o, D, 0.14, E.inQ), tween(0.32, (k) => setTilt(o, axis, 0.32 * (1 - k)), E.outBack)]);
      landDust(D, 1);
    },

    [C]: async ({ o, v, A, D, dir, len }) => {
      const cannon = makeCannon();
      cannon.position.y = PIECE.H; cannon.rotation.y = Math.atan2(dir.x, dir.z); cannon.scale.setScalar(0.01);
      o.root.add(cannon);
      const { pivot, muzzle } = cannon.userData;
      const pitch = -clamp(0.35 + len * 0.05, 0.4, 0.8);
      Sfx.play('draw');
      await tween(0.32, (k) => { cannon.scale.setScalar(Math.max(0.01, k)); pivot.rotation.x = pitch * k; }, E.outBack);
      const charge = glowSprite(0xffa040, 0.1);
      muzzle.add(charge);
      Sfx.play('charge');
      await tween(0.3, (k) => {
        charge.scale.setScalar(0.1 + 0.6 * k);
        if (Math.random() < 0.6) glowP.spawn(muzzle.getWorldPosition(V3()).add(randDir().multiplyScalar(0.45)), randDir().multiplyScalar(0.2), 0.25, 0.08, 0.02, C3(0xffe0a0), C3(0xff6a20), 1, 0, 0);
      }, E.inQ);
      muzzle.remove(charge); charge.material.dispose();
      const M0 = muzzle.getWorldPosition(V3());
      flash(M0, 0xffc070, 1.3, 0.22);
      smoke(M0, 10, 0.6, 0x5a4a3a, 1.4);
      fireBurst(M0, 12, 0.5);
      Sfx.play('shot'); addShake(0.16); screenFlash(0.12);
      tween(0.16, (k) => { o.root.position.copy(A).addScaledVector(dir, -0.14 * Math.sin(Math.PI * k)); pivot.rotation.x = pitch - 0.25 * Math.sin(Math.PI * k); }, E.lin);
      // 砲彈越過砲架
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 10), new THREE.MeshBasicMaterial({ color: 0xfff2c8, toneMapped: false }));
      const halo = glowSprite(0xff8a30, 0.9); ball.add(halo);
      scene.add(ball);
      const T = D.clone().setY(0.2);
      const peak = 1.4 + len * 0.22, fd = 0.34 + len * 0.045;
      await tween(fd, (k) => {
        ball.position.lerpVectors(M0, T, k);
        ball.position.y = lerp(M0.y, T.y, k) + peak * 4 * k * (1 - k);
        for (let i = 0; i < 3; i++) glowP.spawn(ball.position, randDir().multiplyScalar(0.3), rand(0.25, 0.45), rand(0.18, 0.3), 0.04, C3(0xffe6a0), C3(0xd2400c), 0.9, -0.5, 0.5);
        if (Math.random() < 0.5) smokeP.spawn(ball.position, V3(0, 0.3, 0), 0.9, 0.18, 0.5, C3(0x4a3e34), C3(0x1a1612), 0.35, 0, 0);
      }, E.lin);
      scene.remove(ball); ball.geometry.dispose(); ball.material.dispose(); halo.material.dispose();
      impact(T, { power: 1.55, stop: 0.12, shake: 0.55, sound: 'boom', flash: 0xffb060, ringColor: 0xff9040, screen: 0.4 });
      fireBurst(T, 70, 1.1);
      smoke(T, 26, 1.2);
      crack(D, 2.1); dustRing(D, 1.2);
      jolt(D, 1.8, [o, v]);
      shatter(v, 'explode', { dir });
      await wait(0.18);
      await tween(0.22, (k) => cannon.scale.setScalar(Math.max(0.01, 1 - k)), E.inQ);
      o.root.remove(cannon);
      cannon.traverse((n) => { if (n.geometry) n.geometry.dispose(); });
      Sfx.play('whoosh', 0.6);
      await moveTo(o, D, 0.5, E.io, 1.15);
      landDust(D, 0.9); Sfx.play('place');
    },

    [B]: async ({ o, v, A, D, dir }) => {
      const axis = tiltAxis(dir);
      Sfx.play('rumble', 1.2);
      const high = A.clone().lerp(D, 0.55).setY(2.0);
      await Promise.all([moveTo(o, high, 0.52, E.outC), tween(0.52, (k) => setTilt(o, axis, -0.32 * k), E.outQ)]);
      await wait(0.08);
      Sfx.play('whoosh', 1.2);
      await Promise.all([moveTo(o, D.clone().setY(PIECE.H * 0.8), 0.14, E.inC), tween(0.14, (k) => setTilt(o, axis, lerp(-0.32, 0, k)), E.lin)]);
      impact(D.clone().setY(0.12), { power: 1.75, stop: 0.13, shake: 0.65, sound: 'boom', ringColor: 0xffc080, screen: 0.3 });
      wait(0.12).then(() => shockRing(D, 0xffa060, 4.2, 0.7));
      crack(D, 2.6); dustRing(D, 1.8);
      jolt(D, 2.4, [o, v]);
      await squash(v, 0.06);
      shatter(v, 'crush', { power: 1.3 });
      await moveTo(o, D, 0.12, E.inQ);
      landDust(D, 1.2);
      await tween(0.26, (k) => { o.root.position.y = Math.sin(Math.PI * k) * 0.09; }, E.lin);
    },

    [A]: async ({ o, v, D, dir }) => {
      const near = D.clone().addScaledVector(dir, -0.92).setY(0.14);
      Sfx.play('whoosh', 0.6);
      await moveTo(o, near, 0.24, E.outQ);
      const hitP = D.clone().setY(0.32);
      const col = SIDE_GLOW[o.side];
      slashFx(hitP, 0.8, 0xfff0d0); Sfx.play('slash');
      sparks(hitP, 18, 0xffffff, col); hitstop = Math.max(hitstop, 0.05); addShake(0.12);
      await wait(0.17);
      slashFx(hitP, -0.8 + Math.PI, col); Sfx.play('slash', 1.2);
      impact(hitP, { power: 0.85, ring: false, stop: 0.09, sound: 'clash', screen: 0.15 });
      shatter(v, 'split', { angle: rand(0, Math.PI) });
      await wait(0.14);
      await moveTo(o, D, 0.32, E.io, 0.22);
      landDust(D, 0.6); Sfx.play('place');
    },

    [K]: async ({ o, v, A, D }) => {
      Sfx.play('magic');
      shockRing(A, 0xffd27a, 2.4, 0.6);
      motes(A.clone().setY(0.2), 24, 0xffd27a);
      await moveTo(o, A.clone().setY(0.5), 0.38, E.outQ);
      const beam = makeBeam();
      beam.position.copy(D).setY(10); beam.scale.set(1, 0.01, 1);
      scene.add(beam);
      Sfx.play('beam');
      await tween(0.26, (k) => beam.scale.set(1, Math.max(0.01, k), 1), E.inQ);
      impact(D.clone().setY(0.2), { power: 1.1, flash: 0xfff0b0, ringColor: 0xffd27a, stop: 0.1, sparkA: 0xffffff, sparkB: 0xffc040 });
      const glow = new THREE.Mesh(GEO.body, new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      glow.scale.setScalar(1.05); v.face.add(glow);
      await tween(0.55, (k) => {
        glow.material.opacity = Math.min(1, k * 2.5);
        v.root.scale.set(1 - 0.9 * k, 1 + 0.8 * k, 1 - 0.9 * k);
        v.root.position.y = k * 0.8;
        v.root.rotation.y += 0.3;
        if (Math.random() < 0.8) motes(v.root.position.clone().add(V3(0, 0.15, 0)), 2, 0xffd27a, 1.5);
        beam.scale.x = beam.scale.z = 1 + Math.sin(k * 40) * 0.08;
      }, E.inQ);
      motes(v.root.position.clone(), 40, 0xffd27a, 1.6);
      pieceGroup.remove(v.root); v.dead = true; glow.material.dispose();
      Sfx.play('shatter', 0.5);
      const fade = tween(0.4, (k) => { beam.userData.mats[0].opacity = 0.38 * (1 - k); beam.userData.mats[1].opacity = 0.75 * (1 - k); }, E.lin)
        .then(() => { scene.remove(beam); beam.userData.mats.forEach((m) => m.dispose()); beam.userData.geos.forEach((g) => g.dispose()); });
      await moveTo(o, D, 0.4, E.io, 0.1);
      landDust(D, 0.6); Sfx.play('place');
      await fade;
    }
  };

  async function animateMove(o, from, to) {
    const A = sqPos(from), D = sqPos(to), dir = D.clone().sub(A), len = dir.length();
    dir.normalize();
    switch (o.type) {
      case N: Sfx.play('whoosh', 0.45); await moveTo(o, D, 0.46, E.io, 0.85); break;
      case R: {
        Sfx.play('whoosh', 0.8);
        const stop = trailOn(o, false);
        await moveTo(o, D, 0.2 + len * 0.035, E.io, 0.12);
        stop(); break;
      }
      case C: await moveTo(o, D, 0.28 + len * 0.03, E.io, 0.16); break;
      case B: await moveTo(o, D, 0.5, E.io, 0.75); addShake(0.07); break;
      case P: await moveTo(o, D, 0.32, E.io, 0.32); break;
      default: await moveTo(o, D, 0.34, E.io, 0.28);
    }
    landDust(D, o.type === B ? 1 : 0.6);
    Sfx.play('place', o.type === B ? 1.3 : 1);
  }

  async function animateCapture(o, v, from, to) {
    const A = sqPos(from), D = sqPos(to), dir = D.clone().sub(A), len = dir.length();
    dir.normalize();
    showCaption(o, v);
    const RISE = { [B]: 1.6, [N]: 1.2, [C]: 1.2 + len * 0.18, [K]: 0.8 };
    if (settings.cine) await cineIn(A, D, 0.42, RISE[o.type] || 0.2);
    await ATTACKS[o.type]({ o, v, A, D, dir, len, from, to });
    if (settings.cine) await cineOut(0.5);
  }

  async function finale(winner) {
    const loser = -winner, ksq = pos.kpos[loser > 0 ? 0 : 1], k = objs[ksq];
    if (!k) return;
    const D = sqPos(ksq);
    if (settings.cine) await cineIn(D.clone().add(V3(0, 0, loser > 0 ? -1.2 : 1.2)), D, 0.5);
    Sfx.play('drum');
    await tween(0.7, (t) => {
      k.root.position.x = D.x + Math.sin(t * 70) * 0.03 * t;
      k.root.position.y = t * 0.25;
      if (Math.random() < 0.5) sparks(D.clone().setY(0.25), 1, 0xffffff, 0xff3010, 0.4);
    }, E.inQ);
    slowmo = 0.35;
    impact(D.clone().setY(0.3), { power: 1.4, stop: 0.16, shake: 0.7, sound: 'boom', flash: 0xffc070, ringColor: SIDE_GLOW[loser], screen: 0.35 });
    fireBurst(D.clone().setY(0.2), 60, 1.1);
    shockRing(D, 0xffe0a0, 5, 0.9);
    crack(D, 2.6);
    shatter(k, 'explode', { n: 10, power: 1.1 });
    objs[ksq] = null;
    await wait(0.45);
    slowmo = 1;
    Sfx.play('gong');
    if (settings.cine) await cineOut(0.8);
  }

  // ---------- 走棋流程 ----------
  async function playMove(m) {
    const from = m & 127, to = m >> 7;
    const mover = objs[from], victim = objs[to];
    if (!mover) return;
    busy = true; animating = true;
    clearHint();
    if (mover.lift) { mover.lift.cancel(); mover.lift = null; }
    mover.face.position.y = 0;
    selected = -1; targets = []; clearMarkers();
    const text = XQ.notate(pos, m), side = pos.side, cap = pos.b[to];
    pos.make(m);
    history.push({ m, text, side, cap });
    objs[to] = mover; objs[from] = null; mover.sq = to;
    const myToken = token;
    if (aiTurn() && pos.legal().length) aiJob = { token, t0: performance.now(), promise: askEngine(moveList(), settings.level) };
    removeDecal(checkRing); checkRing = null; $('#checkglow').classList.remove('on');
    updateStatus();
    if (victim) {
      $('#skip').classList.add('on'); document.body.classList.add('battle');
      await animateCapture(mover, victim, from, to);
      document.body.classList.remove('battle');
    }
    else await animateMove(mover, from, to);
    $('#skip').classList.remove('on');
    speed = 1;
    if (myToken !== token) return;
    mover.root.quaternion.identity();
    mover.root.scale.setScalar(1);
    sqPos(to, mover.root.position);
    showLast();
    renderLog();
    over = judge();
    if (over) {
      save();
      updateStatus();
      if (over.reason === '絕殺' || over.reason === '困斃') {
        showBanner(over.reason === '絕殺' ? '絕 殺' : '困 斃', `${SIDE_NAME[over.winner]}得勝`, over.winner, over.winner > 0 ? '漢' : '楚');
        await finale(over.winner);
      } else {
        showBanner('和 棋', over.reason, 1, '和');
        Sfx.play('gong');
      }
      animating = false; busy = false;
      updateStatus();
      await sleep(900);
      if (myToken === token && over) showResult();
      return;
    }
    if (pos.inCheck(pos.side)) {
      showBanner('將 軍', `${SIDE_NAME[side]}叫將，${SIDE_NAME[pos.side]}速應`, side, side > 0 ? '漢' : '楚');
      Sfx.play('drum');
      addShake(0.15);
    }
    showCheck();
    animating = false; busy = false;
    save();
    setTimeout(nextTurn, 0);
  }

  function judge() {
    const side = pos.side;
    if (!pos.legal().length) return { winner: -side, reason: pos.inCheck(side) ? '絕殺' : '困斃' };
    if (pos.repetitions() >= 2) return { winner: 0, reason: '同一局面重複三次' };
    if (pos.clock >= 120) return { winner: 0, reason: '六十回合未吃子' };
    let attackers = 0;
    for (let s = 0; s < 90; s++) { const t = Math.abs(pos.b[s]); if (t === R || t === N || t === C || t === P) attackers++; }
    if (!attackers) return { winner: 0, reason: '雙方都沒有可進攻的棋子' };
    return null;
  }

  async function nextTurn() {
    updateStatus();
    if (over || busy || !aiTurn()) return;
    const myToken = token;
    thinking = true; updateStatus();
    let job = aiJob;
    aiJob = null;
    if (!job || job.token !== myToken) job = { token: myToken, t0: performance.now(), promise: askEngine(moveList(), settings.level) };
    const res = await job.promise;
    const left = 700 - (performance.now() - job.t0);
    if (left > 0) await sleep(left);
    if (myToken !== token) return;
    thinking = false;
    if (!res || res.move == null || !pos.legal().includes(res.move)) { updateStatus(); return; }
    await playMove(res.move);
  }

  async function undo() {
    if (busy || !history.length) return;
    token++; aiJob = null; thinking = false;
    busy = true;
    deselect(true); clearHint();
    hideSheet('#sheet-result');
    let count = 1;
    if (settings.mode === 'ai') count = pos.side === settings.human ? 2 : 1;
    if (settings.mode === 'ai' && over && pos.side !== settings.human) count = 1;
    count = Math.min(count, history.length);
    Sfx.play('rewind');
    for (let i = 0; i < count; i++) {
      const h = history.pop();
      const from = h.m & 127, to = h.m >> 7;
      pos.unmake();
      const mover = objs[to];
      shockRing(sqPos(to), 0x7fd8ff, 1.6, 0.4);
      if (mover) {
        objs[from] = mover; objs[to] = null; mover.sq = from;
        mover.root.quaternion.identity(); mover.root.scale.setScalar(1);
        await moveTo(mover, sqPos(from), 0.32, E.io, 0.3);
      }
      if (h.cap) await materialize(to, h.cap);
    }
    over = null;
    await resync();
    showLast(); showCheck(); renderLog();
    busy = false;
    save();
    setTimeout(nextTurn, 0);
  }
  async function materialize(sq, code) {
    if (objs[sq]) pieceGroup.remove(objs[sq].root);
    const o = makePiece(code, sq);
    objs[sq] = o;
    o.root.scale.setScalar(0.01);
    motes(sqPos(sq).setY(0.1), 16, 0x7fd8ff, 0.8);
    await tween(0.3, (k) => o.root.scale.setScalar(Math.max(0.01, k)), E.outBack);
  }
  async function resync() {
    const jobs = [];
    for (let s = 0; s < 90; s++) {
      const code = pos.b[s], o = objs[s];
      if (o && (o.dead || o.code !== code)) { pieceGroup.remove(o.root); objs[s] = null; }
      if (code && !objs[s]) jobs.push(materialize(s, code));
    }
    await Promise.all(jobs);
  }

  async function newGame(cfg) {
    token++; aiJob = null; thinking = false;
    busy = true; animating = false;
    deselect(true); clearHint();
    hideSheet('#sheet-result');
    Object.assign(settings, cfg);
    saveSettings();
    const old = objs.filter(Boolean);
    await tween(0.35, (k) => old.forEach((o) => { o.root.position.y = -0.4 * k; o.root.scale.setScalar(Math.max(0.01, 1 - k)); }), E.inQ);
    clearPieces();
    pos = new XQ.Position(); history = []; over = null;
    lastMarks.forEach(removeDecal); lastMarks = [];
    showCheck(); renderLog();
    const targetAz = settings.human > 0 || settings.mode === 'pvp' ? 0 : Math.PI;
    turnCamera(targetAz);
    save();
    await dropIn();
    busy = false;
    updateStatus();
    setTimeout(nextTurn, 0);
  }

  async function dropIn() {
    const list = [];
    for (let s = 0; s < 90; s++) if (pos.b[s] && !objs[s]) { objs[s] = makePiece(pos.b[s], s); list.push(objs[s]); }
    let n = 0;
    await Promise.all(list.map((o) => {
      const r = XQ.rowOf(o.sq), c = XQ.colOf(o.sq);
      const depth = o.side > 0 ? 9 - r : r;
      const delay = depth * 0.1 + Math.abs(c - 4) * 0.045 + rand(0, 0.05);
      const h = 5.5 + rand(0, 1.5);
      o.root.position.y = h; o.root.visible = false;
      return wait(delay).then(() => {
        o.root.visible = true;
        return tween(0.4, (k) => { o.root.position.y = lerp(h, 0, k); }, E.inQ);
      }).then(() => {
        landDust(o.root.position, 0.55);
        if (n++ % 3 === 0) Sfx.play('place', 0.6);
      });
    }));
  }

  function turnCamera(az) {
    let a0 = orbit.az, d = az - a0;
    d = ((d + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    return tween(0.9, (k) => { orbit.az = a0 + d * k; }, E.io);
  }

  async function hint() {
    if (busy || thinking || !humanTurn()) return;
    deselect(true); clearHint();
    const myToken = token;
    setStatus('軍師推演中…', pos.side, true);
    const res = await askEngine(moveList(), 1);
    if (myToken !== token || !res || res.move == null) { updateStatus(); return; }
    const from = res.move & 127, to = res.move >> 7;
    const A = sqPos(from).setY(0.36), D = sqPos(to).setY(0.36);
    const mid = A.clone().add(D).multiplyScalar(0.5).setY(1.1 + A.distanceTo(D) * 0.08);
    const curve = new THREE.QuadraticBezierCurve3(A, mid, D);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.045, 8, false), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    scene.add(tube);
    hintObjs.push(tube, decal(TEX.ring, 0xffd27a, 1.3, from, 1), decal(TEX.ring, 0xffd27a, 1.5, to, 1));
    Sfx.play('hint');
    setStatus(`軍師建議：${XQ.notate(pos, res.move)}`, pos.side);
  }

  // ---------- 介面 ----------
  function setStatus(text, side, isThinking) {
    const el = $('#status');
    el.classList.toggle('black', side < 0);
    el.classList.toggle('thinking', !!isThinking);
    el.classList.toggle('over', !!over);
    $('#status-text').textContent = text;
  }
  function updateStatus() {
    const round = Math.floor(history.length / 2) + 1;
    $('#round').textContent = `第 ${round} 回合`;
    if (over) {
      setStatus(over.winner ? `對局結束：${SIDE_NAME[over.winner]}勝（${over.reason}）` : `對局結束：和棋（${over.reason}）`, over.winner || 1);
    } else if (thinking || (animating && settings.mode === 'ai' && pos.side !== settings.human)) {
      setStatus(`${SIDE_NAME[pos.side]}運籌中…`, pos.side, true);
    } else if (settings.mode === 'ai') {
      setStatus(pos.side === settings.human ? `輪到你走棋（${SIDE_NAME[pos.side]}）` : `${SIDE_NAME[pos.side]}運籌中…`, pos.side, pos.side !== settings.human);
    } else {
      setStatus(`${SIDE_NAME[pos.side]}走棋`, pos.side);
    }
    $('#btn-undo').disabled = !history.length;
    $('#btn-hint').disabled = !!over;
  }
  function renderLog() {
    const ol = $('#log');
    ol.textContent = '';
    if (!history.length) {
      const li = document.createElement('li'); li.className = 'empty';
      li.textContent = '尚未交鋒。紅方先行。';
      ol.appendChild(li);
    }
    for (let i = 0; i < history.length; i += 2) {
      const li = document.createElement('li');
      const n = document.createElement('span'); n.className = 'n'; n.textContent = String(i / 2 + 1);
      const r = document.createElement('span'); r.className = 'r'; r.textContent = history[i].text;
      const b = document.createElement('span'); b.className = 'b'; b.textContent = history[i + 1] ? history[i + 1].text : '';
      if (i === history.length - 1) r.classList.add('last');
      if (i + 1 === history.length - 1) b.classList.add('last');
      li.append(n, r, b);
      ol.appendChild(li);
    }
    ol.scrollTop = ol.scrollHeight;
    for (const [id, side] of [['#lost-r', 1], ['#lost-b', -1]]) {
      const box = $(id); box.textContent = '';
      for (const h of history) if (h.cap && Math.sign(h.cap) === side) {
        const t = document.createElement('span');
        t.className = 'token ' + (side > 0 ? 'r' : 'b');
        t.textContent = pname(h.cap);
        box.appendChild(t);
      }
      if (!box.childNodes.length) { const s = document.createElement('span'); s.className = 'label'; s.textContent = '無'; box.appendChild(s); }
    }
    updateStatus();
  }
  function showResult() {
    const t = $('#result-title');
    t.className = over.winner > 0 ? 'r' : over.winner < 0 ? 'b' : 'd';
    let title = over.winner ? `${SIDE_NAME[over.winner]}勝` : '和棋';
    if (settings.mode === 'ai' && over.winner) title = over.winner === settings.human ? `你贏了．${title}` : `你輸了．${title}`;
    t.textContent = title;
    $('#result-why').textContent = over.reason;
    $('#result-meta').textContent = `共 ${history.length} 手．${settings.mode === 'ai' ? '電腦棋力：' + XQ.LEVELS[settings.level].name : '雙人同機'}`;
    showSheet('#sheet-result');
    $('#btn-again').focus();
  }
  function showSheet(id) { $(id).hidden = false; }
  function hideSheet(id) { $(id).hidden = true; }
  function save() { store.set('chuhan:game', { moves: moveList() }); }
  function saveSettings() { store.set('chuhan:settings', settings); }
  function syncToggles() {
    for (const [id, on] of [['#btn-cine', settings.cine], ['#btn-sound', settings.sound]]) {
      const b = $(id); b.setAttribute('aria-pressed', String(on)); b.querySelector('b').textContent = on ? '開' : '關';
    }
    Sfx.on = settings.sound;
  }

  function openNewGame() {
    const f = $('#form-new');
    f.querySelector(`#mode-${settings.mode}`).checked = true;
    f.querySelector(settings.human > 0 ? '#side-red' : '#side-black').checked = true;
    f.querySelector(`#level-${settings.level}`).checked = true;
    syncFormState();
    showSheet('#sheet-new');
    f.querySelector('#btn-start').focus();
  }
  function syncFormState() {
    const pvp = $('#mode-pvp').checked;
    for (const el of document.querySelectorAll('#field-side input, #field-level input')) el.disabled = pvp;
  }

  // ---------- 點選 ----------
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const boardPlane = new THREE.Plane(UP, 0);
  function pickSquare(x, y) {
    const rect = canvas.getBoundingClientRect();
    ndc.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const meshes = [];
    for (const o of objs) if (o) meshes.push(o.body, o.cap);
    const hit = raycaster.intersectObjects(meshes, false)[0];
    if (hit) return hit.object.userData.obj.sq;
    const p = raycaster.ray.intersectPlane(boardPlane, V3());
    if (!p) return -1;
    const c = Math.round(p.x + 4), r = Math.round(p.z + 4.5);
    if (c < 0 || c > 8 || r < 0 || r > 9) return -1;
    if (Math.hypot(p.x - (c - 4), p.z - (r - 4.5)) > 0.5) return -1;
    return XQ.sqOf(r, c);
  }
  function onTap(x, y) {
    if (animating) { speed = 3; return; }
    if (busy || !humanTurn()) return;
    const sq = pickSquare(x, y);
    if (sq < 0) { deselect(); return; }
    if (selected >= 0) {
      const m = targets.find((t) => t >> 7 === sq);
      if (m !== undefined) { playMove(m); return; }
    }
    const code = pos.b[sq];
    if (code && Math.sign(code) === pos.side) { if (sq === selected) deselect(); else select(sq); return; }
    deselect();
  }
  let hoverSq = -1;
  function onHover(x, y) {
    if (busy || !humanTurn()) { canvas.style.cursor = animating ? 'pointer' : 'default'; return; }
    const sq = pickSquare(x, y);
    hoverSq = sq;
    const own = sq >= 0 && pos.b[sq] && Math.sign(pos.b[sq]) === pos.side;
    const tgt = sq >= 0 && targets.some((t) => t >> 7 === sq);
    canvas.style.cursor = own || tgt ? 'pointer' : 'grab';
  }

  const pointers = new Map();
  let dragMoved = false, pinch0 = 0, zoom0 = 1;
  canvas.addEventListener('pointerdown', (e) => {
    Sfx.init();
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 部分瀏覽器不支援 */ }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY });
    if (pointers.size === 1) dragMoved = false;
    if (pointers.size === 2) {
      const [a, b] = Array.from(pointers.values());
      pinch0 = Math.hypot(a.x - b.x, a.y - b.y); zoom0 = orbit.zoom; dragMoved = true;
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) { onHover(e.clientX, e.clientY); return; }
    if (pointers.size === 2) {
      p.x = e.clientX; p.y = e.clientY;
      const [a, b] = Array.from(pointers.values());
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch0 > 0) orbit.zoom = clamp((zoom0 * pinch0) / Math.max(d, 1), 0.55, 1.6);
      return;
    }
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (!dragMoved && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) > 8) dragMoved = true;
    if (dragMoved) {
      orbit.az -= dx * 0.0065;
      orbit.el = clamp(orbit.el + dy * 0.005, 0.3, 1.45);
      canvas.style.cursor = 'grabbing';
    }
  });
  const endPointer = (e, tap) => {
    const p = pointers.get(e.pointerId);
    pointers.delete(e.pointerId);
    if (tap && p && !dragMoved && pointers.size === 0) onTap(e.clientX, e.clientY);
    if (!pointers.size) canvas.style.cursor = '';
  };
  canvas.addEventListener('pointerup', (e) => endPointer(e, true));
  canvas.addEventListener('pointercancel', (e) => endPointer(e, false));
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    orbit.zoom = clamp(orbit.zoom * Math.exp(e.deltaY * 0.0012), 0.55, 1.6);
  }, { passive: false });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!$('#sheet-new').hidden) hideSheet('#sheet-new');
      else if (!$('#sheet-result').hidden) hideSheet('#sheet-result');
      else deselect();
    }
  });
  window.addEventListener('resize', resize);

  $('#btn-new').addEventListener('click', () => { Sfx.init(); openNewGame(); });
  $('#btn-undo').addEventListener('click', () => { Sfx.init(); undo(); });
  $('#btn-hint').addEventListener('click', () => { Sfx.init(); hint(); });
  $('#btn-view').addEventListener('click', () => { orbit.el = defaultEl(); orbit.zoom = 1; turnCamera(orbit.az + Math.PI); });
  $('#btn-cine').addEventListener('click', () => { settings.cine = !settings.cine; syncToggles(); saveSettings(); });
  $('#btn-sound').addEventListener('click', () => { settings.sound = !settings.sound; Sfx.init(); syncToggles(); saveSettings(); });
  $('#btn-cancel').addEventListener('click', () => hideSheet('#sheet-new'));
  $('#form-new').addEventListener('change', syncFormState);
  $('#form-new').addEventListener('submit', (e) => {
    e.preventDefault();
    Sfx.init();
    const f = new FormData(e.target);
    hideSheet('#sheet-new');
    const mode = f.get('mode') || 'ai';
    newGame({ mode, human: mode === 'pvp' ? 1 : Number(f.get('side') || settings.human), level: Number(f.get('level') == null ? settings.level : f.get('level')) });
  });
  $('#btn-again').addEventListener('click', () => { hideSheet('#sheet-result'); newGame({}); });
  $('#btn-review').addEventListener('click', () => hideSheet('#sheet-result'));
  for (const id of ['#sheet-new', '#sheet-result']) $(id).addEventListener('click', (e) => { if (e.target === e.currentTarget) hideSheet(id); });

  // ---------- 主迴圈 ----------
  let last = performance.now(), clock = 0;
  function frame(now) {
    const realDt = Math.min(0.05, (now - last) / 1000);
    last = now; clock += realDt;
    let dt = realDt * speed * slowmo;
    if (hitstop > 0) { hitstop -= realDt; dt *= 0.04; }
    updateTweens(dt);
    for (let i = fx.length - 1; i >= 0; i--) if (!fx[i].update(dt)) fx.splice(i, 1);
    ambient(dt, realDt);
    glowP.update(dt); smokeP.update(dt);
    const L = world.flashLight; if (L.intensity > 0) L.intensity = Math.max(0, L.intensity - realDt * 40);
    updateCamera(realDt);
    const faceRot = Math.atan2(camera.position.x - camLook.x, camera.position.z - camLook.z) + Math.PI / 2;
    for (const o of objs) if (o) {
      o.face.rotation.y = faceRot;
      if (o.sq === selected) o.face.position.y = Math.sin(clock * 4) * 0.03;
    }
    const pulse = 0.5 + 0.5 * Math.sin(clock * 5);
    for (const m of markers) { const s = m.userData.base * (m.userData.sq === hoverSq ? 1.25 : 1) * (0.92 + 0.1 * pulse); m.scale.setScalar(s); }
    if (selRing) { selRing.material.opacity = 0.6 + 0.4 * pulse; selRing.rotation.y += realDt; }
    if (checkRing) { checkRing.material.opacity = 0.5 + 0.5 * pulse; checkRing.scale.setScalar(1.4 + 0.15 * pulse); }
    for (const h of hintObjs) if (h.material) h.material.opacity = 0.55 + 0.45 * pulse;
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  let emberAcc = 0;
  function ambient(dt, realDt) {
    // 火盆
    for (const b of world.braziers) {
      b.acc += dt * 38;
      while (b.acc > 1) {
        b.acc -= 1;
        const a = rand(0, Math.PI * 2), r = rand(0, 0.26);
        glowP.spawn(V3(b.top.x + Math.cos(a) * r, b.top.y, b.top.z + Math.sin(a) * r), V3(rand(-0.12, 0.12), rand(0.6, 1.3), rand(-0.12, 0.12)), rand(0.45, 0.85), rand(0.32, 0.5), 0.06, C3(0xffe3a0), C3(0xb8300c), 0.85, -0.6, 0.4);
        if (Math.random() < 0.08) glowP.spawn(b.top, V3(rand(-0.4, 0.4), rand(1.2, 2.2), rand(-0.4, 0.4)), rand(1.6, 3), 0.06, 0.02, C3(0xffd080), C3(0xff5010), 1, -0.1, 0.3);
      }
      b.light.intensity = 1.5 + Math.sin(clock * 13 + b.seed) * 0.18 + Math.sin(clock * 7.3 + b.seed * 2) * 0.22 + rand(-0.1, 0.1);
    }
    // 戰場餘燼
    emberAcc += dt * 9;
    while (emberAcc > 1) {
      emberAcc -= 1;
      const x = rand(-8, 8), z = rand(-8, 8);
      if (Math.abs(x) < 5 && Math.abs(z) < 5.5) continue;
      glowP.spawn(V3(x, rand(-1, 0), z), V3(rand(-0.15, 0.15), rand(0.25, 0.6), rand(-0.15, 0.15)), rand(4, 7), rand(0.04, 0.08), 0.02, C3(0xffb060), C3(0xff4a10), 0.9, -0.02, 0);
    }
    // 軍旗飄動；站在鏡頭這一側的旗子會擋住棋盤，先收起來
    for (const f of world.banners) {
      const gp = f.group.position;
      f.group.visible = (gp.x - camLook.x) * (camPos.x - camLook.x) + (gp.z - camLook.z) * (camPos.z - camLook.z) < 0;
      if (!f.group.visible) continue;
      const p = f.geo.attributes.position, base = f.base;
      for (let i = 0; i < p.count; i++) {
        const x = base[i * 3], y = base[i * 3 + 1];
        const depth = -y / 3.0;
        const w = Math.sin(x * 2.1 + clock * 2.4 + f.phase + depth * 2.2) * 0.16 * (0.15 + depth) + Math.sin(clock * 1.3 + depth * 3 + f.phase) * 0.08 * depth;
        p.setZ(i, w);
        p.setX(i, x + Math.sin(clock * 1.7 + depth * 2) * 0.04 * depth);
      }
      p.needsUpdate = true;
      f.geo.computeVertexNormals();
    }
  }

  // ---------- 開場 ----------
  async function loadFonts() {
    if (!document.fonts || !document.fonts.load) return;
    const chars = '帥仕相傌俥炮兵將士象馬車包卒楚河漢界一二三四五六七八九紅黑軍123456789';
    await Promise.race([
      Promise.all([
        document.fonts.load(`900 64px "Noto Serif TC"`, chars),
        document.fonts.load(`700 64px "Noto Serif TC"`, chars),
        document.fonts.load(`400 16px "LXGW WenKai TC"`, '楚漢戰棋'),
      ]).catch(() => {}),
      sleep(4000)
    ]);
  }

  async function start(data) {
    data = data || {};
    await loadFonts();
    buildFxTextures();
    buildWorld();
    glowP = new Particles(3200, THREE.AdditiveBlending, TEX.soft);
    smokeP = new Particles(1400, THREE.NormalBlending, TEX.soft);
    syncToggles();
    const saved = (data.moves && data) || store.get('chuhan:game');
    if (data.settings) Object.assign(settings, data.settings);
    if (saved && Array.isArray(saved.moves)) {
      for (const m of saved.moves) {
        if (!pos.legal().includes(m)) break;
        const text = XQ.notate(pos, m), side = pos.side, cap = pos.b[m >> 7];
        pos.make(m);
        history.push({ m, text, side, cap });
      }
      over = judge();
    }
    orbit.az = settings.mode === 'ai' && settings.human < 0 ? Math.PI : 0;
    orbit.el = defaultEl();
    resize();
    renderLog();
    showLast();
    requestAnimationFrame((t) => { last = t; frame(t); });
    $('#loading').classList.add('gone');
    // 開場鏡頭由高空俯衝
    const el1 = orbit.el, az1 = orbit.az;
    orbit.el = 1.38; orbit.zoom = 1.45; orbit.az = az1 + 0.7;
    tween(2.1, (k) => { orbit.el = lerp(1.38, el1, k); orbit.zoom = lerp(1.45, 1, k); orbit.az = lerp(az1 + 0.7, az1, k); }, E.io);
    await dropIn();
    showCheck();
    busy = false;
    updateStatus();
    if (over) showResult();
    else setTimeout(nextTurn, 0);
  }

  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => ({ moves: moveList(), settings }));
  if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});

  // 給自動測試用的掛鉤
  function setupPosition(arr, side) {
    token++; clearPieces(); clearMarkers(); clearHint();
    pos = new XQ.Position(); pos.load(arr, side); history = []; over = null;
    for (let s = 0; s < 90; s++) if (pos.b[s]) objs[s] = makePiece(pos.b[s], s);
    showLast(); showCheck(); renderLog(); busy = false;
  }
  window.__chuhan = { setupPosition, scene, renderer, camera, get pos() { return pos; }, get busy() { return busy; }, get animating() { return animating; }, get thinking() { return thinking; }, playMove, objs: () => objs, settings, XQ, newGame };
})();
