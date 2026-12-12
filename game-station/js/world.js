/* world.js — 擁有者：world
 * 太空站大廳（screen id 'hub'）：可以走動的 3D 大廳。中央是任務中心控制台，四周 9 扇艙門（DATA.zones 的順序與顏色），
 * 還有 6 個探索點（DATA.explore）。全部用 three.js 基本幾何程序化生成，文字用 canvas 貼圖，不載入任何外部模型或圖檔。
 * 合約見 SPEC.md §3.3（畫面註冊）、§3.6（舞台）。 */
(function () {
  'use strict';
  var App = window.App;
  if (!App || !App.registerScreen) return;

  // route 事件在新畫面 open 之後才發出，所以 hub 的 open 執行時，這裡記的還是「從哪個畫面回來」。
  var lastRoute = null;
  App.on('route', function (r) { lastRoute = r; });

  /* ───────── 大廳尺寸 ───────── */
  var SEG = 18;                         // 18 角形大廳：偶數面是艙門，奇數面是窗戶或裝置
  var STEP = Math.PI * 2 / SEG;
  var APO = 14.8;                       // 牆內面到中心的距離
  var FACE_W = 2 * APO * Math.tan(STEP / 2);
  var WALL_H = 5;
  var DOOR = { w: 2.4, h: 3.3, r: 1.0 };
  var WIN = { w: 3.4, h: 2.3, y: 1.15, r: 0.8 };
  var PR = 0.45;                        // 主角碰撞半徑
  var SPEED = 5.2;
  var NEAR = 2.5;                       // 靠近艙門多近會開門、出現提示卡
  var CAM_DIST = 8.2, CAM_H = 5.4;
  var CONSOLE_R = 2.45;

  // 奇數面放什麼。window 會開窗看到星空。
  var FACE_KIND = { 1: 'window', 3: 'window', 5: 'airlock', 7: 'window', 9: 'chart', 11: 'window', 13: 'window', 15: 'window', 17: 'window' };
  // 探索點的位置（面編號 k、離中心距離 r）。
  var SPOT = {
    window: { k: 1, r: 12.3 }, 'lab-notes': { k: 15, r: 8.4 }, 'bot-dock': { k: 7, r: 8.4 },
    'star-chart': { k: 9, r: 12.9 }, garden: { k: 13, r: 11.7 }, airlock: { k: 5, r: 12.9 }
  };

  var INK = '#1b2040', CREAM = '#fff9ee', WALL = '#fff3dc', SUN = '#ffc93c', CORAL = '#ff7a59', SKY = '#4db5ff', MINT = '#3ecfa4';
  var FONT = 'Huninn, "Microsoft JhengHei", "PingFang TC", sans-serif';

  function faceAngle(k) { return k * STEP - Math.PI / 2; }
  function polar(phi, r) { return { x: Math.cos(phi) * r, z: Math.sin(phi) * r }; }
  // 把物件放在牆上：區域座標 +z 朝向大廳中心。
  function placeOnWall(obj, phi, r) {
    obj.position.set(Math.cos(phi) * r, obj.position.y, Math.sin(phi) * r);
    obj.rotation.y = Math.atan2(-Math.cos(phi), -Math.sin(phi));
  }
  function mixHex(a, b, t) {
    var pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
    var ch = function (s) {
      var x = (pa >> s) & 255, y = (pb >> s) & 255;
      return Math.round(x + (y - x) * t);
    };
    return '#' + ((1 << 24) + (ch(16) << 16) + (ch(8) << 8) + ch(0)).toString(16).slice(1);
  }
  // 固定亂數，讓星空、星球每次長得一樣。
  function rng(seed) {
    var s = seed >>> 0;
    return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }

  /* ───────── canvas 小工具 ───────── */
  function makeCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }
  function rrPath(x, X, y, w, h, r) {
    x.beginPath();
    x.moveTo(X + r, y);
    x.arcTo(X + w, y, X + w, y + h, r);
    x.arcTo(X + w, y + h, X, y + h, r);
    x.arcTo(X, y + h, X, y, r);
    x.arcTo(X, y, X + w, y, r);
    x.closePath();
  }
  // icons.js 的圖示是 <path>/<circle>/<rect> 字串，這裡畫成 canvas 線條，標籤牌就能用同一套圖示。
  function drawIcon(x, name, cx, cy, size, color) {
    var src = (App.icons || {})[name] || (App.icons || {})['default'] || '';
    x.save();
    x.translate(cx - size / 2, cy - size / 2);
    x.scale(size / 24, size / 24);
    x.strokeStyle = color; x.lineWidth = 2.2; x.lineCap = 'round'; x.lineJoin = 'round';
    var re = /<(path|circle|rect)\s([^>]*?)\/?>/g, m;
    while ((m = re.exec(src))) {
      var a = {};
      m[2].replace(/([a-z-]+)="([^"]*)"/g, function (_, k, v) { a[k] = v; return ''; });
      var p = new Path2D();
      if (m[1] === 'path') p = new Path2D(a.d);
      else if (m[1] === 'circle') p.arc(+a.cx, +a.cy, +a.r, 0, Math.PI * 2);
      else {
        var X = +a.x, Y = +a.y, W = +a.width, H = +a.height, R = +(a.rx || 0);
        p.moveTo(X + R, Y); p.arcTo(X + W, Y, X + W, Y + H, R); p.arcTo(X + W, Y + H, X, Y + H, R);
        p.arcTo(X, Y + H, X, Y, R); p.arcTo(X, Y, X + W, Y, R); p.closePath();
      }
      x.stroke(p);
    }
    x.restore();
  }
  function fitText(x, text, X, Y, maxW, size) {
    var s = size;
    x.font = s + 'px ' + FONT;
    while (s > 18 && x.measureText(text).width > maxW) { s -= 2; x.font = s + 'px ' + FONT; }
    x.fillText(text, X, Y);
  }
  function starPath(x, cx, cy, R, r) {
    x.beginPath();
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r : R;
      x.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
    }
    x.closePath();
  }

  /* ───────── 形狀 ───────── */
  function rrShape(path, X, Y, w, h, r) {
    path.moveTo(X + r, Y);
    path.lineTo(X + w - r, Y);
    path.absarc(X + w - r, Y + r, r, -Math.PI / 2, 0, false);
    path.lineTo(X + w, Y + h - r);
    path.absarc(X + w - r, Y + h - r, r, 0, Math.PI / 2, false);
    path.lineTo(X + r, Y + h);
    path.absarc(X + r, Y + h - r, r, Math.PI / 2, Math.PI, false);
    path.lineTo(X, Y + r);
    path.absarc(X + r, Y + r, r, Math.PI, Math.PI * 1.5, false);
    return path;
  }
  // 上方兩角是圓角的門洞（底邊在 y=0）。
  function archPath(path, w, h, r) {
    path.moveTo(-w / 2, 0);
    path.lineTo(w / 2, 0);
    path.lineTo(w / 2, h - r);
    path.absarc(w / 2 - r, h - r, r, 0, Math.PI / 2, false);
    path.lineTo(-w / 2 + r, h);
    path.absarc(-w / 2 + r, h - r, r, Math.PI / 2, Math.PI, false);
    path.lineTo(-w / 2, 0);
    return path;
  }
  // 門框：圍著門洞的 ∩ 形。
  function archFrameShape(w, h, r, t) {
    var s = new THREE.Shape(), W = w / 2 + t, R = r + t;
    s.moveTo(W, 0);
    s.lineTo(W, h - r);
    s.absarc(w / 2 - r, h - r, R, 0, Math.PI / 2, false);
    s.lineTo(-w / 2 + r, h + t);
    s.absarc(-w / 2 + r, h - r, R, Math.PI / 2, Math.PI, false);
    s.lineTo(-W, 0);
    s.lineTo(-w / 2, 0);
    s.lineTo(-w / 2, h - r);
    s.absarc(-w / 2 + r, h - r, r, Math.PI, Math.PI / 2, true);
    s.lineTo(w / 2 - r, h);
    s.absarc(w / 2 - r, h - r, r, Math.PI / 2, 0, true);
    s.lineTo(w / 2, 0);
    s.lineTo(W, 0);
    return s;
  }

  /* ═════════════════ 畫面 ═════════════════ */
  App.registerScreen('hub', {
    open: function (root, ctx) {
      var ui = App.ui, el = ui.el, gfx = App.gfx;
      var C = function (hex) { return gfx.color(hex); };
      var q = App.q;
      var SH = !!q.shadows;
      var space = {};   // 星球與月亮，給每一格轉動用
      var alive = true;
      var offs = [];   // 要在 cleanup 移除的監聽

      root.classList.add('wd');
      var stageEl = el('div', { class: 'wd-stage' });
      root.appendChild(stageEl);
      var st = App.stage.create(stageEl, { clear: '#141a3a', fov: 50, near: 0.1, far: 600 });
      var scene = st.scene, camera = st.camera, canvas = st.canvas;
      canvas.setAttribute('tabindex', '0');
      canvas.setAttribute('aria-label', '太空站大廳。用 W A S D 或方向鍵走動，按 E 進入或查看。');

      /* ───── 共用 geometry / material（同樣的東西只建一次） ───── */
      var geoCache = {}, matCache = {};
      function geo(key, make) { return geoCache[key] || (geoCache[key] = make()); }
      function lam(hex, o) {
        o = o || {};
        var key = 'l' + hex + (o.emissive || '') + (o.ei || '') + (o.side || '') + (o.op || '');
        if (matCache[key]) return matCache[key];
        var m = new THREE.MeshLambertMaterial({ color: C(hex) });
        if (o.emissive) { m.emissive = C(o.emissive); m.emissiveIntensity = o.ei || 1; }
        if (o.side) m.side = o.side;
        if (o.op) { m.transparent = true; m.opacity = o.op; m.depthWrite = false; }
        return (matCache[key] = m);
      }
      function basic(hex, o) {
        o = o || {};
        var key = 'b' + hex + (o.op || '') + (o.add ? 'a' : '') + (o.side || '');
        if (matCache[key]) return matCache[key];
        var m = new THREE.MeshBasicMaterial({ color: C(hex) });
        if (o.op !== undefined) { m.transparent = true; m.opacity = o.op; m.depthWrite = false; }
        if (o.add) m.blending = THREE.AdditiveBlending;
        if (o.side) m.side = o.side;
        return (matCache[key] = m);
      }
      function std(hex, rough, metal) {
        var key = 's' + hex + rough + metal;
        return matCache[key] || (matCache[key] = new THREE.MeshStandardMaterial({ color: C(hex), roughness: rough, metalness: metal }));
      }
      function mesh(g, m, parent, x, y, z) {
        var o = new THREE.Mesh(g, m);
        o.position.set(x || 0, y || 0, z || 0);
        if (parent) parent.add(o);
        return o;
      }
      function cyl(rt, rb, h, seg) { return geo('c' + rt + ',' + rb + ',' + h + ',' + (seg || 20), function () { return new THREE.CylinderGeometry(rt, rb, h, seg || 20); }); }
      function sph(r, ws, hs) { return geo('s' + r + ',' + (ws || 16), function () { return new THREE.SphereGeometry(r, ws || 16, hs || 12); }); }
      function tor(r, t, rs, ts) { return geo('t' + r + ',' + t + ',' + rs + ',' + ts, function () { return new THREE.TorusGeometry(r, t, rs || 8, ts || 32); }); }
      function box(w, h, d) { return geo('b' + w + ',' + h + ',' + d, function () { return new THREE.BoxGeometry(w, h, d); }); }
      // 圓角方塊：圓角矩形擠出再加倒角，比 BoxGeometry 圓潤，像玩具。
      function rbox(w, h, d, r) {
        return geo('r' + w + ',' + h + ',' + d + ',' + r, function () {
          var iw = Math.max(0.01, w - 2 * r), ih = Math.max(0.01, h - 2 * r), id = Math.max(0.01, d - 2 * r);
          var cr = Math.min(r, iw / 2, ih / 2) * 0.9;
          var s = cr > 0.005 ? rrShape(new THREE.Shape(), -iw / 2, -ih / 2, iw, ih, cr)
            : new THREE.Shape([new THREE.Vector2(-iw / 2, -ih / 2), new THREE.Vector2(iw / 2, -ih / 2), new THREE.Vector2(iw / 2, ih / 2), new THREE.Vector2(-iw / 2, ih / 2)]);
          var g = new THREE.ExtrudeGeometry(s, { depth: id, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 3, curveSegments: 6 });
          g.translate(0, 0, -id / 2);
          g.computeVertexNormals();
          return g;
        });
      }
      function starGeo(R, d) {
        return geo('star' + R + ',' + d, function () {
          var s = new THREE.Shape();
          for (var i = 0; i < 10; i++) {
            var a = Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? R * 0.45 : R;
            if (i === 0) s.moveTo(Math.cos(a) * rad, Math.sin(a) * rad); else s.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
          }
          var g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: d * 0.4, bevelSize: R * 0.08, bevelSegments: 2 });
          g.translate(0, 0, -d / 2);
          return g;
        });
      }
      function texFrom(c) { return gfx.canvasTexture(c); }
      function labelMesh(c, height) {
        var tex = texFrom(c);
        var m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
        var w = height * c.width / c.height;
        var g = new THREE.PlaneGeometry(w, height);
        var o = new THREE.Mesh(g, m);
        o.renderOrder = 2;
        return o;
      }
      function castAll(o) {
        if (!SH) return o;
        o.traverse(function (n) { if (n.isMesh) n.castShadow = true; });
        return o;
      }

      /* ───── 燈光 ───── */
      scene.add(new THREE.HemisphereLight(C('#dfeaff'), C('#ffe4c4'), 0.78));
      var sun = new THREE.DirectionalLight(C('#fff2de'), 0.72);
      sun.position.set(9, 24, 16);
      scene.add(sun);
      scene.add(sun.target);
      if (SH) {
        sun.castShadow = true;
        sun.shadow.mapSize.set(1024, 1024);
        var sc = sun.shadow.camera;
        sc.left = -17; sc.right = 17; sc.top = 17; sc.bottom = -17; sc.near = 1; sc.far = 70;
        sun.shadow.bias = -0.0008;
      }

      /* ───── 太空：星星與藍色星球 ───── */
      (function buildSpace() {
        var rand = rng(7), n = Math.max(200, q.stars || 600);
        var palette = [C('#ffffff'), C('#ffffff'), C('#ffe9a8'), C('#cfe0ff'), C('#ffd1e3')];
        function layer(count, size) {
          var pos = new Float32Array(count * 3), col = new Float32Array(count * 3);
          for (var i = 0; i < count; i++) {
            var u = rand() * 2 - 1, a = rand() * Math.PI * 2, s = Math.sqrt(1 - u * u), r = 260 + rand() * 60;
            pos[i * 3] = Math.cos(a) * s * r; pos[i * 3 + 1] = u * r; pos[i * 3 + 2] = Math.sin(a) * s * r;
            var c = palette[Math.floor(rand() * palette.length)], k = 0.55 + rand() * 0.45;
            col[i * 3] = c.r * k; col[i * 3 + 1] = c.g * k; col[i * 3 + 2] = c.b * k;
          }
          var g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
          g.setAttribute('color', new THREE.BufferAttribute(col, 3));
          var m = new THREE.PointsMaterial({ size: size, sizeAttenuation: false, vertexColors: true });
          scene.add(new THREE.Points(g, m));
        }
        // 遠方的星雲背景：從窗戶往外看不會是一片死黑。
        var nc = makeCanvas(512, 256), nx = nc.getContext('2d');
        nx.fillStyle = '#141a3a'; nx.fillRect(0, 0, 512, 256);
        var nr = rng(3);
        [['155,123,255', 9], ['77,181,255', 8], ['255,111,163', 5]].forEach(function (cl) {
          for (var i = 0; i < cl[1]; i++) {
            var bx = nr() * 512, by = 50 + nr() * 160, br = 30 + nr() * 70;
            var gr = nx.createRadialGradient(bx, by, 0, bx, by, br);
            gr.addColorStop(0, 'rgba(' + cl[0] + ',.32)'); gr.addColorStop(1, 'rgba(' + cl[0] + ',0)');
            nx.fillStyle = gr; nx.fillRect(bx - br, by - br, br * 2, br * 2);
          }
        });
        var sky = mesh(new THREE.SphereGeometry(420, 32, 16), new THREE.MeshBasicMaterial({ map: texFrom(nc), side: THREE.BackSide, depthWrite: false }), scene);
        sky.renderOrder = -1;
        layer(n, 2);
        layer(Math.round(n / 8), 3.5);

        // 星球表面：程序化畫出海洋、陸地與雲。
        var c = makeCanvas(512, 256), x = c.getContext('2d');
        var grd = x.createLinearGradient(0, 0, 0, 256);
        grd.addColorStop(0, '#7fd0ff'); grd.addColorStop(0.5, '#3d9df0'); grd.addColorStop(1, '#6fc4ff');
        x.fillStyle = grd; x.fillRect(0, 0, 512, 256);
        var pr = rng(42);
        function blob(color, count, rmin, rmax) {
          x.fillStyle = color;
          for (var i = 0; i < count; i++) {
            var bx = pr() * 512, by = 40 + pr() * 176, br = rmin + pr() * (rmax - rmin);
            for (var j = 0; j < 5; j++) {
              x.beginPath();
              x.ellipse(bx + (pr() - 0.5) * br * 1.6, by + (pr() - 0.5) * br * 0.8, br * (0.5 + pr() * 0.5), br * (0.35 + pr() * 0.3), 0, 0, Math.PI * 2);
              x.fill();
              if (bx < br * 2) { x.beginPath(); x.ellipse(bx + 512, by, br * 0.7, br * 0.4, 0, 0, Math.PI * 2); x.fill(); }
            }
          }
        }
        blob('#3ecfa4', 7, 18, 40);
        blob('#7fe0a8', 5, 8, 18);
        blob('rgba(255,255,255,.75)', 9, 10, 26);
        x.fillStyle = 'rgba(255,255,255,.85)'; x.fillRect(0, 0, 512, 14); x.fillRect(0, 242, 512, 14);
        var ptex = texFrom(c);
        var planet = new THREE.Group();
        var pm = new THREE.MeshLambertMaterial({ map: ptex });
        pm.emissive = C('#16306a'); pm.emissiveIntensity = 0.35;   // 背光面也帶一點藍，不會整片黑
        var ball = mesh(new THREE.SphereGeometry(32, q.stars > 1000 ? 48 : 32, 24), pm, planet);
        ball.rotation.z = 0.35;
        mesh(new THREE.SphereGeometry(34.5, 32, 20), basic('#8fd6ff', { op: 0.16, side: THREE.BackSide, add: true }), planet);
        var ring = mesh(new THREE.RingGeometry(42, 52, 64), basic('#ffe2a6', { op: 0.42, side: THREE.DoubleSide }), planet);
        ring.rotation.x = -Math.PI / 2 + 0.38; ring.rotation.y = 0.25;
        var moon = mesh(new THREE.SphereGeometry(5, 20, 14), lam('#f6eedc'), planet, 58, 20, 10);
        var p = polar(faceAngle(1) + 0.08, 150);
        planet.position.set(p.x, -6, p.z);
        scene.add(planet);
        space.moon = moon; space.planet = ball;
      })();

      /* ───── 地板 ───── */
      (function buildFloor() {
        var g = new THREE.CircleGeometry(APO / Math.cos(STEP / 2) + 0.6, SEG); g.rotateX(-Math.PI / 2);
        var f = mesh(g, lam('#d4d8ef'), scene);
        f.receiveShadow = SH;
        var dg = new THREE.CircleGeometry(6.2, 64); dg.rotateX(-Math.PI / 2);
        var d = mesh(dg, lam('#e9ebf8'), scene, 0, 0.01, 0); d.receiveShadow = SH;
        var rg = new THREE.RingGeometry(6.2, 6.6, 64); rg.rotateX(-Math.PI / 2);
        mesh(rg, lam('#9b7bff'), scene, 0, 0.02, 0);
        var rg2 = new THREE.RingGeometry(3.05, 3.25, 48); rg2.rotateX(-Math.PI / 2);
        mesh(rg2, lam(SUN), scene, 0, 0.02, 0);
      })();

      /* ───── 牆、窗、頂部 ───── */
      var wallMat = lam(WALL);
      var doorWallGeo = (function () {
        // 外框往地板下多延伸一點，門洞才不會和外框共邊（共邊時三角化會破圖）。
        var s = new THREE.Shape([new THREE.Vector2(-FACE_W / 2 - 0.03, -0.1), new THREE.Vector2(FACE_W / 2 + 0.03, -0.1), new THREE.Vector2(FACE_W / 2 + 0.03, WALL_H), new THREE.Vector2(-FACE_W / 2 - 0.03, WALL_H)]);
        s.holes.push(archPath(new THREE.Path(), DOOR.w, DOOR.h, DOOR.r));
        return new THREE.ShapeGeometry(s, 12);
      })();
      var winWallGeo = (function () {
        var s = new THREE.Shape([new THREE.Vector2(-FACE_W / 2 - 0.03, 0), new THREE.Vector2(FACE_W / 2 + 0.03, 0), new THREE.Vector2(FACE_W / 2 + 0.03, WALL_H), new THREE.Vector2(-FACE_W / 2 - 0.03, WALL_H)]);
        s.holes.push(rrShape(new THREE.Path(), -WIN.w / 2, WIN.y, WIN.w, WIN.h, WIN.r));
        return new THREE.ShapeGeometry(s, 12);
      })();
      var solidWallGeo = new THREE.PlaneGeometry(FACE_W + 0.06, WALL_H); solidWallGeo.translate(0, WALL_H / 2, 0);
      var winFrameGeo = (function () {
        var s = rrShape(new THREE.Shape(), -WIN.w / 2 - 0.28, WIN.y - 0.28, WIN.w + 0.56, WIN.h + 0.56, WIN.r + 0.28);
        s.holes.push(rrShape(new THREE.Path(), -WIN.w / 2, WIN.y, WIN.w, WIN.h, WIN.r));
        var g = new THREE.ExtrudeGeometry(s, { depth: 0.45, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 2, curveSegments: 12 });
        g.translate(0, 0, -0.3);
        return g;
      })();
      var glassGeo = (function () {
        var s = rrShape(new THREE.Shape(), -WIN.w / 2, WIN.y, WIN.w, WIN.h, WIN.r);
        return new THREE.ShapeGeometry(s, 12);
      })();
      var bandGeo = new THREE.PlaneGeometry(FACE_W + 0.06, 0.5); bandGeo.translate(0, 0.25, 0);

      for (var k = 0; k < SEG; k++) {
        var phi = faceAngle(k);
        var face = new THREE.Group();
        placeOnWall(face, phi, APO);
        scene.add(face);
        if (k % 2 === 0) {
          mesh(doorWallGeo, wallMat, face).receiveShadow = SH;
          continue;
        }
        var kind = FACE_KIND[k];
        if (kind === 'window') {
          mesh(winWallGeo, wallMat, face).receiveShadow = SH;
          mesh(winFrameGeo, lam('#ffffff'), face);
          mesh(glassGeo, basic('#a9dcff', { op: 0.08 }), face, 0, 0, -0.1);
        } else {
          mesh(solidWallGeo, wallMat, face).receiveShadow = SH;
        }
        mesh(bandGeo, lam('#3b478f'), face, 0, 0, 0.012);
      }
      // 牆頂的圓環與天花板拱肋：從裡面看像一個圓頂玻璃罩，抬頭就是星空。
      var rimGeo = new THREE.TorusGeometry(APO / Math.cos(STEP / 2) - 0.05, 0.3, 10, SEG);
      rimGeo.rotateX(-Math.PI / 2);
      mesh(rimGeo, lam(CORAL), scene, 0, WALL_H, 0);
      var floorRimGeo = new THREE.TorusGeometry(APO / Math.cos(STEP / 2) - 0.08, 0.16, 8, SEG);
      floorRimGeo.rotateX(-Math.PI / 2);
      for (var rb = 0; rb < 6; rb++) {
        var a = faceAngle(rb * 3 + 1.5);
        var pts = [[APO / Math.cos(STEP / 2) - 0.1, WALL_H], [13.6, 9.2], [9.4, 12.6], [3.2, 14.2]].map(function (p) {
          return new THREE.Vector3(Math.cos(a) * p[0], p[1], Math.sin(a) * p[0]);
        });
        mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.2, 6, false), lam(CREAM), scene);
      }
      var crown = mesh(new THREE.TorusGeometry(3.2, 0.3, 10, 36), lam(CREAM), scene, 0, 14.2, 0);
      crown.rotation.x = Math.PI / 2;
      mesh(sph(0.6, 16, 12), basic(SUN), scene, 0, 14.2, 0);

      /* ───── 碰撞 ───── */
      var circles = [{ x: 0, z: 0, r: CONSOLE_R }];
      function solid(x, z, r) { circles.push({ x: x, z: z, r: r }); }
      var faceN = [];
      for (var fi = 0; fi < SEG; fi++) faceN.push({ x: Math.cos(faceAngle(fi)), z: Math.sin(faceAngle(fi)) });
      function collide(p, margin) {
        for (var i = 0; i < circles.length; i++) {
          var c = circles[i], dx = p.x - c.x, dz = p.z - c.z, d = Math.sqrt(dx * dx + dz * dz), min = c.r + PR;
          if (d < min) {
            if (d < 1e-4) { dx = 1; dz = 0; d = 1; }
            p.x = c.x + dx / d * min; p.z = c.z + dz / d * min;
          }
        }
        keepInside(p, APO - PR - (margin || 0.15));
      }
      // 鏡頭用：每次先推回「超出最多」的那面牆，結果不受面的順序影響，每扇門前的鏡頭角度才會一樣。
      function pullInside(p, lim) {
        for (var it = 0; it < 4; it++) {
          var worst = -1, over = 0;
          for (var i = 0; i < SEG; i++) {
            var o = p.x * faceN[i].x + p.z * faceN[i].z - lim;
            if (o > over) { over = o; worst = i; }
          }
          if (worst < 0) return;
          p.x -= faceN[worst].x * over; p.z -= faceN[worst].z * over;
        }
        keepInside(p, lim);
      }
      function keepInside(p, lim) {
        for (var i = 0; i < SEG; i++) {
          var n = faceN[i], dd = p.x * n.x + p.z * n.z;
          if (dd > lim) { p.x -= n.x * (dd - lim); p.z -= n.z * (dd - lim); }
        }
      }

      /* ───── 艙門 ───── */
      var doors = [];
      var clickables = [];
      var doorFrameGeo = (function () {
        var g = new THREE.ExtrudeGeometry(archFrameShape(DOOR.w, DOOR.h, DOOR.r, 0.32), { depth: 0.5, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 2, curveSegments: 14 });
        g.translate(0, 0, -0.32);
        return g;
      })();
      var tunnelGeo = new THREE.BoxGeometry(DOOR.w + 0.1, DOOR.h + 0.2, 2.2);
      var halfGeo = rbox(DOOR.w / 2 + 0.02, DOOR.h, 0.16, 0.05);

      function signCanvas(z, open, done) {
        var c = makeCanvas(512, 176), x = c.getContext('2d');
        rrPath(x, 8, 8, 496, 160, 48);
        x.fillStyle = open ? z.color : '#c9ccdc'; x.fill();
        x.lineWidth = 8; x.strokeStyle = INK; x.stroke();
        x.beginPath(); x.arc(92, 88, 56, 0, Math.PI * 2);
        x.fillStyle = CREAM; x.fill(); x.lineWidth = 6; x.stroke();
        drawIcon(x, z.icon, 92, 88, 70, INK);
        x.fillStyle = INK; x.textBaseline = 'middle';
        x.font = '30px ' + FONT;
        x.globalAlpha = 0.8;
        x.fillText('第 ' + z.n + ' 艙', 172, 52);
        x.globalAlpha = 1;
        fitText(x, z.name, 170, 112, done || !open ? 250 : 310, 60);
        if (done) {
          starPath(x, 446, 92, 46, 21); x.fillStyle = SUN; x.fill();
          x.lineWidth = 6; x.strokeStyle = INK; x.stroke();
        } else if (!open) {
          x.beginPath(); x.arc(450, 92, 38, 0, Math.PI * 2); x.fillStyle = CREAM; x.fill(); x.lineWidth = 5; x.stroke();
          drawIcon(x, 'lock', 450, 92, 46, INK);
        }
        return c;
      }

      (window.DATA && DATA.zones || []).forEach(function (z, i) {
        if (i >= 9) return;
        var phi = faceAngle(i * 2);
        var open = App.zoneOpen(z.id), done = App.zoneProgress(z.id).complete;
        var col = open ? z.color : '#b9bdd3';
        var g = new THREE.Group();
        placeOnWall(g, phi, APO);
        scene.add(g);
        mesh(doorFrameGeo, lam(col), g).castShadow = SH;
        var halves = [];
        var hm = lam(open ? mixHex(z.color, '#ffffff', 0.45) : '#d5d7e4');
        var seam = basic(open ? '#ffffff' : '#b9bdd3');
        for (var s = -1; s <= 1; s += 2) {
          var hg = new THREE.Group();
          hg.position.set(s * (DOOR.w / 4 + 0.005), DOOR.h / 2, -0.16);
          mesh(halfGeo, hm, hg);
          mesh(box(0.08, DOOR.h * 0.8, 0.04), seam, hg, -s * (DOOR.w / 4 - 0.12), 0, 0.09);
          mesh(cyl(0.22, 0.22, 0.05, 20), lam(open ? z.color : '#a3a8c4'), hg, 0, 0.35, 0.09).rotation.x = Math.PI / 2;
          g.add(hg);
          halves.push(hg);
        }
        if (open) {
          // 門後的小走道：門打開時看得到艙的顏色在發光。
          mesh(tunnelGeo, lam(mixHex(z.color, '#ffffff', 0.55), { side: THREE.BackSide, emissive: z.color, ei: 0.25 }), g, 0, DOOR.h / 2, -1.25);
          mesh(box(DOOR.w, DOOR.h, 0.05), basic(mixHex(z.color, '#ffffff', 0.3)), g, 0, DOOR.h / 2, -2.3);
        } else {
          var lc = makeCanvas(160, 160), lx = lc.getContext('2d');
          lx.beginPath(); lx.arc(80, 80, 72, 0, Math.PI * 2); lx.fillStyle = CREAM; lx.fill();
          lx.lineWidth = 8; lx.strokeStyle = INK; lx.stroke();
          drawIcon(lx, 'lock', 80, 80, 90, INK);
          var lock = labelMesh(lc, 0.9);
          lock.position.set(0, 1.75, -0.04);
          g.add(lock);
        }
        var sign = labelMesh(signCanvas(z, open, done), 1.06);
        sign.position.set(0, 4.12, 0.14);
        g.add(sign);
        mesh(rbox(3.2, 1.2, 0.12, 0.05), lam(INK), g, 0, 4.12, 0.04);
        var star = null;
        if (done) {
          star = mesh(starGeo(0.34, 0.12), lam(SUN, { emissive: SUN, ei: 0.45 }), g, 0, DOOR.h + 0.02, 0.45);
        }
        // 地上的彩色引導線：從中央圓環一路指向艙門。
        var len = APO - 7.0, sg = new THREE.PlaneGeometry(0.6, len); sg.rotateX(-Math.PI / 2);
        var spoke = mesh(sg, lam(col, { emissive: open ? z.color : null, ei: 0.15 }), scene);
        var mid = polar(phi, 6.6 + len / 2);
        spoke.position.set(mid.x, 0.018, mid.z);
        spoke.rotation.y = Math.atan2(Math.cos(phi), Math.sin(phi));
        var pad = new THREE.CircleGeometry(1.25, 32, 0, Math.PI); pad.rotateX(-Math.PI / 2);
        var padM = mesh(pad, lam(col), g, 0, 0.022, 0);
        padM.rotation.y = Math.PI;

        var front = polar(phi, APO - 1.1);
        var d = { kind: 'door', id: z.id, z: z, open: open, done: done, group: g, halves: halves, star: star, amount: 0, x: front.x, z2: front.z, phi: phi };
        g.userData.act = d;
        clickables.push(g);
        doors.push(d);
      });

      /* ───── 任務中心控制台 ───── */
      var holo = {};
      var consoleTarget = { kind: 'console', x: 0, z2: 0 };
      (function buildConsole() {
        var g = new THREE.Group();
        scene.add(g);
        mesh(cyl(2.38, 2.5, 0.36, 48), lam('#2a3470'), g, 0, 0.18, 0);
        mesh(cyl(2.02, 2.24, 0.95, 48), lam(CREAM), g, 0, 0.82, 0);
        mesh(cyl(2.12, 2.06, 0.16, 48), lam('#3b478f'), g, 0, 1.36, 0);
        var lip = mesh(tor(2.1, 0.16, 10, 56), lam(CORAL), g, 0, 1.42, 0);
        lip.rotation.x = Math.PI / 2;
        // 9 顆指示燈對應 9 個艙：開放的亮艙色，完成的旁邊多一顆星。
        (window.DATA && DATA.zones || []).slice(0, 9).forEach(function (z, i) {
          var a = faceAngle(i * 2), p = polar(a, 2.17);
          var open = App.zoneOpen(z.id);
          mesh(sph(0.15, 14, 10), open ? basic(z.color) : lam('#a3a8c4'), g, p.x, 0.9, p.z);
          if (App.zoneProgress(z.id).complete) {
            var sp = polar(a, 2.2);
            var s = mesh(starGeo(0.16, 0.06), basic(SUN), g, sp.x, 1.18, sp.z);
            s.rotation.y = Math.atan2(Math.cos(a), Math.sin(a));
          }
        });
        // 桌面上的按鈕
        var btnCols = [MINT, SUN, '#ff6fa3', SKY];
        for (var i = 0; i < 12; i++) {
          var a = i / 12 * Math.PI * 2 + 0.2, p = polar(a, 1.55);
          mesh(cyl(0.11, 0.13, 0.12, 12), basic(btnCols[i % 4]), g, p.x, 1.48, p.z);
        }
        mesh(cyl(0.42, 0.6, 1.1, 24), lam(CREAM), g, 0, 1.95, 0);
        var cap = mesh(tor(0.42, 0.1, 8, 24), lam(SKY), g, 0, 2.5, 0);
        cap.rotation.x = Math.PI / 2;
        // 全像投影：一顆小星球和繞著它的環
        var beam = mesh(new THREE.CylinderGeometry(0.95, 0.3, 1.3, 32, 1, true), basic(SKY, { op: 0.16, add: true, side: THREE.DoubleSide }), g, 0, 3.15, 0);
        beam.renderOrder = 1;
        holo.ball = mesh(sph(0.5, 24, 16), basic('#6cc6ff', { op: 0.9 }), g, 0, 3.45, 0);
        holo.wire = mesh(new THREE.IcosahedronGeometry(0.66, 1), new THREE.MeshBasicMaterial({ color: C('#d6f0ff'), wireframe: true, transparent: true, opacity: 0.5 }), g, 0, 3.45, 0);
        holo.ring = mesh(tor(0.9, 0.035, 6, 48), basic(SUN), g, 0, 3.45, 0);
        holo.ring.rotation.x = Math.PI / 2 - 0.4;
        castAll(g);
        beam.castShadow = holo.ball.castShadow = holo.wire.castShadow = holo.ring.castShadow = false;

        var c = makeCanvas(512, 150), x = c.getContext('2d');
        rrPath(x, 6, 6, 500, 138, 69); x.fillStyle = CREAM; x.fill(); x.lineWidth = 8; x.strokeStyle = INK; x.stroke();
        x.beginPath(); x.arc(75, 75, 52, 0, Math.PI * 2); x.fillStyle = CORAL; x.fill(); x.lineWidth = 6; x.stroke();
        drawIcon(x, 'list', 75, 75, 62, INK);
        x.fillStyle = INK; x.textBaseline = 'middle';
        fitText(x, '任務中心', 150, 78, 330, 66);
        holo.label = labelMesh(c, 0.72);
        holo.label.position.set(0, 4.55, 0);
        g.add(holo.label);
        g.userData.act = consoleTarget;
        clickables.push(g);
      })();

      /* ───── 探索點 ───── */
      var explores = [];
      var ringGeo = tor(0.85, 0.07, 8, 48);
      var hitMat = new THREE.MeshBasicMaterial();
      var glowGeo = new THREE.CircleGeometry(0.85, 40); glowGeo.rotateX(-Math.PI / 2);
      function exploreLabel(d, found) {
        var c = makeCanvas(448, 120), x = c.getContext('2d');
        rrPath(x, 6, 6, 436, 108, 54); x.fillStyle = found ? SUN : CREAM; x.fill(); x.lineWidth = 7; x.strokeStyle = INK; x.stroke();
        drawIcon(x, found ? 'star' : (d.icon || 'sparkle'), 62, 60, 54, INK);
        x.fillStyle = INK; x.textBaseline = 'middle';
        fitText(x, d.title, 108, 63, 310, 50);
        return c;
      }
      var models = {
        window: function (g) {   // 望遠鏡
          var w = lam(CREAM), c = lam(CORAL), dk = lam('#3b478f');
          for (var i = 0; i < 3; i++) {
            var a = i / 3 * Math.PI * 2, leg = mesh(cyl(0.04, 0.05, 1.25, 8), dk, g, Math.cos(a) * 0.3, 0.6, Math.sin(a) * 0.3);
            leg.rotation.set(Math.sin(a) * 0.28, 0, -Math.cos(a) * 0.28);
          }
          mesh(sph(0.12, 12, 8), dk, g, 0, 1.22, 0);
          // 鏡筒朝外（朝窗戶）往上翹
          var yaw = new THREE.Group(); yaw.position.set(0, 1.3, 0); yaw.rotation.y = Math.PI; g.add(yaw);
          var tube = new THREE.Group(); tube.rotation.x = -0.55; yaw.add(tube);
          mesh(cyl(0.17, 0.13, 1.2, 16), w, tube, 0, 0, 0.15).rotation.x = Math.PI / 2;
          mesh(cyl(0.21, 0.21, 0.22, 16), c, tube, 0, 0, 0.72).rotation.x = Math.PI / 2;
          mesh(cyl(0.09, 0.09, 0.2, 10), c, tube, 0, 0, -0.5).rotation.x = Math.PI / 2;
          return { h: 1.9, r: 0.55 };
        },
        'lab-notes': function (g) {   // 書桌與筆記本
          var top = lam('#f6eedc'), leg = lam('#3b478f');
          mesh(rbox(1.7, 0.14, 0.95, 0.05), top, g, 0, 0.82, 0);
          [[-0.7, -0.35], [0.7, -0.35], [-0.7, 0.35], [0.7, 0.35]].forEach(function (p) { mesh(cyl(0.05, 0.05, 0.8, 8), leg, g, p[0], 0.4, p[1]); });
          var pageL = mesh(box(0.5, 0.03, 0.62), lam('#ffffff'), g, -0.25, 0.92, 0.02); pageL.rotation.z = 0.08;
          var pageR = mesh(box(0.5, 0.03, 0.62), lam('#ffffff'), g, 0.25, 0.92, 0.02); pageR.rotation.z = -0.08;
          mesh(box(1.06, 0.02, 0.68), lam(SKY), g, 0, 0.895, 0.02);
          for (var i = 0; i < 4; i++) mesh(box(0.34, 0.012, 0.03), lam('#a3a8c4'), g, 0.27, 0.95 - i * 0.005, -0.18 + i * 0.11);
          var pen = mesh(cyl(0.03, 0.03, 0.5, 8), lam(SUN), g, 0.62, 0.92, 0.1); pen.rotation.set(Math.PI / 2, 0, 0.5);
          mesh(cyl(0.12, 0.14, 0.22, 12), lam(CORAL), g, -0.62, 1.0, -0.25);
          return { h: 1.2, r: 1.0 };
        },
        'bot-dock': function (g) {   // 嗶波與充電座
          mesh(cyl(0.8, 0.9, 0.14, 32), lam('#3b478f'), g, 0, 0.07, 0);
          var glow = mesh(tor(0.68, 0.05, 6, 40), basic(MINT), g, 0, 0.15, 0); glow.rotation.x = Math.PI / 2;
          var body = mesh(sph(0.42, 20, 16), lam(CREAM), g, 0, 0.62, 0); body.scale.set(1, 0.92, 1);
          mesh(rbox(0.78, 0.52, 0.6, 0.16), lam(CREAM), g, 0, 1.2, 0);
          mesh(rbox(0.6, 0.34, 0.06, 0.08), lam('#1d2551'), g, 0, 1.2, 0.29);
          mesh(sph(0.06, 10, 8), basic(MINT), g, -0.12, 1.23, 0.33);
          mesh(sph(0.06, 10, 8), basic(MINT), g, 0.12, 1.23, 0.33);
          var smile = mesh(new THREE.TorusGeometry(0.07, 0.018, 6, 12, Math.PI), basic(MINT), g, 0, 1.14, 0.33); smile.rotation.z = Math.PI;
          mesh(cyl(0.025, 0.025, 0.25, 8), lam('#a3a8c4'), g, 0, 1.58, 0);
          mesh(sph(0.08, 10, 8), basic(CORAL), g, 0, 1.73, 0);
          [-1, 1].forEach(function (s) {
            var arm = mesh(cyl(0.07, 0.07, 0.4, 10), lam(SKY), g, s * 0.44, 0.65, 0); arm.rotation.z = s * 0.5;
            mesh(cyl(0.09, 0.09, 0.08, 14), lam(SKY), g, s * 0.42, 1.2, 0).rotation.z = Math.PI / 2;
          });
          return { h: 1.9, r: 0.85 };
        },
        'star-chart': function (g) {   // 星圖：掛在牆上的一張圖，地上放一個小台子
          mesh(cyl(0.35, 0.42, 0.7, 20), lam('#3b478f'), g, 0, 0.35, 0);
          mesh(sph(0.26, 16, 12), basic(SUN), g, 0, 0.92, 0);
          return { h: 1.4, r: 0.45 };
        },
        garden: function (g) {   // 太空菜園
          var pot = lam('#d98a5f'), soil = lam('#7a5240');
          [[-1.05, 0], [1.05, 0]].forEach(function (p, i) {
            mesh(rbox(1.5, 0.6, 0.8, 0.1), pot, g, p[0], 0.3, p[1]);
            mesh(box(1.3, 0.05, 0.6), soil, g, p[0], 0.6, p[1]);
            for (var j = 0; j < 3; j++) {
              var x = p[0] - 0.45 + j * 0.45;
              var h = 0.25 + ((i + j) % 3) * 0.12;
              mesh(cyl(0.025, 0.03, h, 6), lam('#2f9e6e'), g, x, 0.6 + h / 2, 0);
              var leaf = mesh(sph(0.2 + ((j + i) % 2) * 0.06, 12, 10), lam(j % 2 ? '#5fd38d' : MINT), g, x, 0.62 + h, 0);
              leaf.scale.set(1, 0.85, 1);
              if ((i + j) % 2 === 0) mesh(sph(0.08, 10, 8), basic(j === 0 ? '#ff6fa3' : SUN), g, x + 0.1, 0.78 + h, 0.12);
            }
          });
          return { h: 1.5, r: 1.0 };
        },
        airlock: function (g) {   // 地上的黃黑警示線（艙口畫在牆上）
          var c = makeCanvas(256, 64), x = c.getContext('2d');
          x.fillStyle = SUN; x.fillRect(0, 0, 256, 64);
          x.fillStyle = INK;
          for (var i = -2; i < 12; i++) { x.beginPath(); x.moveTo(i * 32, 64); x.lineTo(i * 32 + 16, 64); x.lineTo(i * 32 + 48, 0); x.lineTo(i * 32 + 32, 0); x.fill(); }
          var m = new THREE.MeshLambertMaterial({ map: texFrom(c) });
          var pg = new THREE.PlaneGeometry(2.8, 0.7); pg.rotateX(-Math.PI / 2);
          mesh(pg, m, g, 0, 0.03, -0.7);
          mesh(cyl(0.18, 0.22, 0.9, 12), lam(SUN), g, -1.3, 0.45, -0.7);
          mesh(cyl(0.18, 0.22, 0.9, 12), lam(SUN), g, 1.3, 0.45, -0.7);
          mesh(sph(0.15, 10, 8), basic(CORAL), g, -1.3, 0.98, -0.7);
          mesh(sph(0.15, 10, 8), basic(CORAL), g, 1.3, 0.98, -0.7);
          return { h: 1.2, r: 0, solid: [[-1.3, -0.7, 0.3], [1.3, -0.7, 0.3]] };
        }
      };
      // 牆上的裝置：艙口與星圖
      (function wallDevices() {
        var ag = new THREE.Group(); placeOnWall(ag, faceAngle(5), APO); scene.add(ag);
        var hatch = mesh(cyl(1.45, 1.45, 0.16, 40), lam('#c9ccdc'), ag, 0, 2.05, 0.08); hatch.rotation.x = Math.PI / 2;
        mesh(tor(1.5, 0.2, 10, 48), lam(SUN), ag, 0, 2.05, 0.12);
        mesh(tor(0.5, 0.07, 8, 32), lam(CORAL), ag, 0, 2.05, 0.24);
        for (var i = 0; i < 4; i++) {
          var sp = mesh(box(0.06, 1.0, 0.06), lam(CORAL), ag, 0, 2.05, 0.24); sp.rotation.z = i * Math.PI / 4;
        }
        mesh(cyl(0.12, 0.12, 0.12, 12), lam(INK), ag, 0, 2.05, 0.26).rotation.x = Math.PI / 2;
        [[-0.95, 3.25], [0.95, 3.25]].forEach(function (p, j) { mesh(sph(0.12, 10, 8), basic(j ? MINT : CORAL), ag, p[0], p[1], 0.1); });

        var cg = new THREE.Group(); placeOnWall(cg, faceAngle(9), APO); scene.add(cg);
        mesh(rbox(3.8, 2.6, 0.14, 0.06), lam(SUN), cg, 0, 2.55, 0.05);
        var c = makeCanvas(512, 340), x = c.getContext('2d');
        rrPath(x, 0, 0, 512, 340, 26); x.fillStyle = '#1d2551'; x.fill();
        var r = rng(9);
        for (var s = 0; s < 70; s++) { x.fillStyle = 'rgba(255,255,255,' + (0.35 + r() * 0.5) + ')'; x.beginPath(); x.arc(r() * 512, r() * 340, 1 + r() * 2, 0, Math.PI * 2); x.fill(); }
        var groups = [[[60, 80], [130, 60], [190, 110], [160, 170], [90, 150]], [[300, 70], [360, 120], [430, 90], [460, 170]], [[250, 230], [310, 280], [380, 250], [420, 300]]];
        groups.forEach(function (gp, gi) {
          x.strokeStyle = ['#ffc93c', '#4db5ff', '#ff6fa3'][gi]; x.lineWidth = 4; x.beginPath();
          gp.forEach(function (p, j) { if (j) x.lineTo(p[0], p[1]); else x.moveTo(p[0], p[1]); }); x.stroke();
          gp.forEach(function (p) { starPath(x, p[0], p[1], 12, 5); x.fillStyle = '#fff9ee'; x.fill(); });
        });
        var chart = labelMesh(c, 2.3);
        chart.position.set(0, 2.55, 0.14);
        cg.add(chart);
      })();

      (window.DATA && DATA.explore || []).forEach(function (d) {
        var spot = SPOT[d.id];
        if (!spot) return;
        var phi = faceAngle(spot.k), p = polar(phi, spot.r);
        var g = new THREE.Group();
        g.position.set(p.x, 0, p.z);
        scene.add(g);
        var model = new THREE.Group();
        model.rotation.y = Math.atan2(-Math.cos(phi), -Math.sin(phi));   // 面向大廳中央
        g.add(model);
        var info = models[d.id](model);
        castAll(model);
        if (info.r) solid(p.x, p.z, info.r);
        (info.solid || []).forEach(function (s) {
          var v = new THREE.Vector3(s[0], 0, s[1]).applyEuler(model.rotation);
          solid(p.x + v.x, p.z + v.z, s[2]);
        });
        var found = !!App.state.progress.explore[d.id];
        var rm = new THREE.MeshBasicMaterial({ color: C(found ? SUN : SKY) });
        var ring = mesh(ringGeo, rm, g, 0, 0.25, 0);
        ring.rotation.x = Math.PI / 2;
        var rs = Math.max(1, (info.r || 0.8) / 0.75);
        ring.scale.set(rs, rs, 1);
        var gm = new THREE.MeshBasicMaterial({ color: C(found ? SUN : SKY), transparent: true, opacity: 0.22, depthWrite: false });
        var glow = mesh(glowGeo, gm, g, 0, 0.03, 0);
        glow.scale.set(rs, 1, rs);
        // 看不見的點擊範圍：望遠鏡腳架那麼細，孩子很難點中。
        var hr = Math.max(0.8, (info.r || 0.5) + 0.3);
        var hit = mesh(new THREE.CylinderGeometry(hr, hr, info.h + 0.8, 12), hitMat, g, 0, (info.h + 0.8) / 2, 0);
        hit.visible = false;
        var label = labelMesh(exploreLabel(d, found), 0.5);
        label.position.set(0, info.h + 0.45, 0);
        g.add(label);
        var e = { kind: 'explore', id: d.id, data: d, group: g, ring: ring, ringMat: rm, glowMat: gm, label: label, found: found, x: p.x, z2: p.z, phase: explores.length * 1.3, reach: 1.9 + (info.r || 0.5) };
        g.userData.act = e;
        clickables.push(g);
        explores.push(e);
      });

      /* ───── 其他裝飾（也是障礙物） ───── */
      (function decor() {
        // 圓形沙發
        var bp = polar(faceAngle(11), 8.6), bench = new THREE.Group();
        bench.position.set(bp.x, 0, bp.z); scene.add(bench);
        mesh(cyl(1.05, 1.15, 0.45, 32), lam('#9b7bff'), bench, 0, 0.23, 0);
        var cush = mesh(tor(0.78, 0.26, 10, 32), lam('#c8b6ff'), bench, 0, 0.55, 0); cush.rotation.x = Math.PI / 2;
        mesh(cyl(0.55, 0.55, 0.2, 24), lam('#c8b6ff'), bench, 0, 0.5, 0);
        mesh(cyl(0.12, 0.12, 1.1, 10), lam(CREAM), bench, 0, 0.9, 0);
        mesh(sph(0.42, 16, 12), lam(MINT), bench, 0, 1.6, 0);
        castAll(bench); solid(bp.x, bp.z, 1.15);
        // 貨箱
        var cp = polar(faceAngle(3), 12.5), crates = new THREE.Group();
        crates.position.set(cp.x, 0, cp.z); crates.rotation.y = 0.4; scene.add(crates);
        mesh(rbox(1.1, 1.1, 1.1, 0.12), lam(SKY), crates, -0.35, 0.55, 0);
        mesh(rbox(0.8, 0.8, 0.8, 0.1), lam(CORAL), crates, 0.65, 0.4, 0.25);
        mesh(rbox(0.75, 0.75, 0.75, 0.1), lam(SUN), crates, -0.2, 1.48, 0.05).rotation.y = 0.5;
        castAll(crates); solid(cp.x, cp.z, 1.15);
        // 牆角的盆栽
        [3.5, 7.5, 10.5, 14.5, 16.5].forEach(function (kk) {
          var pp = polar(faceAngle(kk), APO - 0.9), pot = new THREE.Group();
          pot.position.set(pp.x, 0, pp.z); scene.add(pot);
          mesh(cyl(0.42, 0.32, 0.6, 20), lam(kk % 2 ? CORAL : '#9b7bff'), pot, 0, 0.3, 0);
          mesh(sph(0.5, 14, 10), lam('#5fd38d'), pot, 0, 0.95, 0);
          mesh(sph(0.34, 12, 10), lam(MINT), pot, 0.2, 1.3, 0.1);
          castAll(pot); solid(pp.x, pp.z, 0.45);
        });
      })();

      /* ───── 主角 ───── */
      var player = new THREE.Group();
      var rig = {};
      (function buildAstronaut() {
        var suitHex = (App.state.profile && App.state.profile.suit) || CORAL;
        var suit = lam(suitHex), white = lam('#fffaf0'), dark = lam('#2a3470');
        var body = new THREE.Group(); player.add(body); rig.body = body;
        var torso = mesh(sph(0.42, 24, 18), suit, body, 0, 0.86, 0); torso.scale.set(1, 1.08, 0.92);
        var belt = mesh(tor(0.395, 0.055, 8, 32), white, body, 0, 0.7, 0); belt.rotation.x = Math.PI / 2; belt.scale.set(1, 0.92, 1);
        mesh(rbox(0.3, 0.2, 0.08, 0.03), white, body, 0, 0.95, 0.37);
        mesh(sph(0.035, 8, 6), basic(MINT), body, -0.07, 0.96, 0.42);
        mesh(sph(0.035, 8, 6), basic(SUN), body, 0.03, 0.96, 0.42);
        mesh(sph(0.035, 8, 6), basic('#ff6fa3'), body, 0.1, 0.96, 0.42);
        mesh(rbox(0.52, 0.56, 0.26, 0.09), white, body, 0, 0.95, -0.4);
        function limb(len, rad, mat, end, endScale) {
          var p = new THREE.Group();
          mesh(cyl(rad, rad * 0.92, len, 12), mat, p, 0, -len / 2, 0);
          var e = mesh(sph(rad * 1.3, 12, 10), end, p, 0, -len, 0);
          if (endScale) e.scale.set(endScale[0], endScale[1], endScale[2]);
          return p;
        }
        rig.legL = limb(0.34, 0.14, suit, white, [1, 0.75, 1.3]); rig.legL.position.set(-0.17, 0.5, 0); player.add(rig.legL);
        rig.legR = limb(0.34, 0.14, suit, white, [1, 0.75, 1.3]); rig.legR.position.set(0.17, 0.5, 0); player.add(rig.legR);
        rig.armL = limb(0.3, 0.1, suit, white); rig.armL.position.set(-0.42, 1.06, 0); rig.armL.rotation.z = -0.35; body.add(rig.armL);
        rig.armR = limb(0.3, 0.1, suit, white); rig.armR.position.set(0.42, 1.06, 0); rig.armR.rotation.z = 0.35; body.add(rig.armR);
        var head = new THREE.Group(); head.position.y = 1.55; body.add(head); rig.head = head;
        mesh(sph(0.42, 28, 20), white, head);
        mesh(new THREE.SphereGeometry(0.43, 28, 16, Math.PI / 2 - 0.95, 1.9, Math.PI / 2 - 0.62, 1.15), std('#1d2551', 0.2, 0.35), head);
        var hl = mesh(sph(0.07, 10, 8), basic('#ffffff', { op: 0.85 }), head, 0.17, 0.13, 0.38); hl.scale.set(1.3, 0.7, 0.4);
        [-1, 1].forEach(function (s) { mesh(cyl(0.13, 0.13, 0.1, 16), suit, head, s * 0.41, 0, 0).rotation.z = Math.PI / 2; });
        mesh(cyl(0.02, 0.02, 0.24, 6), dark, head, 0.16, 0.48, -0.05).rotation.z = -0.3;
        rig.tip = mesh(sph(0.065, 10, 8), basic(CORAL), head, 0.2, 0.6, -0.05);
        castAll(player);
        var sg = new THREE.CircleGeometry(0.55, 24); sg.rotateX(-Math.PI / 2);
        rig.shadow = mesh(sg, basic('#141a3a', { op: 0.22 }), scene, 0, 0.03, 0);
        scene.add(player);
      })();

      // 點地板的目標記號
      var marker = (function () {
        var g = new THREE.RingGeometry(0.28, 0.42, 32); g.rotateX(-Math.PI / 2);
        var m = mesh(g, basic(SUN, { op: 0.9 }), scene, 0, 0.04, 0);
        m.visible = false;
        return m;
      })();

      /* ───── 起點 ───── */
      var pos = new THREE.Vector3(), heading = 0, returned = false;
      (function spawn() {
        var from = lastRoute && lastRoute.name === 'zone' ? lastRoute.params.id : null;
        var d = from && doors.filter(function (x) { return x.id === from; })[0];
        if (d) {
          // 從艙回來：站在那扇門前，面向大廳。
          var p = polar(d.phi, APO - 3.0);
          pos.set(p.x, 0, p.z);
          heading = Math.atan2(-Math.cos(d.phi), -Math.sin(d.phi));
          d.amount = 1;
          returned = true;
        } else {
          // 平常：站在中央圓環上，面向「下一站」的艙門。
          var next = doors.filter(function (x) { return x.open && !x.done; })[0] || doors[0];
          var a = next ? next.phi : -Math.PI / 2;
          var p2 = polar(a, 6.6);
          pos.set(p2.x, 0, p2.z);
          heading = Math.atan2(Math.cos(a), Math.sin(a));
        }
        collide(pos);
      })();
      var vel = new THREE.Vector3();
      var camOff = new THREE.Vector3(-Math.sin(heading) * CAM_DIST, 0, -Math.cos(heading) * CAM_DIST);
      // 從艙回來時背後就是牆，鏡頭斜放在側後方，才看得到主角、艙門和大廳。
      if (returned) camOff.applyAxisAngle(new THREE.Vector3(0, 1, 0), 1.0);
      var camPos = new THREE.Vector3(), look = new THREE.Vector3(), camFirst = true;

      /* ───── HUD ───── */
      var exploreTotal = (window.DATA && DATA.explore || []).length;
      function foundCount() {
        return (window.DATA && DATA.explore || []).filter(function (d) { return App.state.progress.explore[d.id]; }).length;
      }
      var countText = el('span', { text: '探索點 ' + foundCount() + '/' + exploreTotal });
      var hud = el('div', { class: 'wd-hud' },
        el('div', { class: 'wd-tl' },
          ui.button({ label: '任務中心', icon: 'list', kind: 'soft', onClick: function () { App.go('command'); } })),
        el('div', { class: 'wd-tr' },
          el('span', { class: 'wd-me' },
            el('span', { class: 'wd-me__avatar', style: { '--suit': App.state.profile.suit || CORAL } }, ui.icon('astronaut', 22)),
            el('span', { class: 'wd-me__nick', text: App.state.profile.nick || '' })),
          el('span', { class: 'wd-count', title: '大廳裡藏著的探索點' }, ui.icon('star', 18), countText)),
        el('div', { class: 'wd-keys', attrs: { 'aria-hidden': 'true' } },
          el('div', { class: 'wd-keys__row' }, ui.keys(['W', 'A', 'S', 'D']), el('span', { text: '走動' })),
          el('div', { class: 'wd-keys__row' }, ui.keys(['E']), el('span', { text: '進入、查看' })),
          el('div', { class: 'wd-keys__row wd-keys__mouse' }, ui.icon('mouse', 18), el('span', { text: '點地板走過去' }))));
      var hint = el('div', { class: 'wd-hint sheet', attrs: { 'aria-live': 'polite' }, hidden: true });
      hud.appendChild(hint);
      root.appendChild(hud);

      var current = null;   // 現在靠近的東西
      function showHint(t) {
        if (t === current) return;
        current = t;
        hint.textContent = '';
        if (!t) { hint.hidden = true; return; }
        var color, iconName, name, text, btn = null, badge = null;
        if (t.kind === 'door') {
          color = t.open ? t.z.color : '#c9ccdc'; iconName = t.open ? t.z.icon : 'lock';
          name = t.z.name; text = t.open ? t.z.tagline : DATA.copy.locked;
          if (t.open) btn = '按 E 進入';
          if (t.done) badge = ui.badge('完成', 'good');
        } else if (t.kind === 'console') {
          color = CORAL; iconName = 'list'; name = '任務中心'; text = '看看任務、作品和太空護照'; btn = '按 E 打開';
        } else {
          color = t.found ? SUN : SKY; iconName = t.data.icon || 'sparkle'; name = t.data.title;
          text = t.found ? '你來過這裡了，可以再看一次' : '這裡好像有什麼東西'; btn = '按 E 看看';
          if (t.found) badge = ui.badge('找到了', 'good');
        }
        hint.style.setProperty('--zone', color);
        hint.appendChild(el('span', { class: 'wd-hint__icon' }, ui.icon(iconName, 26)));
        hint.appendChild(el('p', { class: 'wd-hint__text' },
          el('strong', { text: name }), el('span', { text: '：' + text }), badge ? ' ' : null, badge));
        if (btn) hint.appendChild(ui.button({ label: btn, kind: 'primary', onClick: function () { act(t); } }));
        hint.hidden = false;
      }

      /* ───── 動作 ───── */
      var modalOpen = false;
      var keys = {};
      function act(t) {
        if (!alive || !t) return;
        if (t.kind === 'door') {
          if (!t.open) { ui.toast(DATA.copy.locked, { kind: 'think', icon: 'lock' }); return; }
          App.go('zone:' + t.id);
        } else if (t.kind === 'console') {
          App.go('command');
        } else if (t.kind === 'explore') {
          openExplore(t);
        }
      }
      function openExplore(e) {
        keys = {};
        walkTo = null; marker.visible = false;
        var first = !App.state.progress.explore[e.id];
        App.state.progress.explore[e.id] = Date.now();
        App.save();
        modalOpen = true;
        ui.modal({
          title: e.data.title, icon: e.data.icon, body: e.data.text,
          actions: [{ label: '好' }],
          onClose: function () { modalOpen = false; }
        });
        if (first) {
          e.found = true;
          e.ringMat.color.copy(C(SUN));
          e.glowMat.color.copy(C(SUN));
          var old = e.label.material.map;
          e.label.material.map = texFrom(exploreLabel(e.data, true));
          e.label.material.needsUpdate = true;
          if (old) old.dispose();
          var n = foundCount();
          countText.textContent = '探索點 ' + n + '/' + exploreTotal;
          if (current === e) { current = null; showHint(e); }
          ui.sfx('good');
          if (n >= exploreTotal) ui.toast('太空站的探索點全部找到了', { kind: 'good', icon: 'star', ms: 3600 });
        }
      }

      /* ───── 鍵盤 ───── */
      var MOVE = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' };
      function typing() {
        var a = document.activeElement;
        if (!a) return false;
        var tag = a.tagName;
        return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || a.isContentEditable;
      }
      function dialogOpen() { return modalOpen || !!document.querySelector('.modal-back'); }
      function onKeyDown(e) {
        if (!alive || e.ctrlKey || e.metaKey || e.altKey) return;
        if (typing() || dialogOpen()) return;
        var m = MOVE[e.code];
        if (m) {
          keys[m] = true;
          walkTo = null; marker.visible = false;
          var a = document.activeElement;
          if (!a || a === document.body || a === canvas) e.preventDefault();
          return;
        }
        if (e.code === 'KeyE' && !e.repeat) {
          // E 只在畫面本身有焦點時作用，避免焦點在按鈕或輸入框時誤觸。
          var f = document.activeElement;
          if (f && f !== document.body && f !== canvas && f !== document.documentElement) return;
          if (current) { e.preventDefault(); act(current); }
        }
      }
      function onKeyUp(e) {
        var m = MOVE[e.code];
        if (m) keys[m] = false;
      }
      function onBlur() { keys = {}; }
      document.addEventListener('keydown', onKeyDown);
      document.addEventListener('keyup', onKeyUp);
      window.addEventListener('blur', onBlur);
      offs.push(function () {
        document.removeEventListener('keydown', onKeyDown);
        document.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('blur', onBlur);
      });

      /* ───── 滑鼠：點東西＝動作，點地板＝走過去，拖曳＝轉鏡頭 ───── */
      var raycaster = new THREE.Raycaster();
      var ndc = new THREE.Vector2();
      var floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      var hitPoint = new THREE.Vector3();
      var walkTo = null, walkBest = 0, walkStall = 0;
      var drag = null;
      function setNdc(e) {
        var r = canvas.getBoundingClientRect();
        ndc.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
        raycaster.setFromCamera(ndc, camera);
      }
      function pick() {
        var hits = raycaster.intersectObjects(clickables, true);
        for (var i = 0; i < hits.length; i++) {
          var o = hits[i].object;
          while (o && !o.userData.act) o = o.parent;
          if (o) return o.userData.act;
        }
        return null;
      }
      function onDown(e) {
        if (e.button !== 0 && e.button !== 2) return;
        drag = { x: e.clientX, y: e.clientY, moved: false, id: e.pointerId, button: e.button };
        try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 不支援就算了 */ }
      }
      var lastHover = 0;
      function onMove(e) {
        if (drag && drag.id === e.pointerId) {
          var dx = e.clientX - drag.x;
          if (!drag.moved && (Math.abs(dx) > 6 || Math.abs(e.clientY - drag.y) > 6)) drag.moved = true;
          if (drag.moved) {
            camOff.applyAxisAngle(new THREE.Vector3(0, 1, 0), -dx * 0.008);
            drag.x = e.clientX; drag.y = e.clientY;
            canvas.style.cursor = 'grabbing';
          }
          return;
        }
        var now = performance.now();
        if (now - lastHover < 70) return;
        lastHover = now;
        setNdc(e);
        canvas.style.cursor = pick() ? 'pointer' : 'default';
      }
      function onUp(e) {
        if (!drag || drag.id !== e.pointerId) return;
        var wasDrag = drag.moved, button = drag.button;
        drag = null;
        canvas.style.cursor = 'default';
        if (wasDrag || button !== 0 || dialogOpen()) return;
        setNdc(e);
        var t = pick();
        if (t) { act(t); return; }
        if (raycaster.ray.intersectPlane(floorPlane, hitPoint) && hitPoint.length() < 30) {
          walkTo = hitPoint.clone();
          keepInside(walkTo, APO - PR - 0.2);
          walkBest = Infinity; walkStall = 0;
          marker.position.set(walkTo.x, 0.04, walkTo.z);
          marker.visible = true;
        }
      }
      function onCancel() { drag = null; }
      function onContext(e) { e.preventDefault(); }
      canvas.addEventListener('pointerdown', onDown);
      canvas.addEventListener('pointermove', onMove);
      canvas.addEventListener('pointerup', onUp);
      canvas.addEventListener('pointercancel', onCancel);
      canvas.addEventListener('contextmenu', onContext);
      offs.push(function () {
        canvas.removeEventListener('pointerdown', onDown);
        canvas.removeEventListener('pointermove', onMove);
        canvas.removeEventListener('pointerup', onUp);
        canvas.removeEventListener('pointercancel', onCancel);
        canvas.removeEventListener('contextmenu', onContext);
      });

      /* ───── 每一格 ───── */
      var walkPhase = 0, tmp = new THREE.Vector3(), want = new THREE.Vector3();
      var UP = new THREE.Vector3(0, 1, 0);
      function angleLerp(a, b, t) {
        var d = b - a;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        return a + d * t;
      }
      function nearest() {
        var best = null, bestScore = 1;
        var px = pos.x, pz = pos.z;
        doors.forEach(function (d) {
          var s = Math.hypot(px - d.x, pz - d.z2) / NEAR;
          d.near = s < 1;
          if (s < bestScore) { bestScore = s; best = d; }
        });
        var cs = (Math.hypot(px, pz) - CONSOLE_R) / 1.6;
        if (cs < bestScore) { bestScore = cs; best = consoleTarget; }
        explores.forEach(function (e) {
          var s = Math.hypot(px - e.x, pz - e.z2) / e.reach;
          if (s < bestScore) { bestScore = s; best = e; }
        });
        return best;
      }

      st.onFrame(function (dt, t) {
        var calm = App.reduceMotion();
        // 鏡頭的前方（地面上）：用真正的鏡頭位置；鏡頭貼著牆、離主角太近時改用牽繩方向。
        var fx = pos.x - camera.position.x, fz = pos.z - camera.position.z, fl = Math.hypot(fx, fz);
        if (camFirst || fl < 1.5) { fx = -camOff.x; fz = -camOff.z; fl = Math.hypot(fx, fz) || 1; }
        fx /= fl; fz /= fl;
        var rx = -fz, rz = fx;   // 鏡頭的右手邊
        var ix = 0, iz = 0;
        if (!dialogOpen()) {
          if (keys.f) { ix += fx; iz += fz; }
          if (keys.b) { ix -= fx; iz -= fz; }
          if (keys.r) { ix += rx; iz += rz; }
          if (keys.l) { ix -= rx; iz -= rz; }
        }
        var il = Math.hypot(ix, iz);
        if (il > 0) { ix /= il; iz /= il; }
        else if (walkTo) {
          var wx = walkTo.x - pos.x, wz = walkTo.z - pos.z, wl = Math.hypot(wx, wz);
          if (wl < 0.2) { walkTo = null; marker.visible = false; }
          else {
            ix = wx / wl; iz = wz / wl;
            if (wl < walkBest - 0.02) { walkBest = wl; walkStall = 0; }
            else if ((walkStall += dt) > 0.45) { walkTo = null; marker.visible = false; }   // 被擋住就停下來
            if (wl < 1) { ix *= Math.max(0.35, wl); iz *= Math.max(0.35, wl); }
          }
        }
        var k = 1 - Math.exp(-dt * 12);
        vel.x += (ix * SPEED - vel.x) * k;
        vel.z += (iz * SPEED - vel.z) * k;
        var px0 = pos.x, pz0 = pos.z;
        pos.x += vel.x * dt; pos.z += vel.z * dt;
        collide(pos);
        // 牽繩：主角走開時，虛擬鏡頭留在原地被拉著走（所以側走時鏡頭會慢慢繞過去）。
        camOff.x -= pos.x - px0; camOff.z -= pos.z - pz0;
        var speed = Math.hypot(vel.x, vel.z);
        if (speed > 0.3) heading = angleLerp(heading, Math.atan2(vel.x, vel.z), 1 - Math.exp(-dt * 12));
        player.position.copy(pos);
        player.rotation.y = heading;
        rig.shadow.position.set(pos.x, 0.03, pos.z);

        // 走路擺動（減少動態時不擺）
        var sw = Math.min(1, speed / SPEED);
        if (!calm) {
          walkPhase += dt * (4 + speed * 1.6);
          var s = Math.sin(walkPhase) * 0.65 * sw;
          rig.legL.rotation.x = s; rig.legR.rotation.x = -s;
          rig.armL.rotation.x = -s * 0.8; rig.armR.rotation.x = s * 0.8;
          rig.body.position.y = Math.abs(Math.cos(walkPhase)) * 0.06 * sw + Math.sin(t * 2) * 0.012 * (1 - sw);
          rig.body.rotation.z = Math.sin(walkPhase) * 0.05 * sw;
          rig.head.rotation.y = Math.sin(t * 0.7) * 0.12 * (1 - sw);
        } else {
          rig.legL.rotation.x = rig.legR.rotation.x = rig.armL.rotation.x = rig.armR.rotation.x = 0;
          rig.body.position.y = 0; rig.body.rotation.z = 0; rig.head.rotation.y = 0;
        }

        // 跟隨鏡頭：像牽著繩子，保持距離，從主角後上方看
        camOff.y = 0;
        var ol = camOff.length() || 1;
        camOff.multiplyScalar(CAM_DIST / ol);
        want.set(pos.x + camOff.x, CAM_H, pos.z + camOff.z);
        // 虛擬鏡頭可以在牆外；真正的鏡頭被擋在牆內（不回寫 camOff，否則貼牆時方向會越轉越偏）。
        pullInside(want, APO - 0.6);
        var hd = Math.hypot(want.x - pos.x, want.z - pos.z), short = CAM_DIST - hd;
        // 鏡頭經過控制台上方時抬高，才不會被全像投影和標籤擋住。
        var wr = Math.hypot(want.x, want.z);
        // 貼牆時鏡頭離主角近，就跟著放低，變成越過肩膀往大廳看，而不是從正上方往下看。
        want.y = Math.max(2.7, CAM_H * hd / CAM_DIST + 0.9 * (short / CAM_DIST)) + Math.max(0, 3.8 - wr) / 3.8 * 2.4;
        if (!calm && speed > 0.5) want.y += Math.sin(walkPhase * 2) * 0.035 * sw;
        var ahead = 1.6 + Math.max(0, short) * 0.3;
        tmp.set(pos.x - camOff.x / CAM_DIST * ahead, 1.3, pos.z - camOff.z / CAM_DIST * ahead);
        if (camFirst) { camPos.copy(want); look.copy(tmp); camFirst = false; }
        else {
          var ck = 1 - Math.exp(-dt * 6);
          camPos.lerp(want, ck);
          look.lerp(tmp, 1 - Math.exp(-dt * 8));
        }
        camera.position.copy(camPos);
        camera.lookAt(look);

        // 靠近的東西
        if (!dialogOpen()) showHint(nearest());
        else nearest();

        // 門
        doors.forEach(function (d) {
          var target = d.open && d.near ? 1 : 0;
          if (calm) d.amount = target;
          else d.amount += (target - d.amount) * (1 - Math.exp(-dt * 7));
          var off = DOOR.w / 4 + 0.005 + d.amount * (DOOR.w / 2 + 0.05);
          d.halves[0].position.x = -off; d.halves[1].position.x = off;
          if (d.star) {
            d.star.rotation.y = calm ? 0 : t * 1.6;
            d.star.position.y = DOOR.h + 0.02 + (calm ? 0 : Math.sin(t * 2 + d.phi) * 0.05);
          }
        });
        // 探索點的發光圈輕輕上下浮動
        explores.forEach(function (e) {
          e.ring.position.y = calm ? 0.25 : 0.22 + Math.sin(t * 1.8 + e.phase) * 0.12;
          faceCam(e.label, e.x, e.z2);
        });
        faceCam(holo.label, 0, 0);
        holo.label.visible = Math.hypot(camera.position.x, camera.position.z) > 4.5;   // 鏡頭在正上方時藏起來，不擋畫面
        if (!calm) {
          holo.ball.rotation.y = t * 0.6;
          holo.wire.rotation.y = -t * 0.3;
          holo.ring.rotation.z = t * 0.8;
          space.planet.rotation.y = t * 0.02;
          space.moon.position.set(Math.cos(t * 0.05) * 58, 20, Math.sin(t * 0.05) * 58);
        }
        if (marker.visible) {
          var ms = calm ? 1 : 1 + Math.sin(t * 6) * 0.12;
          marker.scale.set(ms, 1, ms);
        }
      });
      function faceCam(o, x, z) {
        o.rotation.y = Math.atan2(camera.position.x - x, camera.position.z - z);
      }

      window.__wd = { pos: pos, camOff: camOff, cam: camera };
      st.start();

      return function cleanup() {
        alive = false;
        offs.forEach(function (f) { f(); });
        offs.length = 0;
        keys = {};
      };
    }
  });
})();
