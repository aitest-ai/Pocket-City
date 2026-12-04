// China Television HQ (中國電視大廈), Nangang. Opened 2 Feb 1987 (zh.wikipedia 中國電視公司).
// Footprint: OpenStreetMap way 75507695. Elevations, glass crown and mast: traced from Wikimedia Commons
// photographs of the street front (see work/sources.md). Sides and back are not in any photo used and are
// drawn plainly (illustrative).

let CTV_FRONT = [0, 1];                        // outward normal of the street front, set in build()

// Paint the CTV walls with their own elevation; every other facade goes to the kit's painter unchanged.
// (All engine blocks are concatenated into one script, so the kit's function declaration already exists here.)
const __kitElevation = paintSingaporeElevation;
paintSingaporeElevation = function (g, id) {
  const F = facades[id];
  if (!F || !F.st || F.st.facade !== 'ctv') return __kitElevation(g, id);
  return paintCTV(g, F);
};

function paintCTV(g, F) {
  const { start, along, n, len: L, z, h } = F, H = h - z;
  if (L < .3 || H < .4 || UPX > 1.1) return;
  const X = Dv(...along, 0), Y = Dv(0, 0, -1), p = P(...start, h);
  g.save(); g.transform(...X, ...Y, ...p); g.beginPath(); g.rect(0, 0, L, H); g.clip();
  const sunny = n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2] > .14;
  const shade = c => nightCol(sunny ? c : mix(c, '#8e839a', .19));
  const box = (x, y, w, d, c) => { g.fillStyle = c; g.fillRect(x, y, w, d) };
  // elevations run right-to-left as seen from outside: a box from u (viewer's left) of width w sits at x = L - u - w
  const B = (u, y, w, d, c) => box(L - u - w, y, w, d, c);
  const night = !!SEASON.night;
  const coping = shade('#8d4d40'), dark = shade('#4a2620'), mull = shade('#4f3b35');
  const pale = night ? '#ffe7a8' : shade('#c3d0d3'), amber = night ? '#ffd98a' : shade('#8c8a7a');
  const front = n[0] * CTV_FRONT[0] + n[1] * CTV_FRONT[1] > .85 && L > 20;

  function ribbon(u0, u1, y0, d) {              // a continuous band of windows with thin mullions
    B(u0 - .12, y0 - .12, u1 - u0 + .24, d + .24, mull); B(u0, y0, u1 - u0, d, pale);
    for (let u = u0 + 1.25; u < u1 - .2; u += 1.25) B(u, y0, .07, d, mull);
  }

  box(0, 0, L, .55, coping);                     // coping
  box(0, H - 2.4, L, 2.4, dark);                 // ground floor in the shade behind the fence
  if (!front) {
    if (L < 6) ribbon(.2, L - .2, 2.0, 1.3);    // the rounded corner: the front ribbon runs round it (photos)
    else {                                       // sides and back: blank studio walls with a stair-core window strip
      for (let u = L / 2; u < L - 3; u += 30) {
        B(u - .7, 1.6, 1.4, H - 4.2, mull);
        for (let y = 1.8; y < H - 2.8; y += 2.1) B(u - .55, y, 1.1, 1.5, pale);
      }
    }
    g.restore(); return;
  }
  // street front, from the photographs: top ribbon, a ledge, a two-storey glass curtain, signs
  ribbon(1.0, L * .86, 2.0, 1.4);
  B(0, H * .52, L * .86, .28, shade('#9a5a4b')); B(0, H * .52 + .28, L * .86, .22, dark);   // projecting ledge
  const g0 = L * .33, g1 = L * .80, gy0 = H * .57, gy1 = H - 2.6;
  B(g0 - .15, gy0 - .15, g1 - g0 + .3, gy1 - gy0 + .3, mull); B(g0, gy0, g1 - g0, gy1 - gy0, amber);
  for (let u = g0 + 1.6; u < g1 - .2; u += 1.6) B(u, gy0, .07, gy1 - gy0, mull);
  for (let y = gy0 + 2.8; y < gy1 - .2; y += 2.8) B(g0, y, g1 - g0, .07, mull);
  if (UPX < .6) {
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = shade('#f4efe6'); g.font = 'bold 1.9px Arial, sans-serif';
    wallText(g, 'viva TV', L - L * .2, H * .40, L * .2);                // OSM: VIVA TV studio in this building
    g.fillStyle = night ? '#f6c445' : shade('#d8ad45');                  // gold vertical name (photo)
    g.font = '1.45px "BiauKai","DFKai-SB","KaiTi","STKaiti","Noto Serif TC","WenQuanYi Zen Hei",serif';
    [...'中國電視公司'].forEach((ch, i) => wallText(g, ch, L - L * .935, 4.4 + i * 1.6, 1.6));
  }
  g.restore();
}

