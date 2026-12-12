/* engine/analyze.js — 擁有者：engine
 * 分析器：用主角真實的跳躍高度與距離，搜尋關卡裡走得到的地方，回饋 good/think/tip。
 * 語氣是提示，不是考試。不說「錯」，只說「可能」「想一想」。 */
(function () {
  'use strict';
  var Engine = window.Engine = window.Engine || {};

  function physicsParams(game) {
    var g = game.settings.gravity, v = game.hero.jump, sp = game.hero.speed;
    var h = v * v / (2 * g);
    var air = 2 * v / g;
    return {
      jumpHeight: Math.round(h * 100) / 100,
      jumpDistance: Math.round(sp * air * 0.85 * 100) / 100,   // 留一點餘裕：孩子不會每次都跳得完美
      springHeight: Math.round(15 * 15 / (2 * g) * 100) / 100,
      springDistance: Math.round(sp * (30 / g) * 0.85 * 100) / 100
    };
  }

  // 程式在不同模式下要檢查的東西
  function programItems(game, items) {
    var s = game.settings;
    var prog = game.program ? Engine.compile(game.program) : { scripts: [], orphans: 0, count: 0 };
    if (s.controls === 'blocks') {
      var hold = prog.scripts.filter(function (x) { return (x.event === 'hold' || x.event === 'press') && x.body.length; });
      var dirs = {};
      (function walk(list) { list.forEach(function (st) { if (st.op === 'move') dirs[st.dir] = 1; if (st.body) walk(st.body); if (st.els) walk(st.els); }); })(
        [].concat.apply([], hold.map(function (h) { return h.body; })));
      var jumps = JSON.stringify(hold.map(function (h) { return h.body; })).indexOf('"op":"jump"') >= 0;
      if (!hold.length) items.push({ kind: 'think', id: 'no-move', text: '主角還不會動。用「當按住 → 鍵」接上「往右走」試試看。' });
      else {
        var n = Object.keys(dirs).length;
        if (n >= 4) items.push({ kind: 'good', id: 'four-dirs', text: '主角四個方向都能走了。' });
        else items.push({ kind: 'tip', id: 'dirs', text: '主角現在能往 ' + n + ' 個方向走。要不要把四個方向都做出來？' });
        if (!jumps) items.push({ kind: 'tip', id: 'no-jump', text: '主角還不會跳。用「當按一下 空白鍵」加上「跳起來」。' });
      }
    }
    if (s.rules === 'blocks') {
      var text = JSON.stringify(prog.scripts);
      Object.keys(game.kinds).forEach(function (k) { if (game.kinds[k].program) text += JSON.stringify(Engine.compile(game.kinds[k].program).scripts); });
      if (text.indexOf('"op":"win"') < 0) items.push({ kind: 'think', id: 'no-win', text: '規則裡還沒有「過關」積木，這樣遊戲永遠贏不了。' });
      else items.push({ kind: 'good', id: 'has-win', text: '遊戲有過關的方法了。' });
      if (Engine.game.gems(game) && !prog.scripts.some(function (x) { return x.event === 'touch' && x.thing === 'gem'; })) {
        items.push({ kind: 'think', id: 'gem-rule', text: '關卡裡有寶物，但還沒有「當主角碰到寶物」的規則，碰到寶物不會有反應。' });
      }
    }
    if (prog.orphans) items.push({ kind: 'tip', id: 'orphans', text: '有 ' + prog.orphans + ' 塊積木沒有接在「當…」積木下面，它們不會執行。' });
  }

  function analyze(game) {
    var items = [];
    var grid = Engine.level.decode(game);
    var P = physicsParams(game);
    var B = Engine.game.BLOCKS;
    var W = grid.W, H = grid.H, D = grid.D;
    var params = { jumpHeight: P.jumpHeight, jumpDistance: P.jumpDistance, gemsTotal: 0, gemsReachable: 0, reachGoal: null, pathLength: 0, blocks: grid.count(), reachableCells: 0 };

    function hazardBelow(x, y, z) { var b = B[grid.get(x, y - 1, z)]; return !!(b && b.hazard); }
    function standable(x, y, z) {
      return y >= 1 && y < H && grid.inside(x, y, z) && !grid.solid(x, y, z) && !grid.solid(x, y + 1, z) && grid.solid(x, y - 1, z) && !hazardBelow(x, y, z);
    }
    function key(x, y, z) { return (y * D + z) * W + x; }

    if (params.blocks < 10) items.push({ kind: 'think', id: 'empty', text: '關卡裡的方塊很少，先蓋一塊地讓主角站著。' });
    if (P.jumpHeight < 1) items.push({ kind: 'think', id: 'weak-jump', text: '現在的跳躍力跳不上一格高的方塊。把跳躍力調大一點。' });

    // 起點：往下找地面（跟執行期一樣）
    var sp = game.level.spawn.slice();
    while (sp[1] < H && grid.solid(sp[0], sp[1], sp[2])) sp[1]++;
    var start = null;
    for (var y = sp[1]; y >= 1; y--) if (standable(sp[0], y, sp[2])) { start = [sp[0], y, sp[2]]; break; }
    if (!start) {
      items.push({ kind: 'think', id: 'no-ground', text: '起點底下沒有可以站的地板，主角一開始就會掉下去。' });
    }

    var springs = {};
    game.level.things.forEach(function (t) { if (t.type === 'spring') springs[key(t.pos[0], t.pos[1], t.pos[2])] = 1; });

    // 廣度優先搜尋：從起點出發，能走到、跳到、掉到的站立點
    var dist = new Int32Array(W * H * D).fill(-1);
    var queue = [];
    if (start) { dist[key(start[0], start[1], start[2])] = 0; queue.push(start); }
    var qi = 0;
    while (qi < queue.length) {
      var c = queue[qi++];
      var cd = dist[key(c[0], c[1], c[2])];
      var onSpring = springs[key(c[0], c[1], c[2])];
      var up = Math.floor(onSpring ? P.springHeight : P.jumpHeight + 0.0);
      var reach = onSpring ? P.springDistance : P.jumpDistance;
      var R = Math.ceil(reach) + 1;
      for (var dz = -R; dz <= R; dz++) for (var dx = -R; dx <= R; dx++) {
        if (!dx && !dz) continue;
        var hd = Math.hypot(dx, dz);
        var nx = c[0] + dx, nz = c[2] + dz;
        if (nx < 0 || nz < 0 || nx >= W || nz >= D) continue;
        for (var ny = Math.min(H - 1, c[1] + up); ny >= 1; ny--) {
          if (!standable(nx, ny, nz)) continue;
          var drop = c[1] - ny;
          // 往下掉時在空中比較久，可以飛比較遠
          var maxH = hd <= 1.5 ? 99 : reach + Math.max(0, drop) * 0.6;
          if (hd > maxH + 0.01 && hd > 1.5) continue;
          if (hd > 1.5 && hd > reach + Math.max(0, drop) * 0.6) continue;
          var k = key(nx, ny, nz);
          if (dist[k] >= 0) continue;
          dist[k] = cd + 1;
          queue.push([nx, ny, nz]);
        }
      }
    }
    params.reachableCells = queue.length;

    function thingReachable(t) {
      var tx = t.pos[0], ty = t.pos[1], tz = t.pos[2];
      var best = -1;
      for (var i = 0; i < queue.length; i++) {
        var q = queue[i];
        if (Math.abs(q[0] - tx) > 1 || Math.abs(q[2] - tz) > 1) continue;
        var dy = ty - q[1];
        if (dy < -1 || dy >= 1.4 + P.jumpHeight) continue;
        var d = dist[key(q[0], q[1], q[2])];
        if (best < 0 || d < best) best = d;
      }
      return best;
    }

    var gems = game.level.things.filter(function (t) { return t.type === 'gem'; });
    var goal = Engine.game.goal(game);
    params.gemsTotal = gems.length;
    gems.forEach(function (g) { if (thingReachable(g) >= 0) params.gemsReachable++; });
    var winBy = game.settings.win;

    if (goal) {
      var gd = thingReachable(goal);
      params.reachGoal = gd >= 0;
      params.pathLength = gd;
      if (gd >= 0) {
        items.push({ kind: 'good', id: 'goal-ok', text: '終點到得了，從起點大約要 ' + gd + ' 步。' });
        if (gd < 5) items.push({ kind: 'tip', id: 'goal-near', text: '終點離起點很近。讓路線長一點、多一點挑戰，會更好玩。' });
      } else if (start) {
        items.push({ kind: 'think', id: 'goal-far', text: '終點好像到不了。主角一次最高跳 ' + P.jumpHeight.toFixed(1) + ' 格、最遠跳 ' + P.jumpDistance.toFixed(1) + ' 格，看看路上哪裡太高或太遠，或是放一個彈簧。' });
      }
    } else if (winBy === 'goal') {
      items.push({ kind: 'think', id: 'no-goal', text: '這個遊戲要走到終點才過關，但關卡裡還沒有終點。' });
    }

    if (gems.length) {
      var miss = gems.length - params.gemsReachable;
      if (!miss) items.push({ kind: 'good', id: 'gems-ok', text: gems.length + ' 個寶物都拿得到。' });
      else items.push({ kind: 'think', id: 'gems-far', text: '有 ' + miss + ' 個寶物可能拿不到。試著用探測模式走過去看看。' });
    } else if (winBy === 'gems') {
      items.push({ kind: 'think', id: 'no-gems', text: '這個遊戲要收集寶物才過關，但關卡裡還沒有寶物。' });
    }

    var lava = 0;
    for (var i = 0; i < grid.data.length; i++) if (B[grid.data[i]] && B[grid.data[i]].hazard) lava++;
    params.hazards = lava;
    var enemies = game.level.things.filter(function (t) { return t.type === 'creature' && game.kinds[t.kind] && game.kinds[t.kind].role === 'enemy'; }).length;
    params.enemies = enemies;
    if (start && !lava && !enemies && game.template !== 'collect' && params.reachableCells > 0) {
      items.push({ kind: 'tip', id: 'no-danger', text: '關卡裡沒有危險的東西。加一點熔岩或生物，玩起來會更緊張。' });
    }
    if (lava && start) items.push({ kind: 'good', id: 'lava', text: '有熔岩讓玩家要小心走，很有挑戰感。' });

    Object.keys(game.kinds).forEach(function (k) {
      var kd = game.kinds[k];
      var used = game.level.things.some(function (t) { return t.type === 'creature' && t.kind === k; });
      if (!used) items.push({ kind: 'tip', id: 'unused-' + k, text: '「' + kd.name + '」還沒有放進關卡裡。' });
      else if (!kd.program) items.push({ kind: 'tip', id: 'idle-' + k, text: '「' + kd.name + '」還不會動。用積木幫牠設計行為。' });
    });

    programItems(game, items);

    // 排序：想一想 → 做得好 → 小技巧
    var order = { think: 0, good: 1, tip: 2 };
    items.sort(function (a, b) { return order[a.kind] - order[b.kind]; });
    return { items: items, params: params };
  }

  Engine.analyze = analyze;
  Engine.physicsParams = physicsParams;
})();
