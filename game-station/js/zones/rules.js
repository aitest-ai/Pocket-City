/* zones/rules.js — 擁有者：zones-code（第 5 艙）
 * 規則控制室：分數、生命、過關與這一局結束，全部由孩子的積木決定（settings.rules = 'blocks'）。
 * 版面與存檔流程用 App.codeLab（在 motion.js）。 */
(function () {
  'use strict';
  var App = window.App;
  var ui = App.ui;
  var el = ui.el;
  var Z = 'rules';
  var L = App.codeLab;

  var HURT = { lava: 1, creature: 1, fall: 1 };

  function check(lab) {
    var hero = lab.scripts('hero');
    var all = hero.slice();
    lab.kindScripts().forEach(function (k) { all = all.concat(k.scripts); });

    var score = hero.some(function (sc) {
      return sc.event === 'touch' && sc.thing === 'gem' && L.someStmt([sc], function (s) { return s.op === 'change' && s.v === 'score' && s.by > 0; });
    });
    if (score) App.markStep(Z, 'score');
    if (L.someStmt(all, function (s) { return s.op === 'win'; })) App.markStep(Z, 'win');
    var lives = hero.some(function (sc) {
      return sc.event === 'touch' && HURT[sc.thing] && L.someStmt([sc], function (s) { return s.op === 'change' && s.v === 'lives' && s.by < 0; });
    });
    if (lives) App.markStep(Z, 'lives');
    var lose = L.someStmt(all, function (s, conds) {
      return s.op === 'lose' && conds.some(function (c) { return L.condHas(c, function (x) { return x.op === 'cmp' && x.v === 'lives'; }); });
    });
    if (lose) App.markStep(Z, 'lose');
    if (all.some(function (sc) { return sc.event === 'every'; })) App.markStep(Z, 'timer');
  }

  App.registerZone(Z, {
    open: function (root, ctx) {
      return L.open(root, ctx, {
        zone: Z, unlock: 5,
        intro: function (lab) {
          var s = lab.game.settings;
          if (s.rules === 'blocks') return;
          var lines = ['從現在起，分數、生命、過關都由你的規則決定。', '碰到寶物要不要加分？怎樣才算過關？你來寫。'];
          if (s.controls !== 'blocks') lines.push('主角的移動也會一起改成聽積木。如果主角不會動，先寫「當按住 → 鍵」和「往右走」。');
          lab.modals.push(L.introCard({
            title: '你來訂遊戲規則', icon: 'flag', lines: lines,
            onYes: function () {
              var both = s.controls !== 'blocks';
              s.rules = 'blocks';
              s.controls = 'blocks';
              lab.changed();
              ui.toast(both ? '規則和移動都聽你的積木了' : '規則現在聽你的積木了', { kind: 'good' });
            }
          }));
        },
        side: function (lab) {
          var side = lab.shell.side;
          var gems = Engine.game.gems(lab.game);
          side.appendChild(ui.panel({ title: '規則控制室', icon: 'flag', body: [
            el('p', { class: 'cl-lead', text: '規則就是「發生什麼事 → 會怎樣」。用「當主角碰到」接上「如果」和「把分數增加」。' }),
            el('p', { class: 'cl-status', text: gems ? '你的關卡裡有 ' + gems + ' 個寶物。' : '你的關卡裡還沒有寶物，可以到星球建造艙放幾個。' })
          ] }));
          side.appendChild(ui.panel({ title: '規則食譜', icon: 'book', body: [
            L.cheatList([
              { lines: [{ cat: 'event', hat: true, text: '當主角碰到 寶物' }, { cat: 'rule', d: 1, text: '把 分數 增加 1' }, { cat: 'rule', d: 1, text: '讓碰到的東西消失' }], text: '撿到寶物加一分。' },
              { lines: [{ cat: 'rule', text: '如果 分數 ≥ 3 那麼' }, { cat: 'rule', d: 1, text: '過關' }], text: '放在加分的積木後面：分數夠了就過關。' },
              { lines: [{ cat: 'event', hat: true, text: '當主角碰到 熔岩' }, { cat: 'rule', d: 1, text: '把 生命 增加 -1' }, { cat: 'rule', d: 1, text: '主角回到 檢查點' }], text: '要減少就填負數。' },
              { lines: [{ cat: 'rule', text: '如果 生命 = 0 那麼' }, { cat: 'rule', d: 1, text: '這一局結束' }], text: '放在扣生命的積木後面。' },
              { lines: [{ cat: 'event', hat: true, text: '每 1 秒' }, { cat: 'rule', d: 1, text: '把 時間 增加 -1' }], text: '加分挑戰：做一個倒數計時器。' }
            ]),
            el('p', { class: 'cl-note' }, ui.icon('bulb', 18), el('span', { text: '寶物要用「讓碰到的東西消失」才會不見，不然會一直留在原地。' })),
            el('p', { class: 'ctl__hint', text: '「如果」的條件在「偵測」裡：把「分數 ≥ 3」拖進「如果」的缺口。' })
          ] }));
        },
        starter: function () {
          return Engine.blocks.build([{ hat: 'sg_touch', fields: { THING: 'gem' }, body: [
            { type: 'sg_change', fields: { VAR: 'score', BY: 1 } },
            { type: 'sg_remove' }
          ] }]);
        },
        startHint: function () { return '放好了。撿到寶物會加分。接下來想一想：分數要多少才過關？'; },
        check: check,
        onEvent: function (evt, data, lab) {
          if (evt === 'win' && lab.game.settings.rules === 'blocks') App.markStep(Z, 'play');
        },
        analysis: function (it) { return /^(no-move|no-win|has-win|gem-rule|orphans|no-jump)$/.test(it.id); }
      });
    }
  });
})();
