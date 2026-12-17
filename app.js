(function () {
  'use strict';
  var $ = function (q, el) { return Array.prototype.slice.call((el || document).querySelectorAll(q)); };
  var $1 = function (q, el) { return (el || document).querySelector(q); };
  function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  /* ---------- saved state (this browser only) ---------- */
  var KEY = 'lead-guitar-v1', store = {};
  try { store = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { store = {}; }
  ['checks', 'licks', 'watched', 'days', 'quiz', 'tempo'].forEach(function (k) { store[k] = store[k] || {}; });
  store.sessions = store.sessions || [];
  function save() { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {} }
  function today(d) { d = d || new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function touchDay() { store.days[today()] = 1; }
  function streak() { var n = 0, d = new Date(); if (!store.days[today(d)]) d.setDate(d.getDate() - 1); while (store.days[today(d)]) { n++; d.setDate(d.getDate() - 1); } return n; }
  function clock(ms) { var s = Math.floor(ms / 1000), m = Math.floor(s / 60); return m + ':' + ('0' + (s % 60)).slice(-2); }
  function hours(ms) { var m = Math.round(ms / 60000); return Math.floor(m / 60) + ':' + ('0' + (m % 60)).slice(-2); }
  function daysAgo(n) { var d = new Date(); d.setDate(d.getDate() - n); return today(d); }
  function msOn(day) { return store.sessions.reduce(function (a, s) { return a + (s.d === day ? s.ms : 0); }, 0); }
  function weekMs() { var t = 0; for (var k = 0; k < 7; k++) t += msOn(daysAgo(k)); return t; }
  function logSession(ms, what) { if (ms < 20000) return; store.sessions.push({ d: today(), ms: ms, w: what || 'Practice' }); touchDay(); save(); }

  var LICKS = DATA.licks, LICK = {}; LICKS.forEach(function (l) { LICK[l.id] = l; l.parsed = Gtr.parseTab(l.tab); });
  var JAMS = DATA.jams, JAM = {}; JAMS.forEach(function (j) { JAM[j.id] = j; });
  function lstat(id) { return store.licks[id] || 0; }
  var GATES = {}; $('.gate input[type=checkbox]').forEach(function (i) { var l = +i.id.split('-')[1]; (GATES[l] = GATES[l] || []).push(i.id); });
  function levelDone(l) { return (GATES[l] || []).every(function (id) { return store.checks[id]; }); }
  function levelPct(l) { var g = GATES[l] || []; return g.length ? g.filter(function (id) { return store.checks[id]; }).length / g.length : 0; }
  function currentLevel() { for (var l = 0; l <= 6; l++) if (!levelDone(l)) return l; return 6; }
  var LEVELS = [['From rhythm to lead', 'Read tab, clean hands'], ['The first box', 'Solo over a blues'], ['Major pentatonic', 'Solo in a major key'], ['Five boxes, one neck', 'The whole neck'], ['Phrasing and the blues', 'Solos that say something'], ['Playing the changes', 'Follow the chords'], ['Fills and the band', 'Play lead in a band']];
  var SCALE_ORDER = ['minpent', 'majpent', 'blues', 'majblues', 'major', 'mixo', 'dorian', 'minor'];
  function kname(k) { return Gtr.pretty(k); }
  function scaleLabel(key, sc) { return kname(key) + ' ' + Gtr.SCALES[sc].name.toLowerCase(); }

  var leaving = [];
  function leave() { leaving.forEach(function (f) { try { f(); } catch (e) {} }); leaving = []; }

  /* ---------- microphone ---------- */
  var Mic = (function () {
    var stream = null, an = null, buf = null, subs = [], raf = 0, last = 0, pending = null;
    function loop(now) { raf = requestAnimationFrame(loop); if (now - last < 60) return; last = now; an.getFloatTimeDomainData(buf); var f = Gtr.detect(buf, Snd.ctx.sampleRate); subs.slice().forEach(function (cb) { cb(f); }); }
    return {
      on: function (cb) {
        if (stream) { subs.push(cb); return Promise.resolve(); }
        if (pending) return pending.then(function () { subs.push(cb); });
        if (!Snd.audio() || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return Promise.reject(new Error('no microphone'));
        pending = navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }).then(function (s) {
          stream = s; pending = null; an = Snd.ctx.createAnalyser(); an.fftSize = 4096; buf = new Float32Array(4096);
          Snd.ctx.createMediaStreamSource(s).connect(an); subs.push(cb); raf = requestAnimationFrame(loop);
        }, function (e) { pending = null; throw e; });
        return pending;
      },
      off: function (cb) { subs = subs.filter(function (x) { return x !== cb; }); if (!subs.length && stream) { cancelAnimationFrame(raf); stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; } }
    };
  })();

  /* ---------- small UI helpers ---------- */
  function seg(items, cur, attr) {
    return '<span class="seg" role="group">' + items.map(function (it) { return '<button type="button" data-' + attr + '="' + esc(it[0]) + '" aria-pressed="' + (String(it[0]) === String(cur)) + '">' + esc(it[1]) + '</button>'; }).join('') + '</span>';
  }
  function setSeg(el, attr, val) { $('[data-' + attr + ']', el).forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-' + attr) === String(val))); }); }
  function keySelect(cur, cls) { return '<select class="' + cls + '">' + Gtr.KEYS.map(function (k) { return '<option value="' + k + '"' + (k === cur ? ' selected' : '') + '>' + kname(k) + '</option>'; }).join('') + '</select>'; }
  function scaleSelect(cur, cls) { return '<select class="' + cls + '">' + SCALE_ORDER.map(function (s) { return '<option value="' + s + '"' + (s === cur ? ' selected' : '') + '>' + Gtr.SCALES[s].name + '</option>'; }).join('') + '</select>'; }
  function colW(el) { var w = el.clientWidth; if (!w) w = Math.min(920, window.innerWidth) - 76; return Math.max(260, w); }

  /* ---------- the neck explorer ---------- */
  function boxRange(key, scale, box) {
    var pos = Gtr.position(key, scale, box), fr = pos.map(function (d) { return d.f; }), lo = Math.min.apply(null, fr), hi = Math.max.apply(null, fr);
    var from = Math.max(0, lo - 2), to = Math.max(hi + 2, from + 8);
    if (from <= 2) from = 0;
    return { pos: pos, from: from, to: Math.min(to, 20) };
  }
  function makeNeck(el, o) {
    var st = { key: o.key || 'A', scale: o.scale || 'minpent', box: o.box == null ? 1 : o.box, labels: 'notes', chord: null };
    var timers = [];
    el.innerHTML = '<div class="w neck">' + (o.title ? '<h4>' + esc(o.title) + '</h4>' : '') +
      '<div class="ctl">' + (o.lock ? '<b class="nk-name"></b>' : '<label>Key ' + keySelect(st.key, 'nk-key') + '</label><label>Scale ' + scaleSelect(st.scale, 'nk-scale') + '</label>') +
      '<label>Box ' + seg([[1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5'], [0, 'All']], st.box, 'box') + '</label>' +
      '<label>Show ' + seg([['notes', 'Notes'], ['deg', 'Degrees'], ['off', 'Dots']], st.labels, 'lab') + '</label>' +
      (o.noPlay ? '' : '<button type="button" class="btn small" data-a="play">Play the box</button>') + '</div>' +
      '<div class="fb-wrap"></div><div class="legend"><span><i class="root"></i>Root</span><span><i></i>Scale note</span><span class="lg-x"><i class="extra"></i>Added to the pentatonic</span><span class="lg-c" hidden><i class="chord"></i>Chord tone now</span><span class="nk-shape"></span></div></div>';
    var wrap = $1('.fb-wrap', el), nowMidi = null;
    function draw() {
      var flats = Gtr.useFlats(st.key) || /b/.test(st.key), dots = [], from = 0, to = 17, inBox = {};
      if (st.box) { var r = boxRange(st.key, st.scale, st.box); r.pos.forEach(function (d) { inBox[d.s + ':' + d.f] = d; }); if (!o.full) { from = r.from; to = r.to; } }
      var all = Gtr.allNotes(st.key, st.scale, from, to), pent = Gtr.SCALES[st.scale].iv.length <= 6 && st.scale !== 'blues' && st.scale !== 'majblues';
      var pentPcs = Gtr.SCALES[Gtr.SCALES[st.scale].minor ? 'minpent' : 'majpent'].iv.map(function (i) { return (Gtr.pc(st.key) + i) % 12; });
      all.forEach(function (d) {
        var k = d.s + ':' + d.f, b = inBox[k], cls;
        if (st.box && !b) { if (!o.full) return; cls = 'ghost'; }
        else cls = d.root ? 'root' : pentPcs.indexOf(d.midi % 12) >= 0 ? 'tone' : 'extra';
        if (st.chord && cls !== 'ghost' && st.chord.indexOf(d.midi % 12) >= 0) cls = d.midi % 12 === st.chordRoot ? 'chordroot' : 'chord';
        if (nowMidi != null && d.midi === nowMidi && cls !== 'ghost') cls = 'now';
        dots.push({ s: d.s, f: d.f, cls: cls, label: st.labels === 'notes' ? Gtr.pretty(Gtr.name(d.midi, flats)) : st.labels === 'deg' ? d.deg : '' });
      });
      wrap.innerHTML = Gtr.board(dots, { from: from, to: to, clickable: true, fretW: from === 0 && to > 14 ? 40 : 46, label: scaleLabel(st.key, st.scale) });
      var nm = $1('.nk-name', el); if (nm) nm.textContent = scaleLabel(st.key, st.scale);
      $1('.lg-x', el).hidden = pent;
      $1('.lg-c', el).hidden = !st.chord;
      var root = Gtr.pentRoot(st.key, st.scale);
      $1('.nk-shape', el).textContent = st.box ? 'Box ' + st.box + ': around an ' + Gtr.BOXSHAPE[st.box].replace(/\(.*\)/, '').trim() + ' ' + Gtr.pretty(Gtr.name(root, flats)) + 'm chord' : '';
    }
    el.addEventListener('click', function (e) {
      var t = e.target.closest('[data-box],[data-lab],[data-a],rect.hit'); if (!t) return;
      if (t.hasAttribute('data-box')) { st.box = +t.getAttribute('data-box'); setSeg(el, 'box', st.box); draw(); }
      else if (t.hasAttribute('data-lab')) { st.labels = t.getAttribute('data-lab'); setSeg(el, 'lab', st.labels); draw(); }
      else if (t.getAttribute('data-a') === 'play') playBox();
      else if (t.classList.contains('hit')) { var m = Gtr.midiAt(+t.getAttribute('data-s'), +t.getAttribute('data-f')); Snd.note(m, 0.9); nowMidi = m; draw(); clearTimeout(timers.hl); timers.hl = setTimeout(function () { nowMidi = null; draw(); }, 700); }
    });
    el.addEventListener('change', function (e) {
      if (e.target.classList.contains('nk-key')) st.key = e.target.value;
      if (e.target.classList.contains('nk-scale')) st.scale = e.target.value;
      draw();
    });
    function stopPlay() { (timers.seq || []).forEach(clearTimeout); timers.seq = []; nowMidi = null; }
    function playBox() {
      stopPlay(); var b = st.box || 1, pos = Gtr.position(st.key, st.scale, b), seq = pos.concat(pos.slice(0, -1).reverse()), spb = 0.3, c = Snd.audio(); if (!c) return;
      if (!st.box) { st.box = 1; setSeg(el, 'box', 1); }
      var t0 = c.currentTime + 0.1;
      seq.forEach(function (d, i) { Snd.pluck(d.midi, t0 + i * spb, { dur: spb * (i === seq.length - 1 ? 3 : 0.95) }); timers.seq.push(setTimeout(function () { nowMidi = d.midi; draw(); }, (i * spb + 0.1) * 1000)); });
      timers.seq.push(setTimeout(function () { nowMidi = null; draw(); }, (seq.length * spb + 1) * 1000));
    }
    timers.seq = [];
    leaving.push(stopPlay);
    draw();
    return { set: function (k, v) { st[k] = v; if (k === 'box') setSeg(el, 'box', v); draw(); }, setChord: function (sym) { if (!sym) { st.chord = null; draw(); return; } var c = Gtr.chord(sym); st.chord = c.tones; st.chordRoot = c.root; draw(); }, get: function () { return st; } };
  }

  /* ---------- the lick player ---------- */
  var TEMPOS = [[0.5, 'Slow'], [0.75, 'Medium'], [1, 'Full']];
  function lickMeta(l) { return (l.kind === 'drill' ? 'Exercise' : 'Lick') + ' · ' + (l.scale === 'chromatic' ? 'Chromatic' : scaleLabel(l.key, l.scale)) + (l.box ? ' · box ' + l.box : '') + ' · ' + l.bpm + ' bpm'; }
  function makeLick(el, l, o) {
    o = o || {};
    var p = l.parsed, tempo = store.tempo['l:' + l.id] || 0.75, playing = null, loop = false, drive = true, cur = -1, systems = [];
    var frets = []; p.events.forEach(function (e) { e.notes.forEach(function (n) { frets.push(n.f); }); });
    var lo = Math.min.apply(null, frets), hi = Math.max.apply(null, frets), from = lo <= 3 ? 0 : lo - 2, to = Math.max(hi + 2, from + 7);
    var box = l.scale !== 'chromatic' && l.box ? Gtr.position(l.key, l.scale, l.box) : [];
    el.innerHTML = '<div class="w lick">' + (o.head === false ? '' : '<div class="kicker">' + esc(lickMeta(l)) + '</div><h4 style="margin:4px 0 2px">' + esc(l.name) + '</h4>') +
      '<div class="lk-tab"></div><div class="fb-wrap lk-board"></div>' +
      '<div class="ctl" style="margin-top:10px"><button type="button" class="btn small primary" data-a="play">Play</button>' +
      '<button type="button" class="btn small" data-a="loop" aria-pressed="false">Loop</button>' + seg(TEMPOS, tempo, 'tp') +
      '<button type="button" class="btn small" data-a="drive" aria-pressed="true">Drive</button><span class="note lk-bpm"></span></div>' +
      '<p class="lk-tip">' + esc(l.tip) + '</p>' +
      '<div class="ctl"><span class="note">I have this:</span>' + seg([[0, 'Not yet'], [1, 'Working on it'], [2, 'Got it']], lstat(l.id), 'st') +
      (l.jam ? '<a class="btn small" href="#jam/' + l.jam + '">Jam it: ' + esc(JAM[l.jam].name) + '</a>' : '') + '</div></div>';
    var tabEl = $1('.lk-tab', el), boardEl = $1('.lk-board', el), playBtn = $1('[data-a=play]', el);
    function layout() { systems = Gtr.tabSvg(p, { width: Math.min(760, colW(tabEl)) }); tabEl.innerHTML = systems.map(function (s) { return s.svg; }).join(''); mark(); }
    function mark() {
      $('.ev.now', tabEl).forEach(function (g) { g.classList.remove('now'); });
      var g = $1('.ev[data-i="' + cur + '"]', tabEl); if (g) g.classList.add('now');
      var e = p.events[cur], now = e && !e.rest ? e.notes : [], dots = [];
      box.forEach(function (d) { if (d.f >= from && d.f <= to) dots.push({ s: d.s, f: d.f, cls: 'ghost', label: d.deg }); });
      if (cur < 0 && !box.length) p.events.forEach(function (ev) { ev.notes.forEach(function (n) { dots.push({ s: n.s, f: n.f, cls: 'ghost', label: n.f }); }); });
      if (cur < 0 && box.length) p.events.forEach(function (ev) { ev.notes.forEach(function (n) { dots.push({ s: n.s, f: n.f, cls: 'tone', label: l.scale === 'chromatic' ? '' : Gtr.degree(n.midi, l.key) }); }); });
      now.forEach(function (n) { dots.push({ s: n.s, f: n.f, cls: 'now', label: e.bend ? '↑' : Gtr.pretty(Gtr.name(n.midi, Gtr.useFlats(l.key))) }); });
      boardEl.innerHTML = Gtr.board(dots, { from: from, to: to, fretW: 40, gap: 19 });
    }
    function bpm() { return Math.round(l.bpm * tempo); }
    function stop() { if (playing) { playing.stop(); playing = null; } playBtn.textContent = 'Play'; Snd.setDelay(0); }
    function play() {
      stop(); playBtn.textContent = 'Stop'; Snd.setDrive(drive); touchDay(); save();
      playing = Snd.playTab(p, bpm(), function (i) { cur = i; mark(); }, function () { cur = -1; mark(); if (loop && playing) { setTimeout(function () { if (playing) play(); }, 250); } else stop(); }, { delay: l.delay, countIn: o.countIn });
    }
    $1('.lk-bpm', el).textContent = bpm() + ' bpm';
    el.addEventListener('click', function (e) {
      var t = e.target.closest('[data-a],[data-tp],[data-st]'); if (!t) return;
      var a = t.getAttribute('data-a');
      if (a === 'play') { if (playing) stop(); else play(); }
      else if (a === 'loop') { loop = !loop; t.setAttribute('aria-pressed', String(loop)); }
      else if (a === 'drive') { drive = !drive; t.setAttribute('aria-pressed', String(drive)); Snd.setDrive(drive); }
      else if (t.hasAttribute('data-tp')) { tempo = +t.getAttribute('data-tp'); store.tempo['l:' + l.id] = tempo; save(); setSeg(el, 'tp', tempo); $1('.lk-bpm', el).textContent = bpm() + ' bpm'; if (playing) play(); }
      else if (t.hasAttribute('data-st')) { store.licks[l.id] = +t.getAttribute('data-st'); touchDay(); save(); setSeg(el, 'st', store.licks[l.id]); refreshCards(); }
    });
    layout();
    leaving.push(stop);
    var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { if (el.isConnected) layout(); }, 150); });
    return { stop: stop };
  }

  /* ---------- lick cards and the modal ---------- */
  var modal = document.getElementById('modal'), modalBody = document.getElementById('modal-body'), modalStop = null;
  function closeModal() { if (modalStop) modalStop(); modalStop = null; modal.classList.remove('on', 'wide'); modalBody.innerHTML = ''; if (/^#lick\//.test(location.hash)) history.replaceState(null, '', '#licks'); }
  document.getElementById('modal-x').addEventListener('click', closeModal);
  modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && modal.classList.contains('on')) closeModal(); });
  function openLick(id) {
    var l = LICK[id]; if (!l) return;
    modalBody.innerHTML = '<div class="kicker" style="margin-right:70px">' + esc(lickMeta(l)) + '</div><h2 style="margin:4px 70px 4px 0">' + esc(l.name) + '</h2><div class="pl"></div>';
    modal.classList.add('on', 'wide'); modal.scrollTop = 0;
    modalStop = makeLick($1('.pl', modalBody), l, { head: false }).stop;
  }
  function card(l) {
    var mini = Gtr.tabSvg(l.parsed, { width: 9999, stretch: false, pxBeat: 40 })[0].svg;
    return '<button type="button" class="piece" data-lick="' + l.id + '"><span class="dot s' + lstat(l.id) + '" data-dot="' + l.id + '"></span><span class="piece-pic">' + mini + '</span><h4>' + esc(l.name) + '</h4><span class="meta">' + (l.kind === 'drill' ? 'Exercise' : 'Lick') + ' · ' + (l.scale === 'chromatic' ? 'Chromatic' : scaleLabel(l.key, l.scale)) + '</span></button>';
  }
  function refreshCards() { $('[data-dot]').forEach(function (d) { d.className = 'dot s' + lstat(d.getAttribute('data-dot')); }); }
  document.addEventListener('click', function (e) { var c = e.target.closest('[data-lick]'); if (c) openLick(c.getAttribute('data-lick')); });

  function renderLibrary() {
    var el = document.getElementById('licklib'), h = '';
    for (var lv = 0; lv <= 6; lv++) {
      var list = LICKS.filter(function (l) { return l.level === lv; }); if (!list.length) continue;
      var got = list.filter(function (l) { return lstat(l.id) === 2; }).length;
      h += '<div class="libgroup"><h3>Level ' + lv + ': ' + LEVELS[lv][0] + ' <span class="note" style="font-weight:400">' + got + ' of ' + list.length + '</span></h3><div class="lickgrid">' + list.map(card).join('') + '</div></div>';
    }
    el.innerHTML = h;
  }

  /* ---------- the jam ---------- */
  var jamState = { id: store.jamId || 'blues-a', shift: 0, bpm: null, scaleI: 0, box: 1, tones: false, coach: false };
  function renderJam(id) {
    if (id && JAM[id]) { if (jamState.id !== id) { jamState.shift = 0; jamState.bpm = null; jamState.scaleI = 0; } jamState.id = id; }
    var j = JAM[jamState.id], el = document.getElementById('jam'), band = null, startT = 0, nk, curSym = null;
    var key = Gtr.transposeKey(j.key, jamState.shift), flats = Gtr.useFlats(key) || /b/.test(key);
    var chart = j.chart.map(function (c) { return [].concat(c).map(function (s) { return Gtr.transposeChord(s, ((Gtr.pc(key) - Gtr.pc(j.key)) + 12) % 12, flats); }); }).map(function (c) { return c.length === 1 ? c[0] : c; });
    var bpm = jamState.bpm || j.bpm, sc = j.scales[Math.min(jamState.scaleI, j.scales.length - 1)];
    el.innerHTML = '<div class="w"><div class="ctl"><label>Track <select class="jm-track">' + JAMS.map(function (x) { return '<option value="' + x.id + '"' + (x.id === j.id ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select></label>' +
      '<label>Key ' + keySelect(key, 'jm-key') + '</label><label>Tempo <input type="range" class="jm-bpm" min="40" max="160" value="' + bpm + '"> <b class="jm-bpmv">' + bpm + '</b></label></div>' +
      '<p class="note" style="margin-top:0">' + esc(j.about) + ' <span class="note">(' + Snd.FEEL[j.feel].name + ')</span></p>' +
      '<div class="row"><button type="button" class="btn primary" data-a="go">Start</button><button type="button" class="btn small" data-a="tones" aria-pressed="' + jamState.tones + '">Chord tones</button><button type="button" class="btn small" data-a="coach" aria-pressed="' + jamState.coach + '">Phrase coach</button><span class="jm-clock note"></span></div>' +
      '<div class="jam-now"><div class="jam-ch"><small>Now</small><span class="jm-now">' + esc(Gtr.pretty([].concat(chart[0])[0])) + '</span></div><div class="jam-next"><small>Next</small><span class="jm-next">' + esc(Gtr.pretty([].concat(chart[1 % chart.length])[0])) + '</span></div><div><div class="beats">' + [0, 1, 2, 3].map(function (b) { return '<span class="beat" data-b="' + b + '"></span>'; }).join('') + '</div><div class="jm-coach" style="margin-top:10px"></div></div></div>' +
      '<div class="jam-bars">' + chart.map(function (c, i) { return '<div data-bar="' + i + '">' + esc([].concat(c).map(Gtr.pretty).join(' ')) + '<i></i></div>'; }).join('') + '</div>' +
      '<h4 style="margin-top:16px">Solo with</h4><div class="ctl">' + seg(j.scales.map(function (s, i) { return [i, Gtr.pretty(key) + ' ' + s[1].charAt(0).toLowerCase() + s[1].slice(1)]; }), jamState.scaleI, 'sc') + '</div><div class="jm-neck"></div></div>' +
      '<h3>Ideas for this track</h3><ul class="jm-ideas"></ul>';
    nk = makeNeck($1('.jm-neck', el), { key: key, scale: sc[0], box: jamState.box, lock: true, noPlay: true });
    var ideas = LICKS.filter(function (l) { return l.jam === j.id; });
    $1('.jm-ideas', el).innerHTML = (ideas.length ? '<li>Licks written for this track: ' + ideas.map(function (l) { return '<a href="#lick/' + l.id + '">' + esc(l.name) + '</a>'; }).join(', ') + '.</li>' : '') +
      '<li>Start with ' + esc(scaleLabel(key, sc[0])) + ', box ' + (jamState.box || 1) + '. Change boxes every chorus.</li><li>Play a phrase, then rest as long as you played.</li>' + (j.chart.length === 12 ? '<li>In bars 11 and 12 (the turnaround), end your phrase on the root or the 5th.</li>' : '<li>Switch on Chord tones and land on a green note when each chord arrives.</li>');
    function stop() {
      if (band) { band.stop(); band = null; logSession(Date.now() - startT, 'Jam: ' + j.name); }
      var b = $1('[data-a=go]', el); if (b) b.textContent = 'Start';
      $('.jam-bars div', el).forEach(function (d) { d.classList.remove('on'); $1('i', d).style.width = 0; });
      $('.beat', el).forEach(function (d) { d.className = 'beat'; }); $1('.jm-coach', el).innerHTML = '';
      if (jamState.tones) nk.setChord([].concat(chart[0])[0]); else nk.setChord(null);
    }
    var clockT = 0;
    function go() {
      stop(); startT = Date.now(); $1('[data-a=go]', el).textContent = 'Stop';
      band = Snd.band(chart, bpm, j.feel, function (bar, beat) {
        $('.beat', el).forEach(function (d, i) { d.className = 'beat' + (i === beat ? (beat === 0 ? ' one' : ' on') : ''); });
        if (bar < 0) { $1('.jm-now', el).textContent = 'Count ' + (beat + 1); return; }
        var n = bar % chart.length, sym = band.chordAt(bar, beat); curSym = sym; var nxt = [].concat(chart[(n + 1) % chart.length])[0];
        $1('.jm-now', el).textContent = Gtr.pretty(sym); $1('.jm-next', el).textContent = Gtr.pretty(nxt);
        $('.jam-bars div', el).forEach(function (d, i) { d.classList.toggle('on', i === n); $1('i', d).style.width = i === n ? ((beat + 1) * 25) + '%' : 0; });
        if (jamState.tones && (beat === 0 || Array.isArray(chart[n]))) nk.setChord(sym);
        if (jamState.coach) { var you = Math.floor(bar / 2) % 2 === 1; $1('.jm-coach', el).innerHTML = '<span class="coach ' + (you ? 'you' : 'band') + '">' + (you ? 'You play' : 'Band: listen') + '</span>'; }
        $1('.jm-clock', el).textContent = clock(Date.now() - startT);
      });
    }
    el.onclick = function (e) {
      var t = e.target.closest('[data-a],[data-sc]'); if (!t) return;
      var a = t.getAttribute('data-a');
      if (a === 'go') { if (band) stop(); else go(); }
      else if (a === 'tones') { jamState.tones = !jamState.tones; t.setAttribute('aria-pressed', String(jamState.tones)); if (!jamState.tones) nk.setChord(null); else nk.setChord(band && curSym ? curSym : [].concat(chart[0])[0]); }
      else if (a === 'coach') { jamState.coach = !jamState.coach; t.setAttribute('aria-pressed', String(jamState.coach)); if (!jamState.coach) $1('.jm-coach', el).innerHTML = ''; }
      else if (t.hasAttribute('data-sc')) { jamState.scaleI = +t.getAttribute('data-sc'); setSeg(el, 'sc', jamState.scaleI); nk.set('scale', j.scales[jamState.scaleI][0]); }
    };
    el.onchange = function (e) {
      if (e.target.classList.contains('jm-track')) { stop(); store.jamId = e.target.value; save(); location.hash = '#jam/' + e.target.value; }
      else if (e.target.classList.contains('jm-key')) { stop(); jamState.shift = (Gtr.pc(e.target.value) - Gtr.pc(j.key) + 12) % 12; renderJam(); }
      else if (e.target.classList.contains('jm-bpm')) { jamState.bpm = +e.target.value; if (band) { bpm = jamState.bpm; go(); } }
    };
    el.oninput = function (e) { if (e.target.classList.contains('jm-bpm')) { $1('.jm-bpmv', el).textContent = e.target.value; bpm = +e.target.value; } };
    $1('.jm-neck', el).addEventListener('click', function (e) { var b = e.target.closest('[data-box]'); if (b) jamState.box = +b.getAttribute('data-box'); });
    if (jamState.tones) nk.setChord([].concat(chart[0])[0]);
    leaving.push(stop);
  }

  /* ---------- quizzes and trainers ---------- */
  function qstat(k) { return store.quiz[k] || (store.quiz[k] = { r: 0, n: 0, run: 0, best: 0 }); }
  function score(k, right) { var q = qstat(k); q.n++; if (right) { q.r++; q.run++; q.best = Math.max(q.best, q.run); } else q.run = 0; touchDay(); save(); }
  function statsLine(k) { var q = qstat(k); return q.n ? q.r + ' of ' + q.n + ' right · streak ' + q.run + ' · best ' + q.best : 'No answers yet'; }

  function makeQuiz(el, kind, title) {
    var opts = { scope: 'box1', set: 'pent', len: 3 };
    var head = '<div class="w quiz"><h4>' + esc(title) + '</h4><p class="note qz-stats"></p>';
    if (kind === 'boxnote') head += '<div class="ctl">' + seg([['box1', 'A minor box 1'], ['abox', 'All boxes in A'], ['any', 'Any key']], opts.scope, 'scope') + '</div>';
    if (kind === 'degree') head += '<div class="ctl">' + seg([['pent', '1 2 3 5 6'], ['minor', '1 ♭3 4 5 ♭7'], ['all', 'All twelve']], opts.set, 'set') + '</div>';
    if (kind === 'echo') head += '<div class="ctl">' + seg([[3, '3 notes'], [4, '4 notes'], [5, '5 notes']], opts.len, 'len') + '<button type="button" class="btn small" data-a="mic" aria-pressed="false">Listen with microphone</button></div>';
    el.innerHTML = head + '<div class="qz-body"></div></div>';
    var body = $1('.qz-body', el), statsEl = $1('.qz-stats', el), q = null;
    function stats() { statsEl.textContent = statsLine(kind); }
    function answer(btn, right, after) {
      $('.opts button', body).forEach(function (b) { b.disabled = true; if (b.getAttribute('data-right') === '1') b.classList.add('right'); });
      if (!right) btn.classList.add('wrong');
      score(kind, right); stats(); if (after) after(right);
      $1('.qz-next', body).hidden = false; $1('.qz-next', body).focus();
    }
    var nextBtn = '<p class="row" style="margin-top:12px"><button type="button" class="btn small primary qz-next" hidden>Next</button></p>';

    function boxnote() {
      var key = opts.scope === 'any' ? pick(['A', 'E', 'G', 'C', 'D', 'B', 'F#', 'F', 'Bb']) : 'A', box = opts.scope === 'box1' ? 1 : 1 + Math.floor(Math.random() * 5);
      var r = boxRange(key, 'minpent', box), d = pick(r.pos), flats = Gtr.useFlats(key);
      var names = Gtr.SCALES.minpent.iv.map(function (i) { return Gtr.name(Gtr.pc(key) + i, flats); }), right = Gtr.name(d.midi, flats);
      var dots = r.pos.map(function (x) { return { s: x.s, f: x.f, cls: x === d ? 'ask' : 'ghost', label: x === d ? '?' : '' }; });
      body.innerHTML = '<p>' + kname(key) + ' minor pentatonic, box ' + box + '. Which note is marked?</p><div class="fb-wrap">' + Gtr.board(dots, { from: r.from, to: r.to }) + '</div><div class="opts three" style="margin-top:10px">' + names.map(function (n) { return '<button type="button" data-right="' + (n === right ? 1 : 0) + '">' + Gtr.pretty(n) + '</button>'; }).join('') + '</div>' + nextBtn;
      body.onclick = function (e) { var b = e.target.closest('.opts button'); if (b && !b.disabled) answer(b, b.getAttribute('data-right') === '1', function () { Snd.note(d.midi, 0.8); }); if (e.target.closest('.qz-next')) boxnote(); };
    }
    function boxfind() {
      var major = Math.random() < 0.35, key = pick(Gtr.KEYS), box = major ? 1 : 1 + Math.floor(Math.random() * 5);
      var r = boxRange(key, major ? 'majpent' : 'minpent', box), f = r.pos[0].f, cands = [f];
      [-3, 3, -2, 2, 5, -5, 1, -1].forEach(function (d) { var x = f + d; if (x >= 0 && x <= 17 && cands.length < 4 && cands.every(function (c) { return Math.abs(c - x) % 12 !== 0; })) cands.push(x); });
      cands = shuffle(cands);
      body.innerHTML = '<p class="big-q" style="font-size:1.6rem">' + kname(key) + ' ' + (major ? 'major pentatonic' : 'minor pentatonic, box ' + box) + '</p><p>' + (major ? 'Its box 1 shape (the relative minor box) starts on which fret of the low E string?' : 'The box starts on which fret of the low E string?') + '</p><div class="opts">' + cands.map(function (c) { return '<button type="button" data-right="' + (c === f ? 1 : 0) + '">Fret ' + c + '</button>'; }).join('') + '</div><div class="qz-show fb-wrap" style="margin-top:10px"></div>' + nextBtn;
      body.onclick = function (e) {
        var b = e.target.closest('.opts button');
        if (b && !b.disabled) answer(b, b.getAttribute('data-right') === '1', function () { $1('.qz-show', body).innerHTML = Gtr.board(r.pos.map(function (d) { return { s: d.s, f: d.f, cls: d.root ? 'root' : 'tone', label: d.deg }; }), { from: r.from, to: r.to }); });
        if (e.target.closest('.qz-next')) boxfind();
      };
    }
    var DEGSETS = { pent: [0, 2, 4, 7, 9], minor: [0, 3, 5, 7, 10], all: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] };
    function degree() {
      var set = DEGSETS[opts.set], key = 52 + Math.floor(Math.random() * 7), iv = pick(set), up = Math.random() < 0.5 ? 12 : 0, m = key + iv + up;
      var ch = opts.set === 'minor' ? [key, key + 7, key + 12, key + 15] : [key, key + 7, key + 12, key + 16];
      function hear() { Snd.cleanChord(ch, 0, 1.4); Snd.cleanNote(m, 1.5, 1.4); }
      body.innerHTML = '<p>The chord sets the key. Which scale degree is the note after it?</p><p class="row"><button type="button" class="btn small" data-a="again">Hear it again</button><button type="button" class="btn small" data-a="root">Hear the root</button></p><div class="opts' + (set.length > 6 ? ' three' : ' three') + '">' + set.map(function (i) { return '<button type="button" data-right="' + (i === iv ? 1 : 0) + '">' + Gtr.DEG[i] + '</button>'; }).join('') + '</div>' + nextBtn;
      body.onclick = function (e) {
        var b = e.target.closest('.opts button'), a = e.target.closest('[data-a]');
        if (b && !b.disabled) answer(b, b.getAttribute('data-right') === '1', function () { Snd.cleanNote(key + up, 0, 0.8); Snd.cleanNote(m, 0.6, 1); });
        if (a && a.getAttribute('data-a') === 'again') hear();
        if (a && a.getAttribute('data-a') === 'root') Snd.cleanNote(key + up, 0, 1);
        if (e.target.closest('.qz-next')) degree();
      };
      hear();
    }
    /* echo: a short phrase from A minor pentatonic box 1, played back by ear */
    var micOn = false, micCb = null;
    function echo() {
      var pos = Gtr.position('A', 'minpent', 1), i = 2 + Math.floor(Math.random() * 6), seq = [pos[i]];
      while (seq.length < opts.len) { i = Math.max(0, Math.min(pos.length - 1, i + pick([-2, -1, -1, 1, 1, 2]))); if (pos[i] !== seq[seq.length - 1]) seq.push(pos[i]); }
      if (Math.random() < 0.6) { var roots = pos.filter(function (d) { return d.root; }); seq[seq.length - 1] = roots.reduce(function (a, b) { return Math.abs(b.midi - seq[seq.length - 2].midi) < Math.abs(a.midi - seq[seq.length - 2].midi) ? b : a; }); if (seq[seq.length - 1] === seq[seq.length - 2]) seq.pop(); }
      var tab = seq.map(function (d, k) { return d.s + ':' + d.f + (k === seq.length - 1 ? 'h' : 'q'); }).join(' '), p = Gtr.parseTab(tab), got = [], hold = { m: null, n: 0 }, done = false;
      function hear() { Snd.setDrive(false); Snd.playTab(p, 84, null, function () { Snd.setDrive(true); }); }
      body.innerHTML = '<p>A short phrase in A minor pentatonic, box 1, starting somewhere near the middle of the box. Listen, then play it back on your guitar.' + (micOn ? ' The microphone is listening.' : '') + '</p>' +
        '<p class="row"><button type="button" class="btn small" data-a="again">Hear it again</button><button type="button" class="btn small" data-a="hint">First note</button><button type="button" class="btn small" data-a="show">Show me</button></p><p class="ec-heard note" style="min-height:1.5em"></p><div class="ec-tab lk-tab"></div>' +
        '<p class="row ec-self" hidden><button type="button" class="btn small" data-a="miss">I missed it</button><button type="button" class="btn small primary" data-a="got">I got it</button></p>' + nextBtn;
      var heard = $1('.ec-heard', body);
      function show() { $1('.ec-tab', body).innerHTML = Gtr.tabSvg(p, { width: 420, stretch: false }).map(function (s) { return s.svg; }).join(''); }
      function finish(right) { if (done) return; done = true; score(kind, right); stats(); show(); $1('.ec-self', body).hidden = true; $1('.qz-next', body).hidden = false; heard.textContent = right ? 'Yes, that is it.' : heard.textContent; }
      if (micCb) Mic.off(micCb);
      micCb = function (hz) {
        if (done || !hz) { hold.n = 0; return; }
        var nn = Gtr.nearest(hz); if (Math.abs(nn.cents) > 40) return;
        if (nn.midi === hold.m) hold.n++; else { hold.m = nn.midi; hold.n = 1; }
        if (hold.n === 3 && (!got.length || got[got.length - 1] !== nn.midi || hold.fresh)) {
          got.push(nn.midi); hold.fresh = false;
          heard.textContent = 'Heard: ' + got.map(function (x) { return Gtr.pretty(Gtr.name(x)); }).join(' ');
          var want = seq.map(function (d) { return d.midi % 12; }), have = got.slice(-want.length).map(function (x) { return x % 12; });
          if (have.length === want.length && have.every(function (x, k) { return x === want[k]; })) finish(true);
        }
      };
      if (micOn) Mic.on(micCb).catch(function () {});
      body.onclick = function (e) {
        var a = e.target.closest('[data-a]'); if (e.target.closest('.qz-next')) { echo(); return; } if (!a) return;
        var k = a.getAttribute('data-a');
        if (k === 'again') hear();
        if (k === 'hint') { Snd.cleanNote(seq[0].midi, 0, 1); heard.textContent = 'It starts on ' + Gtr.pretty(Gtr.name(seq[0].midi)) + ' (string ' + seq[0].s + ', fret ' + seq[0].f + ').'; }
        if (k === 'show') { show(); $1('.ec-self', body).hidden = false; }
        if (k === 'got') finish(true);
        if (k === 'miss') finish(false);
      };
      setTimeout(hear, 200);
    }
    var run = { boxnote: boxnote, boxfind: boxfind, degree: degree, echo: echo }[kind];
    el.addEventListener('click', function (e) {
      var t = e.target.closest('[data-scope],[data-set],[data-len],[data-a=mic]'); if (!t || !el.contains(t)) return;
      if (t.hasAttribute('data-scope')) { opts.scope = t.getAttribute('data-scope'); setSeg(el, 'scope', opts.scope); run(); }
      else if (t.hasAttribute('data-set')) { opts.set = t.getAttribute('data-set'); setSeg(el, 'set', opts.set); run(); }
      else if (t.hasAttribute('data-len')) { opts.len = +t.getAttribute('data-len'); setSeg(el, 'len', opts.len); run(); }
      else if (t.getAttribute('data-a') === 'mic') {
        micOn = !micOn; t.setAttribute('aria-pressed', String(micOn));
        if (micOn) Mic.on(micCb).catch(function () { micOn = false; t.setAttribute('aria-pressed', 'false'); t.textContent = 'No microphone available'; });
        else if (micCb) Mic.off(micCb);
      }
    });
    leaving.push(function () { if (micCb) Mic.off(micCb); micOn = false; var b = $1('[data-a=mic]', el); if (b) b.setAttribute('aria-pressed', 'false'); });
    stats();
    if (kind === 'degree' || kind === 'echo') { body.innerHTML = '<button type="button" class="btn primary qz-start">Start</button>'; body.onclick = function (e) { if (e.target.closest('.qz-start')) run(); }; }
    else run();
  }

  /* ---------- small widgets ---------- */
  function videos(el, level) {
    var list = DATA.videos.filter(function (v) { return v.level === level; });
    el.innerHTML = '<h3>Watch</h3><div class="vids">' + list.map(function (v) {
      var id = 'v:' + v.q, seen = store.watched[id];
      return '<div class="vid' + (seen ? ' seen' : '') + '"><a href="https://www.youtube.com/results?search_query=' + encodeURIComponent(v.q) + '" target="_blank" rel="noopener"><span class="ic"></span><span><b>' + esc(v.t) + '</b><span>YouTube search, opens in a new tab</span></span></a><label><input type="checkbox" data-v="' + esc(id) + '"' + (seen ? ' checked' : '') + '>Seen</label></div>';
    }).join('') + '</div>';
    el.addEventListener('change', function (e) { var id = e.target.getAttribute('data-v'); if (!id) return; store.watched[id] = e.target.checked ? 1 : 0; save(); e.target.closest('.vid').classList.toggle('seen', e.target.checked); });
  }
  function jamlink(el, id) {
    var j = JAM[id];
    el.innerHTML = '<div class="drill"><h4>Backing track: ' + esc(j.name) + '</h4><p style="margin:4px 0 10px">' + esc(j.about) + '</p><a class="btn small primary" href="#jam/' + id + '">Open the backing track</a></div>';
  }
  function licksWidget(el, level) { el.innerHTML = '<div class="lickgrid">' + LICKS.filter(function (l) { return l.level === level; }).map(card).join('') + '</div>'; }

  function widgets(root) {
    $('[data-w]', root).forEach(function (w) {
      var k = w.getAttribute('data-w');
      if (k === 'neck') makeNeck(w, { key: w.getAttribute('data-key'), scale: w.getAttribute('data-scale'), box: +w.getAttribute('data-box'), lock: !!w.getAttribute('data-lock'), full: !!w.getAttribute('data-full') });
      else if (k === 'lick') makeLick(w, LICK[w.getAttribute('data-id')]);
      else if (k === 'licks') licksWidget(w, +w.getAttribute('data-level'));
      else if (k === 'jamlink') jamlink(w, w.getAttribute('data-id'));
      else if (k === 'videos') videos(w, +w.getAttribute('data-level'));
      else if (k === 'quiz') makeQuiz(w, w.getAttribute('data-kind'), w.getAttribute('data-title'));
    });
  }

  /* ---------- gates ---------- */
  $('.gate input[type=checkbox]').forEach(function (i) {
    i.checked = !!store.checks[i.id];
    i.addEventListener('change', function () { store.checks[i.id] = i.checked ? 1 : 0; touchDay(); save(); levelNav(); });
  });
  function levelNav() {
    for (var l = 0; l <= 6; l++) {
      var v = $1('[data-view="level-' + l + '"]'), nav = $1('.lvnav', v), pg = $1('.pager', v);
      if (!nav) { nav = document.createElement('nav'); nav.className = 'lvnav'; nav.setAttribute('aria-label', 'Levels'); v.insertBefore(nav, v.firstChild); }
      nav.innerHTML = LEVELS.map(function (x, i) { return '<a href="#level-' + i + '" class="' + (i === l ? 'on' : '') + (levelDone(i) ? ' done' : '') + '">' + i + ' · ' + x[0] + '</a>'; }).join('');
      if (!pg) { pg = document.createElement('div'); pg.className = 'pager'; v.appendChild(pg); }
      pg.innerHTML = (l > 0 ? '<a class="btn" href="#level-' + (l - 1) + '">← Level ' + (l - 1) + '</a>' : '<span></span>') + (l < 6 ? '<a class="btn primary" href="#level-' + (l + 1) + '">Level ' + (l + 1) + ' →</a>' : '<a class="btn primary" href="#jam">Go jam</a>');
    }
  }

  /* ---------- practice ---------- */
  var watch = { on: false, t0: 0, acc: 0, iv: 0 };
  function watchMs() { return watch.acc + (watch.on ? Date.now() - watch.t0 : 0); }
  function renderPractice() {
    var el = document.getElementById('practice');
    var drills = LICKS.filter(function (l) { return l.kind === 'drill'; });
    var trend = '', max = 1, days = [];
    for (var k = 13; k >= 0; k--) { var d = daysAgo(k), m = msOn(d); days.push([d, m]); max = Math.max(max, m); }
    trend = '<svg viewBox="0 0 280 70" class="trend-svg" style="width:100%;max-width:420px;height:auto">' + days.map(function (x, i) { var h = Math.round(56 * x[1] / max); return '<rect x="' + (i * 20 + 2) + '" y="' + (60 - h) + '" width="15" height="' + Math.max(h, 1) + '" rx="2" fill="' + (x[1] ? 'var(--accent)' : 'var(--line)') + '"/>'; }).join('') + '<text x="2" y="69" font-size="8" fill="currentColor" opacity=".6">2 weeks ago</text><text x="278" y="69" font-size="8" text-anchor="end" fill="currentColor" opacity=".6">today</text></svg>';
    el.innerHTML = '<div class="w"><h4>Practice timer</h4><button type="button" class="pad pr-pad">' + clock(watchMs()) + '<small>Tap to start, tap to pause</small></button><p class="row" style="margin-top:10px"><button type="button" class="btn small primary" data-a="log">Log this session</button><button type="button" class="btn small" data-a="reset">Reset</button></p></div>' +
      '<div class="tiles"><div><b>' + streak() + '</b><span>Day streak</span></div><div><b>' + hours(weekMs()) + '</b><span>This week</span></div><div><b>' + hours(store.sessions.reduce(function (a, s) { return a + s.ms; }, 0)) + '</b><span>All time</span></div></div>' +
      '<div class="w trend"><h4>Last two weeks</h4>' + trend + '</div>' +
      '<h3>A 30-minute session</h3><ol><li><b>5 min, hands.</b> "One finger per fret", then your current box up and down, with a metronome.</li><li><b>5 min, ears.</b> One round of Echo or Hear the degree.</li><li><b>10 min, licks.</b> One new lick at slow tempo, two old ones at full tempo.</li><li><b>10 min, jam.</b> One backing track. Use the licks, leave space, finish on a root.</li></ol>' +
      '<h3>Clean tempo</h3><p class="note">The fastest tempo at which each exercise is clean and relaxed. Nudge it up by 5 when it feels easy for a week.</p><div class="scroll"><table class="plain">' + drills.map(function (l) { var v = store.tempo['clean:' + l.id] || 0; return '<tr><td>' + (v ? v + ' bpm' : '–') + '</td><td><a href="#lick/' + l.id + '">' + esc(l.name) + '</a></td><td style="white-space:nowrap"><button type="button" class="btn small" data-ct="' + l.id + '" data-d="-5">−5</button> <button type="button" class="btn small" data-ct="' + l.id + '" data-d="5">+5</button></td></tr>'; }).join('') + '</table></div>' +
      '<h3>Sessions</h3><ul class="chips">' + (store.sessions.length ? store.sessions.slice(-12).reverse().map(function (s) { return '<li>' + s.d.slice(5) + ' · ' + Math.max(1, Math.round(s.ms / 60000)) + ' min · ' + esc(s.w) + '</li>'; }).join('') : '<li class="empty">Nothing logged yet. Jam minutes are logged on their own.</li>') + '</ul>';
    var pad = $1('.pr-pad', el);
    function tick() { pad.firstChild.nodeValue = clock(watchMs()); }
    clearInterval(watch.iv); if (watch.on) { pad.classList.add('running'); watch.iv = setInterval(tick, 250); }
    el.onclick = function (e) {
      if (e.target.closest('.pr-pad')) { if (watch.on) { watch.acc += Date.now() - watch.t0; watch.on = false; clearInterval(watch.iv); pad.classList.remove('running'); } else { watch.t0 = Date.now(); watch.on = true; pad.classList.add('running'); watch.iv = setInterval(tick, 250); } tick(); return; }
      var a = e.target.closest('[data-a]'), c = e.target.closest('[data-ct]');
      if (a && a.getAttribute('data-a') === 'log') { var ms = watchMs(); if (ms < 20000) { pad.querySelector('small').textContent = 'Practise a little longer before logging'; return; } logSession(ms, 'Practice'); watch = { on: false, t0: 0, acc: 0, iv: 0 }; renderPractice(); }
      if (a && a.getAttribute('data-a') === 'reset') { watch = { on: false, t0: 0, acc: 0, iv: 0 }; renderPractice(); }
      if (c) { var id = 'clean:' + c.getAttribute('data-ct'), v = store.tempo[id] || LICK[c.getAttribute('data-ct')].bpm; store.tempo[id] = Math.max(30, v + (store.tempo[id] ? +c.getAttribute('data-d') : 0)); touchDay(); save(); renderPractice(); }
    };
  }

  /* ---------- home ---------- */
  function renderHome() {
    var cur = currentLevel(), got = LICKS.filter(function (l) { return lstat(l.id) === 2; }).length, done = [0, 1, 2, 3, 4, 5, 6].filter(levelDone).length;
    var nextLick = LICKS.filter(function (l) { return l.level <= cur && lstat(l.id) < 2; })[0] || LICKS[0];
    var jamId = { 0: 'blues-a', 1: 'blues-a', 2: 'worship-g', 3: 'rock-am', 4: 'blues-e-slow', 5: 'worship-g', 6: 'worship-g' }[cur];
    document.getElementById('home').innerHTML =
      '<div class="hero"><div><div class="kicker">Lead guitar for rhythm players</div><h1>Solo with confidence</h1><p>You can already carry a band. This course adds the other half: the pentatonic boxes across the whole neck, licks in tab, bends and vibrato, phrasing, chord tones, and the fills that make a worship band sound finished. Seven levels, a backing band that never gets tired, and drills for your ear.</p>' +
      '<p class="row"><a class="btn primary" href="#level-' + cur + '">Continue Level ' + cur + '</a><a class="btn" href="#jam">Jam</a><a class="btn" href="#licks">Licks</a><a class="btn" href="#train">Train</a></p></div><div class="pic"><img src="icon.svg" width="92" height="92" alt=""></div></div>' +
      '<div class="tiles"><div><b>' + streak() + '</b><span>Day streak</span></div><div><b>' + hours(weekMs()) + '</b><span>This week</span></div><div><b>' + got + '/' + LICKS.length + '</b><span>Licks owned</span></div><div><b>' + done + '/7</b><span>Levels</span></div></div>' +
      '<h3>Today, 30 minutes</h3><div class="plan3"><div class="card"><b class="t">10 min · Hands</b><h4>Box and drill</h4><p>Warm up with the chromatic drill, then your current box with a metronome.</p><a class="btn small" href="#neck">The neck</a></div>' +
      '<div class="card"><b class="t">10 min · Vocabulary</b><h4>' + esc(nextLick.name) + '</h4><p>Slow tempo, loop it, then mark it when it is yours.</p><a class="btn small" href="#lick/' + nextLick.id + '">Open the lick</a></div>' +
      '<div class="card"><b class="t">10 min · Music</b><h4>' + esc(JAM[jamId].name) + '</h4><p>Use what you know. Leave space. End on a root.</p><a class="btn small" href="#jam/' + jamId + '">Start the band</a></div></div>' +
      '<h3>The path</h3><div class="ladder">' + LEVELS.map(function (x, i) {
        var pct = Math.round(levelPct(i) * 100);
        return '<a href="#level-' + i + '" class="' + (levelDone(i) ? 'done' : '') + (i === cur ? ' cur' : '') + '"><span class="num">' + (levelDone(i) ? '✓' : i) + '</span><span><b>' + x[0] + '</b><small>' + x[1] + '</small><span class="meter"><i style="width:' + pct + '%"></i></span></span><span class="goal">' + pct + '%</span></a>';
      }).join('') + '</div>';
  }

  /* ---------- router ---------- */
  var view = null;
  function route() {
    var h = (location.hash || '#home').slice(1), parts = h.split('/'), v = parts[0];
    if (v === 'lick') { if (view == null) { show('licks'); } openLick(parts[1]); return; }
    if (!$1('[data-view="' + v + '"]')) v = 'home';
    leave(); if (modal.classList.contains('on')) { if (modalStop) modalStop(); modalStop = null; modal.classList.remove('on', 'wide'); modalBody.innerHTML = ''; }
    show(v);
    if (v === 'jam') renderJam(parts[1]);
    window.scrollTo(0, 0);
  }
  function show(v) {
    view = v;
    $('.view').forEach(function (s) { s.classList.toggle('on', s.getAttribute('data-view') === v); });
    var tab = /^level-/.test(v) ? 'level' : v;
    $('nav.tabs a').forEach(function (a) { a.classList.toggle('on', a.getAttribute('data-tab') === tab); });
    var lv = /^level-(\d)/.exec(v); if (lv) $1('nav.tabs a[data-tab=level]').setAttribute('href', '#level-' + lv[1]);
    var sec = $1('[data-view="' + v + '"]');
    widgetsFresh(sec);
    if (v === 'home') renderHome();
    if (v === 'licks') renderLibrary();
    if (v === 'practice') renderPractice();
    refreshCards();
  }
  function widgetsFresh(sec) {
    /* fresh nodes each visit, so old listeners and players are dropped */
    $('[data-w]', sec).forEach(function (w) { var n = w.cloneNode(false); w.parentNode.replaceChild(n, w); });
    widgets(sec);
  }
  window.addEventListener('hashchange', route);
  levelNav();
  route();
})();
