/* Engine for the lead guitar course: note maths, scales and the five boxes,
   chords, tab parsing and drawing, the fretboard drawing, and pitch detection.
   No dependencies. Strings are numbered the way tab numbers them: 1 is the
   high E, 6 is the low E. */
(function (root) {
  'use strict';

  var SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  var FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  var FLATKEY = { F: 1, Bb: 1, Eb: 1, Ab: 1, Db: 1, Gb: 1 };
  var TUNING = [64, 59, 55, 50, 45, 40];
  var DEG = ['1', '♭2', '2', '♭3', '3', '4', '♭5', '5', '♭6', '6', '♭7', '7'];
  var KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

  function pc(name) {
    var m = /^([A-G])([#b]?)/.exec(name); if (!m) return null;
    var n = SHARP.indexOf(m[1]); if (m[2] === '#') n++; if (m[2] === 'b') n--;
    return (n + 12) % 12;
  }
  function useFlats(key) { return !!FLATKEY[key]; }
  function name(p, flats) { p = ((p % 12) + 12) % 12; return (flats ? FLAT : SHARP)[p]; }
  function pretty(s) { return String(s).replace(/^([A-G])#/, '$1♯').replace(/^([A-G])b/, '$1♭'); }
  function midiAt(s, f) { return TUNING[s - 1] + f; }
  function freq(m, cents) { return 440 * Math.pow(2, (m - 69 + (cents || 0) / 100) / 12); }
  function nearest(hz) { var m = 69 + 12 * Math.log(hz / 440) / Math.LN2, r = Math.round(m); return { midi: r, cents: (m - r) * 100 }; }
  function octaveName(m, flats) { return name(m % 12, flats) + (Math.floor(m / 12) - 1); }

  /* ---------- scales ---------- */
  var SCALES = {
    minpent: { name: 'Minor pentatonic', iv: [0, 3, 5, 7, 10], minor: true },
    majpent: { name: 'Major pentatonic', iv: [0, 2, 4, 7, 9], minor: false },
    blues: { name: 'Blues scale', iv: [0, 3, 5, 6, 7, 10], minor: true },
    majblues: { name: 'Major blues', iv: [0, 2, 3, 4, 7, 9], minor: false },
    major: { name: 'Major scale', iv: [0, 2, 4, 5, 7, 9, 11], minor: false },
    mixo: { name: 'Mixolydian', iv: [0, 2, 4, 5, 7, 9, 10], minor: false },
    dorian: { name: 'Dorian', iv: [0, 2, 3, 5, 7, 9, 10], minor: true },
    minor: { name: 'Natural minor', iv: [0, 2, 3, 5, 7, 8, 10], minor: true }
  };
  var MINPENT = SCALES.minpent.iv;
  /* the minor pentatonic whose five shapes a scale borrows */
  function pentRoot(key, scale) { var k = pc(key); return SCALES[scale].minor ? k : (k + 9) % 12; }
  function inScale(p, key, scale) { return SCALES[scale].iv.indexOf(((p - pc(key)) % 12 + 12) % 12) >= 0; }
  function degree(p, key) { return DEG[((p - pc(key)) % 12 + 12) % 12]; }

  /* Box n (1-5) of a minor pentatonic: start on the low E string at scale step n,
     then two notes on every string going up. This produces the five standard shapes. */
  function pentBox(root, n, high) {
    var start = (root + MINPENT[n - 1]) % 12, f = ((start - 40) % 12 + 12) % 12;
    if (high == null) high = f < 2;
    if (high && f + 12 <= 17) f += 12;
    var pitches = [], m = 40 + f, k = MINPENT.indexOf(((m - root) % 12 + 12) % 12), out = [];
    while (pitches.length < 12) { pitches.push(m); k = (k + 1) % 5; var nx = root + MINPENT[k]; while (nx <= m) nx += 12; m = nx; }
    pitches.forEach(function (p, i) { var s = 6 - Math.floor(i / 2); out.push({ s: s, f: p - TUNING[s - 1], midi: p }); });
    return out;
  }
  /* A scale in one box position: the pentatonic box plus the scale's extra notes nearby. */
  function position(key, scale, n, high) {
    var root = pentRoot(key, scale), box = pentBox(root, n, high), k = pc(key), sc = SCALES[scale];
    var pent = box.map(function (d) { return { s: d.s, f: d.f, midi: d.midi, core: true }; });
    if (sc.iv.length === 5 && (scale === 'minpent' || scale === 'majpent')) return label(pent, k);
    var lo = Math.min.apply(null, box.map(function (d) { return d.f; })), hi = Math.max.apply(null, box.map(function (d) { return d.f; })), mid = (lo + hi) / 2;
    var have = {}; pent.forEach(function (d) { have[d.midi] = 1; });
    var pentPcs = box.map(function (d) { return d.midi % 12; });
    var cands = {};
    for (var s = 1; s <= 6; s++) for (var f = Math.max(0, lo - 1); f <= hi + 1; f++) {
      var m = TUNING[s - 1] + f, p = m % 12;
      if (pentPcs.indexOf(p) >= 0 || !inScale(p, key, scale) || have[m]) continue;
      if (m < box[0].midi - 2 || m > box[11].midi + 2) continue;
      var c = { s: s, f: f, midi: m, core: false }, prev = cands[m];
      if (!prev || Math.abs(f - mid) < Math.abs(prev.f - mid)) cands[m] = c;
    }
    Object.keys(cands).forEach(function (m) { pent.push(cands[m]); });
    /* drop scale notes that are not in this scale (major-key boxes keep all five pentatonic notes; they are all in the scale) */
    pent = pent.filter(function (d) { return inScale(d.midi % 12, key, scale); });
    pent.sort(function (a, b) { return a.midi - b.midi; });
    return label(pent, k);
  }
  function label(list, k) { list.forEach(function (d) { d.deg = DEG[((d.midi - k) % 12 + 12) % 12]; d.root = (d.midi - k) % 12 === 0; }); return list; }
  /* Every note of a scale across a range of frets */
  function allNotes(key, scale, from, to) {
    var out = [], k = pc(key);
    for (var s = 1; s <= 6; s++) for (var f = from; f <= to; f++) { var m = TUNING[s - 1] + f; if (inScale(m % 12, key, scale)) out.push({ s: s, f: f, midi: m }); }
    return label(out, k);
  }
  /* The CAGED chord shape that each minor pentatonic box sits around */
  var BOXSHAPE = { 1: 'E-shape (Em)', 2: 'D-shape (Dm)', 3: 'C-shape (Cm)', 4: 'A-shape (Am)', 5: 'G-shape (Gm)' };

  /* ---------- chords ---------- */
  var QUAL = { '': [0, 4, 7], m: [0, 3, 7], '7': [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], sus4: [0, 5, 7], sus2: [0, 2, 7], '9': [0, 4, 7, 10, 14], m9: [0, 3, 7, 10, 14], add9: [0, 4, 7, 14], '5': [0, 7], '6': [0, 4, 7, 9] };
  function chord(sym) {
    var m = /^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/.exec(sym); if (!m) throw new Error('Bad chord ' + sym);
    var q = QUAL[m[2]]; if (!q) throw new Error('Bad chord quality ' + sym);
    var r = pc(m[1]);
    return { sym: sym, root: r, bass: m[3] ? pc(m[3]) : r, iv: q, tones: q.map(function (i) { return (r + i) % 12; }), minor: q[1] === 3 };
  }
  function transposeChord(sym, n, flats) {
    if (!n) return sym;
    return sym.replace(/^([A-G][#b]?)/, function (a) { return name(pc(a) + n, flats); }).replace(/\/([A-G][#b]?)$/, function (a, b) { return '/' + name(pc(b) + n, flats); });
  }
  function transposeKey(key, n) { return KEYS[((pc(key) + n) % 12 + 12) % 12]; }

  /* ---------- tab ----------
     Tokens, separated by spaces. `|` is a barline.
       3:7      string 3, fret 7          2:8+1:8   a double stop
       -        a rest
     After the fret, techniques:  H hammer-on, P pull-off, S slide (all from the note before),
       B1 B2 B3 bend up a half, whole or step-and-a-half,  R release the bend,  ~ vibrato.
     Then the length:  s sixteenth, t triplet eighth, e eighth, q quarter, h half, w whole, `.` dotted.
     The length carries over to the next note when it is left off. */
  var LEN = { s: 0.25, t: 1 / 3, e: 0.5, q: 1, h: 2, w: 4 };
  function parseTab(text) {
    var evs = [], bar = 0, beat = 0, last = 'e', barLens = [], err = null;
    String(text).trim().split(/\s+/).forEach(function (tok) {
      if (tok === '|') { barLens.push(beat); bar++; beat = 0; return; }
      var m = /^(-|[1-6]:\d{1,2}(?:\+[1-6]:\d{1,2})*)((?:H|P|S|B[1-3]|R|~)*)([steqhw])?(\.)?((?:H|P|S|B[1-3]|R|~)*)$/.exec(tok);
      if (!m) { err = err || ('Cannot read "' + tok + '"'); return; }
      var len = m[3] || last; last = len;
      var beats = LEN[len] * (m[4] ? 1.5 : 1), tech = (m[2] || '') + (m[5] || ''), ev = { i: evs.length, bar: bar, at: beat, beats: beats, len: len, dot: !!m[4], rest: m[1] === '-', notes: [] };
      if (!ev.rest) ev.notes = m[1].split('+').map(function (x) { var a = x.split(':'), s = +a[0], f = +a[1]; return { s: s, f: f, midi: midiAt(s, f) }; });
      ev.h = tech.indexOf('H') >= 0; ev.p = tech.indexOf('P') >= 0; ev.sl = tech.indexOf('S') >= 0; ev.r = tech.indexOf('R') >= 0; ev.v = tech.indexOf('~') >= 0;
      var b = /B([1-3])/.exec(tech); ev.bend = b ? +b[1] : 0;
      evs.push(ev); beat += beats;
    });
    barLens.push(beat);
    var t = 0; evs.forEach(function (e) { e.t = t; t += e.beats; });
    return { events: evs, bars: bar + 1, barLens: barLens, beats: t, error: err };
  }

  /* Draw tab as SVG lines ("systems") that fit a width. */
  function tabSvg(parsed, o) {
    o = o || {};
    var W = o.width || 640, gap = 13, top = 26, left = 34, pxBeat = o.pxBeat || 58, minGap = 24, H = top + gap * 5 + 30;
    var bars = []; parsed.events.forEach(function (e) { (bars[e.bar] = bars[e.bar] || []).push(e); });
    var barW = bars.map(function (evs, b) {
      var x = 14, w; (evs || []).forEach(function (e, j) { e._x = Math.max(x, 14 + e.at * pxBeat); x = e._x + Math.max(minGap, Math.min(e.beats * pxBeat, 999)); if (e.bend) x += 10; });
      w = Math.max(x, (parsed.barLens[b] || 4) * pxBeat * 0.9 + 10); return w;
    });
    var systems = [], cur = null;
    bars.forEach(function (evs, b) {
      if (!cur || cur.x + barW[b] > W - 6 && cur.bars.length) { cur = { bars: [], x: left }; systems.push(cur); }
      cur.bars.push({ b: b, x: cur.x, w: barW[b], evs: evs || [] }); cur.x += barW[b];
    });
    return systems.map(function (sys) {
      var from = Infinity, to = -1, g = [], i;
      var width = o.stretch === false ? sys.x + 2 : W;
      for (i = 0; i < 6; i++) g.push('<line x1="' + 6 + '" x2="' + (width - 1) + '" y1="' + (top + i * gap) + '" y2="' + (top + i * gap) + '" stroke="currentColor" stroke-opacity=".35" stroke-width="1"/>');
      g.push('<text x="9" y="' + (top + gap * 1.5 + 4) + '" font-size="11" font-weight="700" fill="currentColor" fill-opacity=".55" font-family="var(--mono)">T</text><text x="9" y="' + (top + gap * 2.5 + 4) + '" font-size="11" font-weight="700" fill="currentColor" fill-opacity=".55" font-family="var(--mono)">A</text><text x="9" y="' + (top + gap * 3.5 + 4) + '" font-size="11" font-weight="700" fill="currentColor" fill-opacity=".55" font-family="var(--mono)">B</text>');
      var scaleX = o.stretch === false ? 1 : (width - left) / (sys.x - left);
      var prev = null;
      sys.bars.forEach(function (bb, k) {
        var bx = left + (bb.x - left) * scaleX, bw = bb.w * scaleX;
        g.push('<line x1="' + (bx + bw) + '" x2="' + (bx + bw) + '" y1="' + top + '" y2="' + (top + gap * 5) + '" stroke="currentColor" stroke-opacity=".5"/>');
        bb.evs.forEach(function (e) {
          from = Math.min(from, e.i); to = Math.max(to, e.i);
          var x = bx + e._x * scaleX, parts = ['<g class="ev" data-i="' + e.i + '">'];
          var cnt = countLabel(e.at);
          if (cnt) parts.push('<text x="' + x + '" y="' + (top + gap * 5 + 18) + '" text-anchor="middle" font-size="10" fill="currentColor" fill-opacity="' + (/^\d$/.test(cnt) ? '.75' : '.45') + '" font-family="var(--mono)">' + cnt + '</text>');
          if (e.rest) parts.push('<text x="' + x + '" y="' + (top + gap * 2.5 + 4) + '" text-anchor="middle" font-size="12" fill="currentColor" fill-opacity=".45" font-family="var(--mono)">' + (e.beats >= 2 ? '—' : '·') + '</text>');
          var hiS = 6;
          e.notes.forEach(function (n) {
            var y = top + (n.s - 1) * gap, t = String(n.f), w = t.length * 7.4 + 5; hiS = Math.min(hiS, n.s);
            parts.push('<rect x="' + (x - w / 2) + '" y="' + (y - 7.5) + '" width="' + w + '" height="15" rx="3" fill="var(--surface)"/><text class="fn" x="' + x + '" y="' + (y + 4.5) + '" text-anchor="middle" font-size="13" font-weight="600" font-family="var(--mono)" fill="currentColor">' + t + '</text>');
            if (e.bend) {
              var bx2 = x + 8, by = y - 4, ty = top - 12;
              parts.push('<path d="M' + bx2 + ' ' + by + ' Q' + (bx2 + 10) + ' ' + by + ' ' + (bx2 + 10) + ' ' + (ty + 4) + '" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M' + (bx2 + 6.5) + ' ' + (ty + 6) + ' L' + (bx2 + 10) + ' ' + ty + ' L' + (bx2 + 13.5) + ' ' + (ty + 6) + '" fill="currentColor"/>');
              parts.push('<text x="' + (bx2 + 10) + '" y="' + (ty - 3) + '" text-anchor="middle" font-size="9.5" font-weight="700" fill="currentColor" font-family="var(--body)">' + (e.bend === 2 ? 'full' : e.bend === 1 ? '½' : '1½') + (e.r ? ' ↓' : '') + '</text>');
            }
          });
          var yTop = top + (hiS - 1) * gap;
          if (prev && (e.h || e.p) && !e.rest) {
            var px = prev.x;
            parts.push('<path d="M' + (px + 3) + ' ' + (yTop - 9) + ' Q' + ((px + x) / 2) + ' ' + (yTop - 19) + ' ' + (x - 3) + ' ' + (yTop - 9) + '" fill="none" stroke="currentColor" stroke-width="1.1" stroke-opacity=".75"/><text x="' + ((px + x) / 2) + '" y="' + (yTop - 19) + '" text-anchor="middle" font-size="9" font-weight="700" fill="currentColor" font-family="var(--body)">' + (e.h ? 'H' : 'P') + '</text>');
          }
          if (prev && e.sl && !e.rest && prev.f != null) {
            var up = e.notes[0].f > prev.f, y0 = top + (e.notes[0].s - 1) * gap;
            parts.push('<line x1="' + (prev.x + 8) + '" x2="' + (x - 8) + '" y1="' + (y0 + (up ? 4 : -4)) + '" y2="' + (y0 + (up ? -4 : 4)) + '" stroke="currentColor" stroke-width="1.3"/>');
          }
          if (e.v) {
            var vy = top - 12 - (e.bend ? 12 : 0), d = 'M' + (x - 6) + ' ' + vy, k2;
            for (k2 = 0; k2 < 4; k2++) d += ' q 2.5 -3.5 5 0 q 2.5 3.5 5 0';
            parts.push('<path d="' + d + '" fill="none" stroke="currentColor" stroke-width="1.2"/>');
          }
          parts.push('</g>');
          g.push(parts.join(''));
          prev = e.rest ? null : { x: x, f: e.notes[0].f };
        });
      });
      return { from: from, to: to, svg: '<svg class="tab" viewBox="0 0 ' + width + ' ' + H + '" width="' + width + '" height="' + H + '" role="img" aria-label="Tab">' + g.join('') + '</svg>' };
    });
  }
  function countLabel(at) {
    var b = Math.floor(at + 1e-6), f = at - b;
    if (f < 0.01) return String(b + 1);
    if (Math.abs(f - 0.5) < 0.01) return '&';
    if (Math.abs(f - 0.25) < 0.01) return 'e';
    if (Math.abs(f - 0.75) < 0.01) return 'a';
    return '';
  }

  /* ---------- the fretboard ----------
     Drawn the way tab reads: high E on top, low E at the bottom, nut on the left.
     dots: [{ s, f, label, cls }] where cls is one of root, tone, ghost, extra, chord, now, hit, miss. */
  function board(dots, o) {
    o = o || {};
    var from = o.from != null ? o.from : 0, to = o.to != null ? o.to : 15, fw = o.fretW || 44, gap = o.gap || 22, left = from === 0 ? 30 : 16, top = 14;
    var n = to - from + 1, W = left + fw * (to - from + (from === 0 ? 0 : 1)) + 10, H = top + gap * 5 + 26, g = [];
    function fx(f) { return from === 0 ? (f === 0 ? left - 14 : left + (f - 0.5) * fw) : left + (f - from + 0.5) * fw; }
    g.push('<rect x="' + left + '" y="' + top + '" width="' + (W - left - 10) + '" height="' + gap * 5 + '" fill="var(--fb, #efe6d8)" rx="2"/>');
    [3, 5, 7, 9, 15, 17, 19, 21].forEach(function (f) { if (f >= Math.max(from, 1) && f <= to) g.push('<circle cx="' + fx(f) + '" cy="' + (top + gap * 2.5) + '" r="4.5" fill="currentColor" fill-opacity=".14"/>'); });
    [12, 24].forEach(function (f) { if (f >= from && f <= to) { g.push('<circle cx="' + fx(f) + '" cy="' + (top + gap * 1.5) + '" r="4.5" fill="currentColor" fill-opacity=".14"/><circle cx="' + fx(f) + '" cy="' + (top + gap * 3.5) + '" r="4.5" fill="currentColor" fill-opacity=".14"/>'); } });
    var nLines = from === 0 ? to : n;
    for (var f = 0; f <= nLines; f++) {
      var x = left + f * fw, nut = from === 0 && f === 0;
      g.push('<line x1="' + x + '" x2="' + x + '" y1="' + top + '" y2="' + (top + gap * 5) + '" stroke="currentColor" stroke-opacity="' + (nut ? '.9' : '.3') + '" stroke-width="' + (nut ? 4 : 1.4) + '"/>');
    }
    for (var s = 1; s <= 6; s++) g.push('<line x1="' + left + '" x2="' + (W - 10) + '" y1="' + (top + (s - 1) * gap) + '" y2="' + (top + (s - 1) * gap) + '" stroke="currentColor" stroke-opacity=".55" stroke-width="' + (0.7 + s * 0.28).toFixed(2) + '"/>');
    for (f = Math.max(from, 1); f <= to; f++) if ([3, 5, 7, 9, 12, 15, 17, 19, 21].indexOf(f) >= 0 || f === from) g.push('<text x="' + fx(f) + '" y="' + (H - 6) + '" text-anchor="middle" font-size="10.5" font-family="var(--mono)" fill="currentColor" fill-opacity=".6">' + f + '</text>');
    if (o.names !== false && from === 0) 'eBGDAE'.split('').forEach(function (c, i) { g.push('<text x="5" y="' + (top + i * gap + 4) + '" font-size="10.5" font-family="var(--mono)" fill="currentColor" fill-opacity=".5">' + c + '</text>'); });
    if (o.clickable) for (s = 1; s <= 6; s++) for (f = from; f <= to; f++) g.push('<rect class="hit" data-s="' + s + '" data-f="' + f + '" x="' + (fx(f) - fw / 2) + '" y="' + (top + (s - 1.5) * gap) + '" width="' + fw + '" height="' + gap + '" fill="transparent"/>');
    (dots || []).forEach(function (d) {
      if (d.f < from || d.f > to) return;
      var x = fx(d.f), y = top + (d.s - 1) * gap, r = gap * 0.45, c = d.cls || 'tone', lab = d.label == null ? '' : String(d.label);
      g.push('<g class="dot ' + c + '" data-s="' + d.s + '" data-f="' + d.f + '" pointer-events="none"><circle cx="' + x + '" cy="' + y + '" r="' + r + '"/>' + (lab ? '<text x="' + x + '" y="' + (y + 3.8) + '" text-anchor="middle" font-size="' + (lab.length > 2 ? 8.5 : 10.5) + '" font-weight="700" font-family="var(--body)">' + lab + '</text>' : '') + '</g>');
    });
    return '<svg class="fboard" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" role="img" aria-label="' + (o.label || 'Fretboard') + '">' + g.join('') + '</svg>';
  }

  /* ---------- pitch detection (YIN), tuned for guitar range ---------- */
  function detect(buf, sr) {
    var n = buf.length, half = n >> 1, tMin = Math.floor(sr / 1400), tMax = Math.min(half - 2, Math.ceil(sr / 70)), i, t, e = 0;
    for (i = 0; i < n; i++) e += buf[i] * buf[i];
    if (Math.sqrt(e / n) < 0.008) return 0;
    var d = new Float32Array(tMax + 2), run = 0, best = -1, s, x;
    d[0] = 1;
    for (t = 1; t <= tMax + 1; t++) {
      for (s = 0, i = 0; i < half; i++) { x = buf[i] - buf[i + t]; s += x * x; }
      run += s; d[t] = run ? s * t / run : 1;
    }
    for (t = tMin; t <= tMax; t++) if (d[t] < 0.12) { while (t + 1 <= tMax && d[t + 1] < d[t]) t++; best = t; break; }
    if (best < 0) {
      for (t = tMin, s = 1; t <= tMax; t++) if (d[t] < s) { s = d[t]; best = t; }
      if (s > 0.3) return 0;
    }
    var a = d[best - 1], b = d[best], c = d[best + 1], sh = (a - 2 * b + c) ? 0.5 * (a - c) / (a - 2 * b + c) : 0;
    return sr / (best + (Math.abs(sh) < 1 ? sh : 0));
  }

  var api = { TUNING: TUNING, DEG: DEG, KEYS: KEYS, SCALES: SCALES, BOXSHAPE: BOXSHAPE, pc: pc, name: name, pretty: pretty, useFlats: useFlats, midiAt: midiAt, freq: freq, nearest: nearest, octaveName: octaveName,
    pentRoot: pentRoot, pentBox: pentBox, position: position, allNotes: allNotes, inScale: inScale, degree: degree, chord: chord, transposeChord: transposeChord, transposeKey: transposeKey,
    parseTab: parseTab, tabSvg: tabSvg, board: board, detect: detect };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Gtr = api;
})(this);
