/* engine/game.js — 擁有者：engine
 * 遊戲資料模型（Game）、範本、清理匯入資料、關卡格子編碼、方塊網格產生器。SPEC.md §6。
 * 這個檔案不依賴 DOM；buildMesh 需要 THREE。 */
(function () {
  'use strict';
  var Engine = window.Engine = window.Engine || {};

  /* ───────── 方塊與物件 ───────── */
  // id 0 是空氣。順序就是存檔內容，只能往後加。
  var BLOCKS = [
    null,
    { id: 1, key: 'grass', name: '草地', color: '#6cc76a', side: '#8a6a4a', solid: true },
    { id: 2, key: 'dirt', name: '泥土', color: '#a5794f', solid: true },
    { id: 3, key: 'stone', name: '石頭', color: '#9aa0b5', solid: true },
    { id: 4, key: 'sand', name: '沙子', color: '#f0d58c', solid: true },
    { id: 5, key: 'metal', name: '金屬', color: '#c9d2e3', solid: true },
    { id: 6, key: 'wood', name: '木頭', color: '#c98b4f', solid: true },
    { id: 7, key: 'candy', name: '糖果', color: '#ff9cc6', solid: true },
    { id: 8, key: 'crystal', name: '水晶', color: '#9fe3ff', solid: true },
    { id: 9, key: 'cloud', name: '雲朵', color: '#ffffff', solid: true },
    { id: 10, key: 'ice', name: '冰塊', color: '#cdeeff', solid: true, slippery: true },
    { id: 11, key: 'lava', name: '熔岩', color: '#ff6a2b', solid: true, hazard: true, glow: true },
    { id: 12, key: 'moon', name: '月球岩', color: '#7d7a99', solid: true }
  ];
  var THINGS = {
    gem: { name: '寶物', icon: 'gem', color: '#ffc93c' },
    goal: { name: '終點', icon: 'flag', color: '#3ecfa4', max: 1 },
    spring: { name: '彈簧', icon: 'chevron-up', color: '#ff6fa3' },
    checkpoint: { name: '檢查點', icon: 'pin', color: '#4db5ff' },
    creature: { name: '生物', icon: 'alien', color: '#9b7bff' },
    prop: { name: '裝飾', icon: 'cube', color: '#c98b4f' }
  };
  var TEMPLATES = {
    demo: { name: '示範遊戲', icon: 'star', text: '收集星星的小冒險' },
    collect: { name: '收集', icon: 'gem', text: '在島上把寶物都找出來', win: 'gems' },
    platform: { name: '平台跳躍', icon: 'chevron-up', text: '一路跳到最高的終點', win: 'goal' },
    dodge: { name: '躲避', icon: 'shield', text: '閃過危險，安全抵達終點', win: 'goal' },
    maze: { name: '迷宮', icon: 'map', text: '在迷宮裡找到出口', win: 'goal' }
  };
  var SIZE = [20, 10, 20];

  /* ───────── 關卡格子 ───────── */
  function Grid(W, H, D, data) {
    this.W = W; this.H = H; this.D = D;
    this.data = data || new Uint8Array(W * H * D);
  }
  Grid.prototype.inside = function (x, y, z) {
    return x >= 0 && y >= 0 && z >= 0 && x < this.W && y < this.H && z < this.D;
  };
  Grid.prototype.idx = function (x, y, z) { return (y * this.D + z) * this.W + x; };
  Grid.prototype.get = function (x, y, z) {
    return this.inside(x, y, z) ? this.data[this.idx(x, y, z)] : 0;
  };
  Grid.prototype.set = function (x, y, z, id) {
    if (this.inside(x, y, z)) this.data[this.idx(x, y, z)] = id;
  };
  Grid.prototype.box = function (x0, y0, z0, x1, y1, z1, id) {
    for (var y = Math.min(y0, y1); y <= Math.max(y0, y1); y++)
      for (var z = Math.min(z0, z1); z <= Math.max(z0, z1); z++)
        for (var x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) this.set(x, y, z, id);
  };
  Grid.prototype.solid = function (x, y, z) {
    var b = BLOCKS[this.get(x, y, z)];
    return !!(b && b.solid);
  };
  Grid.prototype.count = function () {
    var n = 0;
    for (var i = 0; i < this.data.length; i++) if (this.data[i]) n++;
    return n;
  };
  // 最上面一個實心方塊上方的 y；整欄都是空的回傳 -1。
  Grid.prototype.top = function (x, z) {
    for (var y = this.H - 1; y >= 0; y--) if (this.solid(x, y, z)) return y + 1;
    return -1;
  };

  // RLE：「值*次數」以逗號分隔。關卡大多是空氣，這樣存起來很小。
  function rleEncode(arr) {
    var out = [], prev = arr[0], n = 0;
    for (var i = 0; i <= arr.length; i++) {
      if (i < arr.length && arr[i] === prev) { n++; continue; }
      out.push(n === 1 ? String(prev) : prev + '*' + n);
      prev = arr[i]; n = 1;
    }
    return out.join(',');
  }
  function rleDecode(text, length, maxValue) {
    var arr = new Uint8Array(length);
    if (typeof text !== 'string' || !text) return arr;
    var p = 0;
    text.split(',').forEach(function (part) {
      var bits = part.split('*');
      var v = parseInt(bits[0], 10) || 0;
      var n = bits.length > 1 ? parseInt(bits[1], 10) || 0 : 1;
      if (v < 0 || v > maxValue) v = 0;
      n = Math.min(n, length - p);
      if (n > 0) { arr.fill(v, p, p + n); p += n; }
    });
    return arr;
  }

  Engine.level = {
    Grid: Grid,
    create: function (W, H, D) { return new Grid(W, H, D); },
    decode: function (game) {
      var s = game.level.size;
      return new Grid(s[0], s[1], s[2], rleDecode(game.level.blocks, s[0] * s[1] * s[2], BLOCKS.length - 1));
    },
    encode: function (game, grid) {
      game.level.size = [grid.W, grid.H, grid.D];
      game.level.blocks = rleEncode(grid.data);
      return game;
    },
    rleEncode: rleEncode,
    rleDecode: rleDecode
  };

  /* ───────── 網格產生器（關卡與方塊模型共用） ───────── */
  // 只產生朝向空氣的面；每個面依方向給不同亮度，沒有光照也看得出立體感。
  var FACES = [
    { n: [1, 0, 0], shade: 0.86, c: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]] },
    { n: [-1, 0, 0], shade: 0.8, c: [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]] },
    { n: [0, 1, 0], shade: 1, c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
    { n: [0, -1, 0], shade: 0.6, c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
    { n: [0, 0, 1], shade: 0.92, c: [[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]] },
    { n: [0, 0, -1], shade: 0.74, c: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]] }
  ];

  // opts: { W, H, D, get(x,y,z)→id, color(id, faceIndex)→THREE.Color, scale, offset:[x,y,z], glow(id)→bool }
  function buildGeometry(o) {
    var pos = [], nor = [], col = [], idx = [];
    var s = o.scale || 1, off = o.offset || [0, 0, 0];
    var tmp = new THREE.Color();
    var v = 0;
    for (var y = 0; y < o.H; y++) for (var z = 0; z < o.D; z++) for (var x = 0; x < o.W; x++) {
      var id = o.get(x, y, z);
      if (!id) continue;
      for (var f = 0; f < 6; f++) {
        var F = FACES[f];
        if (o.get(x + F.n[0], y + F.n[1], z + F.n[2])) continue;
        tmp.copy(o.color(id, f));
        var sh = F.shade;
        // 簡單的角落陰影：正上方被蓋住的側面再暗一點，看起來比較有深度。
        if (F.n[1] === 0 && o.get(x + F.n[0], y + 1, z + F.n[2])) sh *= 0.85;
        for (var k = 0; k < 4; k++) {
          var c = F.c[k];
          pos.push((x + c[0]) * s + off[0], (y + c[1]) * s + off[1], (z + c[2]) * s + off[2]);
          nor.push(F.n[0], F.n[1], F.n[2]);
          col.push(tmp.r * sh, tmp.g * sh, tmp.b * sh);
        }
        idx.push(v, v + 1, v + 2, v, v + 2, v + 3);
        v += 4;
      }
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(v > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
    g.computeBoundingSphere();
    return g;
  }
  Engine.mesher = { build: buildGeometry, FACES: FACES };

  var blockColors = null;
  function blockColor(id, face) {
    if (!blockColors) {
      blockColors = BLOCKS.map(function (b) {
        if (!b) return null;
        return { top: App.gfx.color(b.color), side: App.gfx.color(b.side || b.color) };
      });
    }
    var c = blockColors[id] || blockColors[3];
    return face === 2 ? c.top : c.side;
  }

  // 熔岩這種會發光的方塊另外做一個網格，用自發光材質。
  Engine.level.buildMesh = function (grid, opts) {
    opts = opts || {};
    var group = new THREE.Group();
    group.name = 'level';
    var normal = buildGeometry({
      W: grid.W, H: grid.H, D: grid.D,
      get: function (x, y, z) { var id = grid.get(x, y, z); return BLOCKS[id] && BLOCKS[id].glow ? 0 : id; },
      color: blockColor
    });
    var mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    var m = new THREE.Mesh(normal, mat);
    m.castShadow = m.receiveShadow = !!opts.shadows;
    m.name = 'blocks';
    group.add(m);
    var glowGeo = buildGeometry({
      W: grid.W, H: grid.H, D: grid.D,
      get: function (x, y, z) { var id = grid.get(x, y, z); return BLOCKS[id] && BLOCKS[id].glow ? id : 0; },
      color: blockColor
    });
    if (glowGeo.attributes.position.count) {
      var gm = new THREE.Mesh(glowGeo, new THREE.MeshBasicMaterial({ vertexColors: true }));
      gm.name = 'glow';
      group.add(gm);
    } else glowGeo.dispose();
    return group;
  };

  /* ───────── Game ───────── */
  function uid(p) { return (App.util ? App.util.uid(p) : p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)); }

  function baseGame(template) {
    var t = TEMPLATES[template] || TEMPLATES.collect;
    return {
      v: 1, id: uid('g'), title: '', template: template,
      createdAt: Date.now(), updatedAt: Date.now(),
      settings: { camera: 'follow', gravity: 22, lives: 3, controls: 'auto', rules: 'auto', win: t.win || 'gems', timeLimit: 0 },
      hero: { model: 'builtin:astronaut', speed: 4, jump: 8 },
      kinds: {},
      level: { size: SIZE.slice(), blocks: '', spawn: [3, 2, 10], things: [] },
      program: null,
      look: { sky: 'nebula', sfx: {}, particles: {}, music: 'none', title: { text: '', sub: '', color: '#ffc93c' } },
      notes: [], feedback: [], tour: '', versions: [], launchedAt: 0, author: ''
    };
  }

  function thing(type, x, y, z, extra) {
    var t = { id: uid('t'), type: type, pos: [x, y, z], rot: 0 };
    if (extra) Object.keys(extra).forEach(function (k) { t[k] = extra[k]; });
    return t;
  }

  // 每個範本給一個「起手」關卡：有地面、起點，示範遊戲是完整可玩的。
  var BUILD = {
    demo: function (g, grid) {
      grid.box(2, 0, 2, 17, 0, 17, 2);
      grid.box(2, 1, 2, 17, 1, 17, 1);
      grid.box(8, 2, 8, 11, 2, 11, 3); grid.box(8, 3, 8, 11, 3, 11, 1);
      grid.box(13, 2, 4, 15, 3, 6, 3); grid.box(13, 4, 4, 15, 4, 6, 1);
      grid.box(4, 2, 13, 5, 5, 14, 6); grid.box(4, 6, 13, 5, 6, 14, 1);
      // 台階：預設跳躍力一次只跳得上一格
      grid.box(7, 2, 9, 7, 2, 10, 3); grid.box(12, 2, 5, 12, 2, 6, 3); grid.box(12, 3, 4, 12, 3, 4, 3);
      grid.box(12, 2, 4, 12, 2, 4, 3);
      grid.box(14, 2, 13, 16, 2, 15, 11);
      grid.box(2, 2, 2, 3, 2, 3, 8);
      // 起點在靠鏡頭的一側，整個關卡都在主角前方，鏡頭不會被高台擋住。
      g.level.spawn = [9, 2, 16];
      g.level.things.push(
        thing('gem', 9, 4, 9), thing('gem', 14, 5, 5), thing('gem', 4, 7, 13),
        thing('gem', 16, 2, 9), thing('gem', 14, 3, 14),
        thing('spring', 6, 2, 14),
        thing('prop', 16, 2, 3, { model: 'builtin:tree' }),
        thing('prop', 3, 2, 16, { model: 'builtin:crystal' }));
      g.title = '星星收集號';
      g.look.title = { text: '星星收集號', sub: '把五顆星星都收集起來', color: '#ffc93c' };
      g.look.sfx = { gem: 'coin', jump: 'jump', win: 'win', hurt: 'hurt', spring: 'spring' };
      g.look.particles = { gem: 'sparkle', win: 'confetti' };
    },
    collect: function (g, grid) {
      grid.box(3, 0, 3, 16, 0, 16, 2); grid.box(3, 1, 3, 16, 1, 16, 1);
      g.level.spawn = [9, 2, 9];
    },
    platform: function (g, grid) {
      grid.box(1, 0, 8, 5, 1, 12, 3); grid.box(1, 2, 8, 5, 2, 12, 1);
      g.level.spawn = [3, 3, 10];
    },
    dodge: function (g, grid) {
      grid.box(2, 0, 2, 17, 0, 17, 3); grid.box(2, 1, 2, 17, 1, 17, 12);
      g.level.spawn = [3, 2, 10];
    },
    maze: function (g, grid) {
      grid.box(1, 0, 1, 18, 0, 18, 3); grid.box(1, 1, 1, 18, 1, 18, 4);
      grid.box(1, 2, 1, 18, 3, 1, 6); grid.box(1, 2, 18, 18, 3, 18, 6);
      grid.box(1, 2, 1, 1, 3, 18, 6); grid.box(18, 2, 1, 18, 3, 18, 6);
      g.level.spawn = [3, 2, 3];
    }
  };

  function blank(template) {
    template = TEMPLATES[template] ? template : 'collect';
    var g = baseGame(template);
    var grid = new Grid(SIZE[0], SIZE[1], SIZE[2]);
    BUILD[template](g, grid);
    Engine.level.encode(g, grid);
    return g;
  }

  /* ───────── 清理（匯入的資料一律當成不可信） ───────── */
  function num(v, lo, hi, def) {
    v = Number(v);
    if (!isFinite(v)) return def;
    return Math.max(lo, Math.min(hi, v));
  }
  function str(v, max, def) {
    return typeof v === 'string' ? v.slice(0, max) : (def === undefined ? '' : def);
  }
  function oneOf(v, list, def) { return list.indexOf(v) >= 0 ? v : def; }
  function hex(v, def) { return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : def; }
  function idStr(v, def) { return typeof v === 'string' && /^[\w:-]{1,60}$/.test(v) ? v : def; }
  function vec(v, max) {
    if (!Array.isArray(v) || v.length !== 3) return [0, 0, 0];
    return v.map(function (n, i) { return Math.round(num(n, 0, max[i] - 1, 0)); });
  }
  function isObj(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
  // Blockly 存檔只要形狀對、大小合理就保留；執行時不會被當成程式碼。
  function program(p) {
    if (!isObj(p)) return null;
    try {
      var s = JSON.stringify(p);
      return s.length < 400000 ? JSON.parse(s) : null;
    } catch (e) { return null; }
  }

  function sanitize(src) {
    if (!isObj(src)) src = {};
    var g = baseGame(oneOf(src.template, Object.keys(TEMPLATES), 'collect'));
    g.id = idStr(src.id, g.id);
    g.title = str(src.title, 30);
    g.createdAt = num(src.createdAt, 0, 9e15, Date.now());
    g.updatedAt = num(src.updatedAt, 0, 9e15, Date.now());
    var s = isObj(src.settings) ? src.settings : {};
    g.settings = {
      camera: oneOf(s.camera, ['follow', 'top', 'side'], 'follow'),
      gravity: num(s.gravity, 5, 60, 22),
      lives: Math.round(num(s.lives, 1, 9, 3)),
      controls: oneOf(s.controls, ['auto', 'blocks'], 'auto'),
      rules: oneOf(s.rules, ['auto', 'blocks'], 'auto'),
      win: oneOf(s.win, ['gems', 'goal', 'any'], g.settings.win),
      timeLimit: Math.round(num(s.timeLimit, 0, 600, 0))
    };
    var h = isObj(src.hero) ? src.hero : {};
    g.hero = { model: idStr(h.model, 'builtin:astronaut'), speed: num(h.speed, 1, 12, 4), jump: num(h.jump, 2, 20, 8) };

    g.kinds = {};
    if (isObj(src.kinds)) Object.keys(src.kinds).slice(0, 12).forEach(function (k) {
      var kd = src.kinds[k];
      if (!isObj(kd) || !idStr(k, '')) return;
      g.kinds[k] = {
        name: str(kd.name, 16, '生物'), role: oneOf(kd.role, ['enemy', 'friend'], 'enemy'),
        model: idStr(kd.model, 'builtin:slime'), speed: num(kd.speed, 0.5, 10, 2), program: program(kd.program)
      };
    });

    var L = isObj(src.level) ? src.level : {};
    var size = Array.isArray(L.size) && L.size.length === 3 ? L.size.map(function (n) { return Math.round(num(n, 4, 40, 20)); }) : SIZE.slice();
    size[1] = Math.min(size[1], 24);
    g.level.size = size;
    g.level.blocks = Engine.level.rleEncode(rleDecode(L.blocks, size[0] * size[1] * size[2], BLOCKS.length - 1));
    g.level.spawn = vec(L.spawn, size);
    g.level.things = [];
    var goals = 0;
    (Array.isArray(L.things) ? L.things : []).slice(0, 200).forEach(function (t) {
      if (!isObj(t) || !THINGS[t.type]) return;
      if (t.type === 'goal' && goals++) return;
      var out = { id: idStr(t.id, uid('t')), type: t.type, pos: vec(t.pos, size), rot: Math.round(num(t.rot, 0, 3, 0)) };
      if (t.type === 'creature') { out.kind = idStr(t.kind, ''); if (!g.kinds[out.kind]) return; }
      if (t.type === 'prop') out.model = idStr(t.model, 'builtin:crate');
      g.level.things.push(out);
    });

    g.program = program(src.program);
    var lk = isObj(src.look) ? src.look : {};
    var map = function (m) {
      var o = {};
      if (isObj(m)) Object.keys(m).slice(0, 20).forEach(function (k) { if (idStr(k, '') && idStr(m[k], '')) o[k] = m[k]; });
      return o;
    };
    var tt = isObj(lk.title) ? lk.title : {};
    g.look = {
      sky: idStr(lk.sky, 'nebula'), sfx: map(lk.sfx), particles: map(lk.particles), music: idStr(lk.music, 'none'),
      title: { text: str(tt.text, 30), sub: str(tt.sub, 60), color: hex(tt.color, '#ffc93c') }
    };
    var list = function (a, n, f) { return (Array.isArray(a) ? a : []).slice(-n).filter(isObj).map(f); };
    g.notes = list(src.notes, 50, function (n) { return { ts: num(n.ts, 0, 9e15, 0), text: str(n.text, 200) }; });
    g.feedback = list(src.feedback, 50, function (f) { return { ts: num(f.ts, 0, 9e15, 0), from: str(f.from, 16), like: str(f.like, 200), wish: str(f.wish, 200) }; });
    g.versions = list(src.versions, 20, function (v) { return { ts: num(v.ts, 0, 9e15, 0), note: str(v.note, 200) }; });
    g.tour = str(src.tour, 600);
    g.launchedAt = num(src.launchedAt, 0, 9e15, 0);
    g.author = str(src.author, 16);
    return g;
  }

  function sanitizeModel(m) {
    if (!isObj(m)) return null;
    var size = Array.isArray(m.size) && m.size.length === 3 ? m.size.map(function (n) { return Math.round(num(n, 1, 16, 8)); }) : [8, 8, 8];
    var pal = (Array.isArray(m.palette) ? m.palette : []).slice(0, 16).map(function (c) { return hex(c, '#cccccc'); });
    if (!pal.length) pal = ['#cccccc'];
    return {
      v: 1, id: idStr(m.id, uid('m')), name: str(m.name, 20, '模型'),
      kind: oneOf(m.kind, ['hero', 'creature', 'prop'], 'prop'),
      size: size, palette: pal,
      data: rleEncode(rleDecode(m.data, size[0] * size[1] * size[2], pal.length)),
      updatedAt: num(m.updatedAt, 0, 9e15, Date.now())
    };
  }

  // 分享碼：別人的遊戲匯入時換新 id，避免覆蓋自己的作品；模型 id 也一起換。
  function sanitizePack(p) {
    var models = {};
    var remap = {};
    if (isObj(p.models)) Object.keys(p.models).slice(0, 30).forEach(function (k) {
      var m = sanitizeModel(p.models[k]);
      if (!m) return;
      var old = m.id;
      m.id = uid('m');
      remap[old] = m.id;
      models[m.id] = m;
    });
    var g = sanitize(p.game);
    g.id = uid('g');
    var fix = function (id) { return remap[id] || (String(id).indexOf('builtin:') === 0 ? id : null); };
    g.hero.model = fix(g.hero.model) || 'builtin:astronaut';
    Object.keys(g.kinds).forEach(function (k) { g.kinds[k].model = fix(g.kinds[k].model) || 'builtin:slime'; });
    g.level.things.forEach(function (t) { if (t.model) t.model = fix(t.model) || 'builtin:crate'; });
    return { game: g, models: models };
  }

  Engine.game = {
    BLOCKS: BLOCKS, THINGS: THINGS, TEMPLATES: TEMPLATES, SIZE: SIZE,
    blank: blank, sanitize: sanitize, sanitizeModel: sanitizeModel, sanitizePack: sanitizePack,
    thing: thing,
    clone: function (g) { return JSON.parse(JSON.stringify(g)); },
    gems: function (g) { return g.level.things.filter(function (t) { return t.type === 'gem'; }).length; },
    goal: function (g) { return g.level.things.filter(function (t) { return t.type === 'goal'; })[0] || null; }
  };
})();
