/* engine/voxel.js — 擁有者：engine
 * 方塊模型（VoxelModel）：內建模型、網格、縮圖（2D 等角投影，不用開 WebGL）。 */
(function () {
  'use strict';
  var Engine = window.Engine = window.Engine || {};
  var L = function () { return Engine.level; };

  // 用「方塊盒」描述內建模型：[x0,y0,z0,x1,y1,z1,調色盤編號(1 起)]。
  function fromBoxes(id, name, kind, size, palette, boxes) {
    var W = size[0], H = size[1], D = size[2];
    var arr = new Uint8Array(W * H * D);
    boxes.forEach(function (b) {
      for (var y = b[1]; y <= b[4]; y++) for (var z = b[2]; z <= b[5]; z++) for (var x = b[0]; x <= b[3]; x++) {
        if (x < W && y < H && z < D) arr[(y * D + z) * W + x] = b[6];
      }
    });
    return { v: 1, id: 'builtin:' + id, name: name, kind: kind, size: size, palette: palette, data: L().rleEncode(arr), builtin: true };
  }

  var BUILTIN_DEFS = {
    astronaut: function () {
      // 調色盤第 2 色（索引 1）是太空衣，執行期會換成孩子在報到時選的顏色。
      return fromBoxes('astronaut', '太空人', 'hero', [6, 9, 4],
        ['#f4f1e8', '#ff7a59', '#2a3470', '#9fe3ff', '#5d648c'],
        [[1, 0, 1, 2, 2, 2, 5], [3, 0, 1, 4, 2, 2, 5],            // 腿
          [1, 3, 0, 4, 5, 3, 2],                                  // 身體（太空衣）
          [2, 4, 0, 3, 4, 0, 1],                                  // 胸前徽章
          [0, 3, 1, 0, 5, 2, 2], [5, 3, 1, 5, 5, 2, 2],           // 手臂
          [0, 3, 1, 0, 3, 2, 1], [5, 3, 1, 5, 3, 2, 1],           // 手套
          [1, 3, 3, 4, 5, 3, 1],                                  // 背包
          [1, 6, 0, 4, 8, 3, 1],                                  // 頭盔
          [1, 8, 0, 1, 8, 0, 0], [4, 8, 0, 4, 8, 0, 0], [1, 8, 3, 1, 8, 3, 0], [4, 8, 3, 4, 8, 3, 0],   // 圓角
          [1, 6, 0, 4, 7, 0, 3], [2, 7, 0, 2, 7, 0, 4]]);         // 面罩、反光
    },
    slime: function () {
      return fromBoxes('slime', '果凍怪', 'creature', [6, 4, 6], ['#6be3a8', '#3ab07e', '#1b2040', '#ffffff'],
        [[0, 0, 0, 5, 1, 5, 2], [1, 2, 1, 4, 2, 4, 1], [2, 3, 2, 3, 3, 3, 1], [0, 1, 0, 5, 1, 5, 1],
          [1, 2, 0, 1, 2, 0, 4], [4, 2, 0, 4, 2, 0, 4], [1, 1, 0, 1, 1, 0, 3], [4, 1, 0, 4, 1, 0, 3]]);
    },
    robot: function () {
      return fromBoxes('robot', '巡邏機器人', 'creature', [6, 8, 4], ['#c9d2e3', '#5d648c', '#ff6a2b', '#ffc93c'],
        [[1, 0, 1, 1, 1, 2, 2], [4, 0, 1, 4, 1, 2, 2], [0, 2, 0, 5, 5, 3, 1], [1, 6, 1, 4, 7, 2, 1],
          [1, 3, 0, 4, 3, 0, 3], [2, 7, 2, 3, 7, 2, 4]]);
    },
    bird: function () {
      return fromBoxes('bird', '星星鳥', 'creature', [7, 5, 5], ['#4db5ff', '#ffc93c', '#1b2040', '#ffffff'],
        [[2, 0, 2, 4, 3, 4, 1], [0, 2, 2, 1, 2, 4, 1], [5, 2, 2, 6, 2, 4, 1], [3, 2, 1, 3, 2, 1, 2],
          [2, 3, 1, 2, 3, 1, 4], [4, 3, 1, 4, 3, 1, 4], [3, 4, 3, 3, 4, 3, 2]]);
    },
    crate: function () {
      return fromBoxes('crate', '木箱', 'prop', [4, 4, 4], ['#c98b4f', '#8a5a30'],
        [[0, 0, 0, 3, 3, 3, 1], [0, 0, 0, 0, 3, 0, 2], [3, 0, 0, 3, 3, 0, 2], [0, 0, 3, 0, 3, 3, 2], [3, 0, 3, 3, 3, 3, 2],
          [0, 3, 0, 3, 3, 0, 2], [0, 0, 0, 3, 0, 0, 2]]);
    },
    tree: function () {
      return fromBoxes('tree', '外星樹', 'prop', [5, 9, 5], ['#8a5a30', '#3ecfa4', '#2aa985', '#ff9cc6'],
        [[2, 0, 2, 2, 4, 2, 1], [0, 4, 0, 4, 6, 4, 2], [1, 7, 1, 3, 8, 3, 3], [1, 5, 0, 1, 5, 0, 4], [4, 6, 2, 4, 6, 2, 4]]);
    },
    crystal: function () {
      return fromBoxes('crystal', '水晶簇', 'prop', [5, 6, 5], ['#9fe3ff', '#9b7bff', '#ffffff'],
        [[1, 0, 1, 3, 0, 3, 2], [2, 0, 2, 2, 5, 2, 1], [1, 0, 2, 1, 3, 2, 1], [3, 0, 1, 3, 2, 1, 2], [2, 4, 2, 2, 4, 2, 3]]);
    },
    flower: function () {
      return fromBoxes('flower', '太空花', 'prop', [3, 5, 3], ['#3ecfa4', '#ff6fa3', '#ffc93c'],
        [[1, 0, 1, 1, 2, 1, 1], [0, 3, 1, 2, 3, 1, 2], [1, 3, 0, 1, 3, 2, 2], [1, 4, 1, 1, 4, 1, 2], [1, 3, 1, 1, 3, 1, 3]]);
    }
  };
  var cache = {};
  function builtin(name) {
    if (!BUILTIN_DEFS[name]) name = 'crate';
    return cache[name] || (cache[name] = BUILTIN_DEFS[name]());
  }

  function grid(model) {
    var s = model.size;
    return new (L().Grid)(s[0], s[1], s[2], L().rleDecode(model.data, s[0] * s[1] * s[2], model.palette.length));
  }

  // 依 id 找模型：內建、存檔裡的，或找不到時的替代。
  function resolve(id, fallback) {
    if (typeof id === 'string' && id.indexOf('builtin:') === 0) return builtin(id.slice(8));
    var m = window.App && App.models ? App.models.get(id) : null;
    return m || builtin(fallback || 'crate');
  }

  // opts: { height: 世界單位高度（預設依 kind），suit: 把調色盤第 2 色換成這個顏色（太空人用） }
  function mesh(model, opts) {
    opts = opts || {};
    var gd = grid(model);
    var pal = model.palette.map(function (c) { return App.gfx.color(c); });
    if (opts.recolor) Object.keys(opts.recolor).forEach(function (i) { pal[i] = App.gfx.color(opts.recolor[i]); });
    var height = opts.height || (model.kind === 'prop' ? 1 : model.kind === 'creature' ? 0.9 : 1.5);
    // 依「實際有方塊的範圍」縮放與置中，空著的格子不算。
    var x0 = gd.W, y0 = gd.H, z0 = gd.D, x1 = -1, y1 = -1, z1 = -1;
    for (var yy = 0; yy < gd.H; yy++) for (var zz = 0; zz < gd.D; zz++) for (var xx = 0; xx < gd.W; xx++) {
      if (!gd.get(xx, yy, zz)) continue;
      if (xx < x0) x0 = xx; if (xx > x1) x1 = xx;
      if (yy < y0) y0 = yy; if (yy > y1) y1 = yy;
      if (zz < z0) z0 = zz; if (zz > z1) z1 = zz;
    }
    if (x1 < 0) { x0 = y0 = z0 = 0; x1 = y1 = z1 = 0; }
    var W = x1 - x0 + 1, H = y1 - y0 + 1, D = z1 - z0 + 1;
    var maxDim = Math.max(H, W * 0.75, D * 0.75, 3);
    var s = height / maxDim;
    var geo = Engine.mesher.build({
      W: W, H: H, D: D, scale: s,
      offset: [-W * s / 2, 0, -D * s / 2],
      // 模型的臉畫在 z=0，遊戲裡「前面」是 +z，所以沿 z 翻過來。
      get: function (x, y, z) {
        if (x < 0 || y < 0 || z < 0 || x >= W || y >= H || z >= D) return 0;
        return gd.get(x0 + x, y0 + y, z1 - z);
      },
      color: function (id) { return pal[id - 1] || pal[0]; }
    });
    var m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
    m.castShadow = true;
    m.userData.size = [W * s, H * s, D * s];
    m.userData.cell = s;
    return m;
  }

  /* ───────── 縮圖：等角投影 2D 畫布 ───────── */
  function shade(hex, k) {
    var n = parseInt(hex.slice(1), 16);
    var r = Math.round(((n >> 16) & 255) * k), g = Math.round(((n >> 8) & 255) * k), b = Math.round((n & 255) * k);
    return 'rgb(' + Math.min(255, r) + ',' + Math.min(255, g) + ',' + Math.min(255, b) + ')';
  }
  // get(x,y,z) 回傳 css 顏色字串或空值。從後面往前畫（畫家演算法）。
  function iso(W, H, D, get, size, bg) {
    size = size || 160;
    var c = document.createElement('canvas');
    c.width = c.height = size;
    var ctx = c.getContext('2d');
    if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, size, size); }
    var span = (W + D) * 0.87 + 1, tall = (W + D) * 0.5 + H + 1;
    var u = Math.min(size * 0.86 / span, size * 0.86 / tall);
    var ox = size / 2 - (W - D) * 0.87 * u / 2, oy = size / 2 - ((W + D) * 0.5 - H) * u / 2;
    function pt(x, y, z) { return [ox + (x - z) * 0.87 * u, oy + ((x + z) * 0.5 - y) * u]; }
    function quad(a, b, cc, d, fill) {
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(cc[0], cc[1]); ctx.lineTo(d[0], d[1]); ctx.closePath();
      ctx.fillStyle = fill; ctx.fill();
    }
    ctx.lineJoin = 'round';
    for (var s = 0; s <= W + D + H; s++) {
      for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
        var z = s - x - y;   // x+y+z 越大越靠近鏡頭，越晚畫
        if (z < 0 || z >= D) continue;
        var col = get(x, y, z);
        if (!col) continue;
        // 被前面擋住的面不用畫
        if (!get(x, y + 1, z)) quad(pt(x, y + 1, z), pt(x + 1, y + 1, z), pt(x + 1, y + 1, z + 1), pt(x, y + 1, z + 1), shade(col, 1));
        if (!get(x + 1, y, z)) quad(pt(x + 1, y, z), pt(x + 1, y + 1, z), pt(x + 1, y + 1, z + 1), pt(x + 1, y, z + 1), shade(col, 0.82));
        if (!get(x, y, z + 1)) quad(pt(x, y, z + 1), pt(x + 1, y, z + 1), pt(x + 1, y + 1, z + 1), pt(x, y + 1, z + 1), shade(col, 0.66));
      }
    }
    return c;
  }

  function thumb(model, size) {
    var gd = grid(model);
    // 只框住有方塊的範圍：小模型（只用到空間的一角）才不會縮成縮圖邊緣的一小點
    var lo = [gd.W, gd.H, gd.D], hi = [-1, -1, -1];
    for (var y = 0; y < gd.H; y++) for (var z = 0; z < gd.D; z++) for (var x = 0; x < gd.W; x++) {
      if (!gd.get(x, y, z)) continue;
      var p = [x, y, z];
      for (var k = 0; k < 3; k++) { if (p[k] < lo[k]) lo[k] = p[k]; if (p[k] > hi[k]) hi[k] = p[k]; }
    }
    if (hi[0] < 0) { lo = [0, 0, 0]; hi = [gd.W - 1, gd.H - 1, gd.D - 1]; }
    var c = iso(hi[0] - lo[0] + 1, hi[1] - lo[1] + 1, hi[2] - lo[2] + 1, function (x, y, z) {
      if (x < 0 || y < 0 || z < 0 || x > hi[0] - lo[0] || y > hi[1] - lo[1] || z > hi[2] - lo[2]) return null;
      var i = gd.get(lo[0] + x, lo[1] + y, hi[2] - z);   // 臉朝向看的人
      return i ? model.palette[i - 1] : null;
    }, size || 160, '#2a3470');
    return Promise.resolve(c.toDataURL('image/png'));
  }

  function gameThumb(game, size) {
    var gd = Engine.level.decode(game);
    var B = Engine.game.BLOCKS;
    var marks = {};
    game.level.things.forEach(function (t) {
      var col = Engine.game.THINGS[t.type].color;
      marks[t.pos.join(',')] = col;
    });
    marks[game.level.spawn.join(',')] = '#ff7a59';
    var c = iso(gd.W, gd.H, gd.D, function (x, y, z) {
      var m = marks[x + ',' + y + ',' + z];
      if (m) return m;
      var i = gd.get(x, y, z);
      return i && B[i] ? B[i].color : null;
    }, size || 200, '#1d2551');
    return Promise.resolve(c.toDataURL('image/png'));
  }

  Engine.voxel = {
    builtin: builtin, resolve: resolve, mesh: mesh, grid: grid, thumb: thumb, gameThumb: gameThumb, iso: iso,
    names: Object.keys(BUILTIN_DEFS),
    blank: function (kind) {
      var size = kind === 'prop' ? [8, 8, 8] : kind === 'creature' ? [8, 8, 8] : [8, 12, 6];
      return { v: 1, id: App.util.uid('m'), name: '', kind: kind || 'hero', size: size,
        palette: ['#f4f1e8', '#ff7a59', '#ffc93c', '#3ecfa4', '#4db5ff', '#9b7bff', '#ff6fa3', '#1b2040', '#5d648c', '#a5794f'],
        data: '0*' + (size[0] * size[1] * size[2]), updatedAt: Date.now() };
    }
  };
})();