const LANDMARKS = [
  {
    name: 'China Television HQ',
    ids: ['w75507695'],
    build() {
      const b = findBuilding('w75507695'), ring = b.ring, o = b.obb;
      const a = o.ax, q = [-a[1], a[0]];                   // a: long axis (front at the -a end); q: across, +q = viewer's left
      CTV_FRONT = [-a[0], -a[1]];
      const H = 20;                                          // 5 storeys (OSM building:levels=5) x 4 m
      const at = (s, t) => [o.c[0] + a[0] * s + q[0] * t, o.c[1] + a[1] * s + q[1] * t];
      const box = (s0, s1, t0, t1) => ccw([at(s0, t0), at(s1, t0), at(s1, t1), at(s0, t1)]);
      // crown: glass storey set back from the front, spanning roughly the middle half of the front (photo)
      const s0 = -o.L / 2 + 6, crown = box(s0, s0 + 34, -o.W * .28, o.W * .20);
      const small = box(s0 + 2, s0 + 14, -o.W * .38, -o.W * .29);    // the lower glass box beside it
      const body = block(ring, 0, H, { facade: 'ctv', wall: ['#5f271f'], flatRoof: '#b9b1a6' });
      const glassSt = { facade: 'glass', wall: ['#b7c6cb'], glass: ['#b9c9ce', '#aebfc5', '#c5d2d5'],
                        frame: '#d9dcdc', flatRoof: '#a8bdc3' };
      const top = block(crown, H, H + 6, glassSt), low = block(small, H, H + 3.2, glassSt);
      const m = at(s0 + 8, -o.W * .10), mz = H + 6;
      return obj(ring, H + 12, () => {
        let mast = '';                                       // white lattice mast with dishes (photo)
        const leg = (dx, dy) => stick([m[0] + dx * 1.2, m[1] + dy * 1.2, mz], [m[0] + dx * .35, m[1] + dy * .35, mz + 5.2], .09, '#eef0f0');
        mast += leg(1, 1) + leg(-1, 1) + leg(1, -1) + leg(-1, -1);
        for (const k of [1.6, 3.2, 4.6]) {
          const r = 1.2 - (1.2 - .35) * k / 5.2;
          mast += edge([m[0] - r, m[1] - r, mz + k], [m[0] + r, m[1] - r, mz + k], '#d9dcdc', .06)
                + edge([m[0] - r, m[1] + r, mz + k], [m[0] + r, m[1] + r, mz + k], '#d9dcdc', .06);
        }
        mast += ball([m[0] + .5, m[1], mz + 3.6], .45, soft('#f1f2f0')) + ball([m[0] - .4, m[1] + .3, mz + 2.4], .38, soft('#f1f2f0'));
        const c2 = r => [r.reduce((t, p) => t + p[0], 0) / r.length, r.reduce((t, p) => t + p[1], 0) / r.length, H];
        const ups = [{ c: c2(crown), svg: top.draw() + mast }, { c: c2(small), svg: low.draw() }]
          .sort((u, v) => depthOf(u.c) - depthOf(v.c));
        return body.draw() + ups.map(u => u.svg).join('');
      });
    }
  },
  {
    // 法皇商務飯店 (King of France Palace Hotel): white neo-classical front with a green glass dome on the street
    // corner beside CTV (Commons photos 20061223, 20171210). OSM: building:levels=5.
    name: 'King of France Palace Hotel',
    ids: ['w503782260'],
    build() {
      const b = findBuilding('w503782260'), ring = b.ring, H = 5 * 3.5;
      const body = block(ring, 0, H, { facade: 'civic', wall: ['#f1ede4'], trim: '#ffffff', floor: 3.5, bay: 3.2,
                                       glass: ['#9fb3b8', '#aec0c3'], flatRoof: '#d9d4ca', parapet: 1.0 });
      const c = [-18.6, 94.0], R = 3.0, n = 18;
      const ring3 = (r, z) => Array.from({ length: n }, (_, i) => [c[0] + r * Math.cos(i * 2 * Math.PI / n), c[1] + r * Math.sin(i * 2 * Math.PI / n), z]);
      return obj(ring, H + 9, () => {
        let s = body.draw();
        s += loft(ring3(R, H), ring3(R, H + 2.4), nr => tone(nr, soft('#f4f0e7')));          // drum
        s += shape(ring3(R + .25, H + 2.4), '#ffffff', .5);                                   // cornice
        const zd = H + 2.4;
        for (let k = 0; k < 6; k++) {                                                       // dome in six courses
          const a0 = k * Math.PI / 12, a1 = (k + 1) * Math.PI / 12;
          s += loft(ring3(R * Math.cos(a0), zd + R * Math.sin(a0)), ring3(Math.max(.05, R * Math.cos(a1)), zd + R * Math.sin(a1)),
                    nr => tone(nr, soft('#5f9e92')));
        }
        s += stick([c[0], c[1], zd + R], [c[0], c[1], zd + R + 1.6], .08, '#e9e4d6') + ball([c[0], c[1], zd + R + 1.7], .22, soft('#e9e4d6'));
        return s;
      });
    }
  }
];
