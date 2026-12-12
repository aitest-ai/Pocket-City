/* engine/sfx.js — 擁有者：engine
 * 遊戲音效與背景音樂，全部用 WebAudio 合成（不需要音檔，也不會有授權問題）。 */
(function () {
  'use strict';
  var Engine = window.Engine = window.Engine || {};
  var ctx = null, master = null;

  function ac() {
    if (window.App && App.state && App.state.settings.sound === false) return null;
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      // 瀏覽器規定要等使用者先動手才能出聲。
      if (!AC || (navigator.userActivation && !navigator.userActivation.hasBeenActive)) return null;
      try { ctx = new AC(); } catch (e) { return null; }
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  // 一個音：type、起始頻率、結束頻率、長度、音量、延遲
  function tone(c, o) {
    var t = c.currentTime + (o.at || 0);
    var osc = c.createOscillator(), g = c.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + o.d);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.v || 0.2, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.d);
    osc.connect(g); g.connect(o.out || master);
    osc.start(t); osc.stop(t + o.d + 0.05);
  }
  function noise(c, d, v, at, filt) {
    var t = c.currentTime + (at || 0);
    var len = Math.floor(c.sampleRate * d);
    var buf = c.createBuffer(1, len, c.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter();
    src.buffer = buf; f.type = 'lowpass'; f.frequency.value = filt || 1200;
    g.gain.value = v || 0.2;
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t);
  }

  var SOUNDS = {
    coin: { name: '叮咚', play: function (c) { tone(c, { type: 'square', f: 988, d: 0.08, v: 0.12 }); tone(c, { type: 'square', f: 1319, d: 0.25, v: 0.12, at: 0.07 }); } },
    jump: { name: '彈跳', play: function (c) { tone(c, { type: 'square', f: 300, to: 700, d: 0.16, v: 0.1 }); } },
    hurt: { name: '哎呀', play: function (c) { tone(c, { type: 'sawtooth', f: 400, to: 120, d: 0.3, v: 0.14 }); } },
    win: { name: '勝利', play: function (c) { [523, 659, 784, 1047].forEach(function (f, i) { tone(c, { type: 'triangle', f: f, d: 0.22, v: 0.2, at: i * 0.12 }); }); } },
    lose: { name: '下次加油', play: function (c) { [392, 349, 311, 262].forEach(function (f, i) { tone(c, { type: 'triangle', f: f, d: 0.28, v: 0.18, at: i * 0.18 }); }); } },
    spring: { name: '彈簧', play: function (c) { tone(c, { type: 'sine', f: 200, to: 900, d: 0.35, v: 0.22 }); } },
    pop: { name: '啵', play: function (c) { tone(c, { type: 'sine', f: 600, to: 200, d: 0.1, v: 0.25 }); } },
    laser: { name: '雷射', play: function (c) { tone(c, { type: 'sawtooth', f: 1400, to: 200, d: 0.2, v: 0.1 }); } },
    power: { name: '變強', play: function (c) { for (var i = 0; i < 6; i++) tone(c, { type: 'square', f: 300 + i * 120, d: 0.08, v: 0.08, at: i * 0.05 }); } },
    magic: { name: '魔法', play: function (c) { [1047, 1319, 1568, 2093].forEach(function (f, i) { tone(c, { type: 'sine', f: f, d: 0.4, v: 0.1, at: i * 0.06 }); }); } },
    boom: { name: '轟', play: function (c) { noise(c, 0.5, 0.35, 0, 600); tone(c, { type: 'sine', f: 120, to: 40, d: 0.4, v: 0.3 }); } },
    step: { name: '腳步', play: function (c) { noise(c, 0.05, 0.08, 0, 2000); } },
    blip: { name: '嗶', play: function (c) { tone(c, { type: 'square', f: 880, d: 0.06, v: 0.08 }); } },
    bell: { name: '鈴鐺', play: function (c) { tone(c, { type: 'sine', f: 1568, d: 0.6, v: 0.15 }); tone(c, { type: 'sine', f: 2349, d: 0.4, v: 0.06 }); } }
  };

  /* ───────── 背景音樂：很短的循環樂句 ───────── */
  var MUSIC = {
    none: { name: '安靜' },
    space: { name: '太空漫步', bpm: 84, wave: 'sine', notes: [60, 64, 67, 71, 72, 71, 67, 64], bass: [36, 36, 43, 43] },
    happy: { name: '快樂冒險', bpm: 120, wave: 'square', notes: [72, 76, 79, 76, 74, 77, 81, 77], bass: [48, 53, 55, 53] },
    mystery: { name: '神秘洞穴', bpm: 72, wave: 'triangle', notes: [57, 60, 64, 63, 57, 60, 66, 64], bass: [33, 33, 32, 32] },
    hurry: { name: '快一點', bpm: 150, wave: 'square', notes: [69, 72, 69, 76, 69, 72, 74, 72], bass: [45, 45, 43, 43] }
  };
  var music = null;
  function midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }
  function stopMusic() {
    if (!music) return;
    clearInterval(music.timer);
    try { music.gain.disconnect(); } catch (e) { /* 已經斷開 */ }
    music = null;
  }
  function startMusic(name) {
    stopMusic();
    var m = MUSIC[name];
    if (!m || !m.notes) return;
    var c = ac();
    if (!c) return;
    var gain = c.createGain();
    gain.gain.value = 0.35;
    gain.connect(master);
    var beat = 60 / m.bpm / 2, i = 0, next = c.currentTime + 0.1;
    // 提前排程一小段，計時器不準也不會斷拍。
    var timer = setInterval(function () {
      while (next < c.currentTime + 0.3) {
        var at = next - c.currentTime;
        tone(c, { type: m.wave, f: midi(m.notes[i % m.notes.length]), d: beat * 0.9, v: 0.05, at: at, out: gain });
        if (i % 2 === 0) tone(c, { type: 'triangle', f: midi(m.bass[(i / 2) % m.bass.length]), d: beat * 1.8, v: 0.08, at: at, out: gain });
        i++; next += beat;
      }
    }, 100);
    music = { timer: timer, gain: gain, name: name };
  }

  Engine.sfx = {
    SOUNDS: SOUNDS, MUSIC: MUSIC,
    names: Object.keys(SOUNDS),
    play: function (name) {
      var s = SOUNDS[name];
      var c = s && ac();
      if (!c) return;
      try { s.play(c); } catch (e) { /* 音效失敗不影響遊戲 */ }
    },
    music: function (name) { if (!name || name === 'none') stopMusic(); else startMusic(name); },
    stopAll: stopMusic
  };
})();
