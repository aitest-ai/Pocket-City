/* engine/script.js — 擁有者：engine
 * 積木目錄（唯一來源）、把 Blockly 存檔編譯成腳本、協程直譯器。
 * 不用 eval：積木存檔只是資料，這裡把它轉成指令清單，再一步一步執行。
 * 每個腳本是一條協程；迴圈每跑一圈就讓出一次，所以再怎麼寫都不會卡住畫面。 */
(function () {
  'use strict';
  var Engine = window.Engine = window.Engine || {};

  /* ───────── 下拉選單 ───────── */
  var DIRS = [['前（↑）', 'f'], ['後（↓）', 'b'], ['左（←）', 'l'], ['右（→）', 'r']];
  var KEYS = [['↑', 'up'], ['↓', 'down'], ['←', 'left'], ['→', 'right'], ['空白鍵', 'space'], ['W', 'w'], ['A', 'a'], ['S', 's'], ['D', 'd'], ['E', 'e']];
  var TOUCH = [['寶物', 'gem'], ['終點', 'goal'], ['彈簧', 'spring'], ['檢查點', 'checkpoint'], ['生物', 'creature'], ['熔岩', 'lava'], ['掉下去', 'fall']];
  var VARS = [['分數', 'score'], ['生命', 'lives'], ['時間', 'time'], ['剩下的寶物', 'gems']];
  var SET_VARS = [['分數', 'score'], ['生命', 'lives'], ['時間', 'time']];
  var OPS = [['=', 'eq'], ['≥', 'ge'], ['≤', 'le'], ['>', 'gt'], ['<', 'lt'], ['≠', 'ne']];
  var TURNS = [['左轉', 'l'], ['右轉', 'r'], ['向後轉', 'b']];
  var EFFECTS = [['星光', 'sparkle'], ['彩帶', 'confetti'], ['煙火', 'fireworks'], ['愛心', 'hearts'], ['塵土', 'dust'], ['煙霧', 'smoke']];
  var RESPAWN = [['起點', 'start'], ['檢查點', 'checkpoint']];

  function sounds() {
    var S = Engine.sfx ? Engine.sfx.SOUNDS : { coin: { name: '叮咚' } };
    return Object.keys(S).map(function (k) { return [S[k].name, k]; });
  }

  // 類別顏色（Blockly 的色相值）。
  var CATS = {
    event: { name: '事件', colour: '#ffb347' },
    action: { name: '動作', colour: '#4db5ff' },
    rule: { name: '規則', colour: '#9b7bff' },
    sense: { name: '偵測', colour: '#3ecfa4' },
    loop: { name: '重複', colour: '#ff7a59' },
    look: { name: '聲光', colour: '#ff6fa3' }
  };

  /* 每塊積木：type、unlock（第幾艙開放）、who（hero/creature）、cat、json（Blockly 定義） */
  var B = [];
  function def(type, unlock, who, cat, json) {
    json.type = type;
    json.colour = CATS[cat].colour;
    B.push({ type: type, unlock: unlock, who: who, cat: cat, json: json });
  }
  var NEXT = { previousStatement: null, nextStatement: null };
  function stmt(o) { o.previousStatement = null; o.nextStatement = null; return o; }
  function hat(o) { o.nextStatement = null; return o; }   // 帽子外形由主題的 startHats 決定

  // 事件
  def('sg_start', 4, 'hero creature', 'event', hat({ message0: '當遊戲開始', tooltip: '遊戲一開始就會執行下面的積木。' }));
  def('sg_key_hold', 4, 'hero', 'event', hat({ message0: '當按住 %1 鍵', args0: [{ type: 'field_dropdown', name: 'KEY', options: KEYS }], tooltip: '按住按鍵的時候，下面的積木會一直執行。' }));
  def('sg_key_press', 4, 'hero', 'event', hat({ message0: '當按一下 %1 鍵', args0: [{ type: 'field_dropdown', name: 'KEY', options: KEYS.slice(4).concat(KEYS.slice(0, 4)) }], tooltip: '每按一下按鍵，就執行一次。' }));
  def('sg_touch', 5, 'hero', 'event', hat({ message0: '當主角碰到 %1', args0: [{ type: 'field_dropdown', name: 'THING', options: TOUCH }], tooltip: '主角碰到這種東西時執行。' }));
  def('sg_every', 5, 'hero creature', 'event', hat({ message0: '每 %1 秒', args0: [{ type: 'field_number', name: 'SEC', value: 1, min: 0.2, max: 60, precision: 0.1 }], tooltip: '每隔一段時間執行一次。' }));
  def('sg_touch_hero', 6, 'creature', 'event', hat({ message0: '當碰到主角', tooltip: '這隻生物碰到主角時執行。' }));

  // 動作
  def('sg_move', 4, 'hero', 'action', stmt({ message0: '往 %1 走，速度 %2', args0: [{ type: 'field_dropdown', name: 'DIR', options: DIRS }, { type: 'field_number', name: 'SPEED', value: 4, min: 0, max: 12, precision: 0.5 }], tooltip: '主角往這個方向走。放在「當按住」裡面，按著就會一直走。' }));
  def('sg_jump', 4, 'hero creature', 'action', stmt({ message0: '跳起來，力量 %1', args0: [{ type: 'field_number', name: 'POWER', value: 8, min: 1, max: 20, precision: 0.5 }], tooltip: '只有站在地上才跳得起來。力量越大跳越高。' }));
  def('sg_say', 4, 'hero creature', 'action', stmt({ message0: '說 %1', args0: [{ type: 'field_input', name: 'TEXT', text: '你好！' }], tooltip: '頭上出現對話框，兩秒後消失。' }));
  def('sg_wait', 5, 'hero creature', 'action', stmt({ message0: '等待 %1 秒', args0: [{ type: 'field_number', name: 'SEC', value: 1, min: 0, max: 30, precision: 0.1 }], tooltip: '停一下再繼續。' }));
  def('sg_walk', 6, 'creature', 'action', stmt({ message0: '往前走 %1 格', args0: [{ type: 'field_number', name: 'N', value: 3, min: 0, max: 20, precision: 1 }], tooltip: '生物往牠面對的方向走，碰到牆會停下來。' }));
  def('sg_turn', 6, 'creature', 'action', stmt({ message0: '%1', args0: [{ type: 'field_dropdown', name: 'WAY', options: TURNS }], tooltip: '改變生物面對的方向。' }));
  def('sg_face_hero', 6, 'creature', 'action', stmt({ message0: '面向主角', tooltip: '轉過去看著主角。' }));
  def('sg_chase', 6, 'creature', 'action', stmt({ message0: '追主角 %1 秒', args0: [{ type: 'field_number', name: 'SEC', value: 2, min: 0, max: 30, precision: 0.5 }], tooltip: '朝主角移動一段時間。' }));
  def('sg_flee', 6, 'creature', 'action', stmt({ message0: '逃離主角 %1 秒', args0: [{ type: 'field_number', name: 'SEC', value: 2, min: 0, max: 30, precision: 0.5 }], tooltip: '往遠離主角的方向移動。' }));

  // 規則
  def('sg_change', 5, 'hero creature', 'rule', stmt({ message0: '把 %1 增加 %2', args0: [{ type: 'field_dropdown', name: 'VAR', options: SET_VARS }, { type: 'field_number', name: 'BY', value: 1, min: -99, max: 99, precision: 1 }], tooltip: '要減少就填負數，例如 -1。' }));
  def('sg_set', 5, 'hero creature', 'rule', stmt({ message0: '把 %1 設為 %2', args0: [{ type: 'field_dropdown', name: 'VAR', options: SET_VARS }, { type: 'field_number', name: 'TO', value: 0, min: -999, max: 999, precision: 1 }] }));
  def('sg_if', 5, 'hero creature', 'rule', stmt({ message0: '如果 %1 那麼', args0: [{ type: 'input_value', name: 'COND', check: 'Boolean' }], message1: '%1', args1: [{ type: 'input_statement', name: 'DO' }], tooltip: '條件成立的時候，才執行裡面的積木。' }));
  def('sg_ifelse', 5, 'hero creature', 'rule', stmt({ message0: '如果 %1 那麼', args0: [{ type: 'input_value', name: 'COND', check: 'Boolean' }], message1: '%1', args1: [{ type: 'input_statement', name: 'DO' }], message2: '否則 %1', args2: [{ type: 'input_statement', name: 'ELSE' }] }));
  def('sg_win', 5, 'hero creature', 'rule', { message0: '過關', previousStatement: null, tooltip: '這一局贏了。' });
  def('sg_lose', 5, 'hero creature', 'rule', { message0: '這一局結束', previousStatement: null, tooltip: '這一局輸了，可以再玩一次。' });
  def('sg_remove', 5, 'hero', 'rule', stmt({ message0: '讓碰到的東西消失', tooltip: '放在「當主角碰到」裡面，把碰到的寶物或生物拿掉。' }));
  def('sg_respawn', 5, 'hero', 'rule', stmt({ message0: '主角回到 %1', args0: [{ type: 'field_dropdown', name: 'TO', options: RESPAWN }] }));
  def('sg_message', 5, 'hero creature', 'rule', stmt({ message0: '顯示大字 %1', args0: [{ type: 'field_input', name: 'TEXT', text: '加油！' }], tooltip: '畫面中間出現大大的字。' }));

  // 偵測（條件）
  def('sg_compare', 5, 'hero creature', 'sense', { message0: '%1 %2 %3', args0: [{ type: 'field_dropdown', name: 'VAR', options: VARS }, { type: 'field_dropdown', name: 'OP', options: OPS }, { type: 'field_number', name: 'N', value: 3, precision: 1 }], output: 'Boolean', inputsInline: true });
  def('sg_and', 5, 'hero creature', 'sense', { message0: '%1 而且 %2', args0: [{ type: 'input_value', name: 'A', check: 'Boolean' }, { type: 'input_value', name: 'B', check: 'Boolean' }], output: 'Boolean', inputsInline: true });
  def('sg_key_down', 5, 'hero', 'sense', { message0: '%1 鍵被按住', args0: [{ type: 'field_dropdown', name: 'KEY', options: KEYS }], output: 'Boolean' });
  def('sg_near', 6, 'creature', 'sense', { message0: '離主角小於 %1 格', args0: [{ type: 'field_number', name: 'N', value: 4, min: 0, max: 30, precision: 0.5 }], output: 'Boolean' });
  def('sg_blocked', 6, 'creature', 'sense', { message0: '前面是牆或懸崖', output: 'Boolean' });
  def('sg_on_ground', 6, 'hero creature', 'sense', { message0: '站在地上', output: 'Boolean' });

  // 重複
  def('sg_forever', 6, 'hero creature', 'loop', { message0: '重複執行', message1: '%1', args1: [{ type: 'input_statement', name: 'DO' }], previousStatement: null, tooltip: '裡面的積木會一直重複。' });
  def('sg_repeat', 6, 'hero creature', 'loop', stmt({ message0: '重複 %1 次', args0: [{ type: 'field_number', name: 'N', value: 3, min: 0, max: 100, precision: 1 }], message1: '%1', args1: [{ type: 'input_statement', name: 'DO' }] }));

  // 聲光
  def('sg_sound', 7, 'hero creature', 'look', stmt({ message0: '播放音效 %1', args0: [{ type: 'field_dropdown', name: 'NAME', options: sounds }] }));
  def('sg_effect', 7, 'hero creature', 'look', stmt({ message0: '放出 %1 特效', args0: [{ type: 'field_dropdown', name: 'NAME', options: EFFECTS }] }));
  def('sg_shake', 7, 'hero creature', 'look', stmt({ message0: '畫面震動一下' }));

  var BY_TYPE = {};
  B.forEach(function (b) { BY_TYPE[b.type] = b; });
  var HATS = { sg_start: 'start', sg_key_hold: 'hold', sg_key_press: 'press', sg_touch: 'touch', sg_every: 'every', sg_touch_hero: 'touchHero' };

  /* ───────── 編譯：Blockly JSON → 腳本 ───────── */
  function field(b, name, def) {
    var v = b.fields && b.fields[name];
    return v === undefined ? def : v;
  }
  function numField(b, name, def, lo, hi) {
    var v = Number(field(b, name, def));
    if (!isFinite(v)) v = def;
    return Math.max(lo, Math.min(hi, v));
  }
  function child(b, input) {
    return b.inputs && b.inputs[input] && b.inputs[input].block || null;
  }

  function expr(b) {
    if (!b || !BY_TYPE[b.type]) return { op: 'false' };
    switch (b.type) {
      case 'sg_compare': return { op: 'cmp', v: field(b, 'VAR', 'score'), cmp: field(b, 'OP', 'eq'), n: numField(b, 'N', 0, -9999, 9999) };
      case 'sg_and': return { op: 'and', a: expr(child(b, 'A')), b: expr(child(b, 'B')) };
      case 'sg_key_down': return { op: 'key', key: field(b, 'KEY', 'space') };
      case 'sg_near': return { op: 'near', n: numField(b, 'N', 4, 0, 50) };
      case 'sg_blocked': return { op: 'blocked' };
      case 'sg_on_ground': return { op: 'ground' };
    }
    return { op: 'false' };
  }

  // 一串接在一起的積木 → 指令清單。depth 防止惡意存檔造成無窮遞迴。
  function chain(b, depth) {
    var list = [];
    var guard = 0;
    while (b && guard++ < 500 && depth < 40) {
      var s = statement(b, depth);
      if (s) list.push(s);
      b = b.next && b.next.block;
    }
    return list;
  }
  function statement(b, depth) {
    var t = b.type, s = { id: typeof b.id === 'string' ? b.id : '', op: t.replace(/^sg_/, '') };
    if (!BY_TYPE[t] || HATS[t]) return null;
    switch (t) {
      case 'sg_move': s.dir = field(b, 'DIR', 'f'); s.speed = numField(b, 'SPEED', 4, 0, 12); break;
      case 'sg_jump': s.power = numField(b, 'POWER', 8, 1, 20); break;
      case 'sg_say': case 'sg_message': s.text = String(field(b, 'TEXT', '')).slice(0, 60); break;
      case 'sg_wait': case 'sg_chase': case 'sg_flee': s.sec = numField(b, 'SEC', 1, 0, 30); break;
      case 'sg_walk': s.n = numField(b, 'N', 3, 0, 20); break;
      case 'sg_turn': s.way = field(b, 'WAY', 'r'); break;
      case 'sg_change': s.v = field(b, 'VAR', 'score'); s.by = numField(b, 'BY', 1, -99, 99); break;
      case 'sg_set': s.v = field(b, 'VAR', 'score'); s.to = numField(b, 'TO', 0, -999, 999); break;
      case 'sg_if': s.cond = expr(child(b, 'COND')); s.body = chain(child(b, 'DO'), depth + 1); break;
      case 'sg_ifelse': s.cond = expr(child(b, 'COND')); s.body = chain(child(b, 'DO'), depth + 1); s.els = chain(child(b, 'ELSE'), depth + 1); break;
      case 'sg_forever': s.body = chain(child(b, 'DO'), depth + 1); break;
      case 'sg_repeat': s.n = numField(b, 'N', 3, 0, 100); s.body = chain(child(b, 'DO'), depth + 1); break;
      case 'sg_respawn': s.to = field(b, 'TO', 'start'); break;
      case 'sg_sound': case 'sg_effect': s.name = String(field(b, 'NAME', '')); break;
    }
    return s;
  }

  // 回傳 { scripts: [{ event, key|thing|sec, body, id }], orphans: 沒接在事件下的積木數, count }
  function compile(json) {
    var out = { scripts: [], orphans: 0, count: 0, unknown: 0 };
    var top = json && json.blocks && Array.isArray(json.blocks.blocks) ? json.blocks.blocks : [];
    function countAll(b, d) {
      var n = 0;
      while (b && d < 60 && n < 2000) {
        n++;
        if (!BY_TYPE[b.type]) out.unknown++;
        if (b.inputs) Object.keys(b.inputs).forEach(function (k) { n += countAll(b.inputs[k] && b.inputs[k].block, d + 1); });
        b = b.next && b.next.block;
      }
      return n;
    }
    top.slice(0, 300).forEach(function (b) {
      if (!b || typeof b !== 'object') return;
      var n = countAll(b, 0);
      out.count += n;
      var ev = HATS[b.type];
      if (!ev) { out.orphans += n; return; }
      var sc = { event: ev, id: b.id || '', body: chain(b.next && b.next.block, 0) };
      if (ev === 'hold' || ev === 'press') sc.key = field(b, 'KEY', 'space');
      if (ev === 'touch') sc.thing = field(b, 'THING', 'gem');
      if (ev === 'every') sc.sec = numField(b, 'SEC', 1, 0.2, 60);
      out.scripts.push(sc);
    });
    return out;
  }

  /* ───────── 直譯器 ───────── */
  // api 由執行期提供：見 runtime.js 的 makeApi。
  function Thread(script, actor, ctx) {
    this.script = script;
    this.actor = actor;
    this.ctx = ctx || {};
    this.stack = [{ list: script.body, i: 0 }];
    this.wait = 0;
    this.action = null;   // 需要時間的動作（走、追…），每一刻由執行期更新
    this.done = false;
  }

  var BUDGET = 400;   // 一條協程每一刻最多執行幾個指令

  function evalCond(c, th, api) {
    switch (c.op) {
      case 'cmp':
        var a = api.getVar(c.v), n = c.n;
        return c.cmp === 'eq' ? a === n : c.cmp === 'ge' ? a >= n : c.cmp === 'le' ? a <= n
          : c.cmp === 'gt' ? a > n : c.cmp === 'lt' ? a < n : a !== n;
      case 'and': return evalCond(c.a, th, api) && evalCond(c.b, th, api);
      case 'key': return api.keyDown(c.key);
      case 'near': return api.distToHero(th.actor) < c.n;
      case 'blocked': return api.blocked(th.actor);
      case 'ground': return api.onGround(th.actor);
    }
    return false;
  }

  // 執行一條協程一刻。回傳 false 表示結束。
  function tick(th, dt, api) {
    if (th.done) return false;
    if (th.wait > 0) { th.wait -= dt; if (th.wait > 0) return true; }
    if (th.action) {
      if (!th.action.update(dt)) return true;
      th.action = null;
    }
    var budget = BUDGET;
    while (budget-- > 0) {
      var f = th.stack[th.stack.length - 1];
      if (!f) { th.done = true; return false; }
      if (f.i >= f.list.length) {
        if (f.forever) { f.i = 0; return true; }                     // 每圈讓出一次
        if (f.times !== undefined && --f.times > 0) { f.i = 0; return true; }
        th.stack.pop();
        continue;
      }
      var s = f.list[f.i++];
      if (s.id) api.trace(s.id);
      switch (s.op) {
        case 'forever':
          if (s.body.length) th.stack.push({ list: s.body, i: 0, forever: true });
          else return true;
          break;
        case 'repeat':
          if (s.n >= 1 && s.body.length) th.stack.push({ list: s.body, i: 0, times: Math.floor(s.n) });
          break;
        case 'if':
          if (evalCond(s.cond, th, api)) th.stack.push({ list: s.body, i: 0 });
          break;
        case 'ifelse':
          th.stack.push({ list: evalCond(s.cond, th, api) ? s.body : s.els, i: 0 });
          break;
        case 'wait':
          th.wait = s.sec;
          if (th.wait > 0) return true;
          break;
        case 'win': api.win(); th.done = true; return false;
        case 'lose': api.lose(); th.done = true; return false;
        default:
          var act = api.exec(s, th);
          if (act) { th.action = act; return true; }
      }
    }
    return true;   // 用完預算就讓出，下一刻繼續
  }

  Engine.script = {
    BLOCKS: B, BY_TYPE: BY_TYPE, CATS: CATS, HATS: HATS,
    KEYS: KEYS, DIRS: DIRS, TOUCH: TOUCH, VARS: VARS,
    Thread: Thread, tick: tick, evalCond: evalCond,
    // 給積木編輯器用：某艙、某對象可以用的積木
    available: function (unlock, who) {
      return B.filter(function (b) { return b.unlock <= unlock && b.who.indexOf(who) >= 0; });
    }
  };
  Engine.compile = compile;
})();
