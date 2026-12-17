/* Sound for the lead guitar course: a plucked-string guitar (Karplus-Strong),
   bends, slides and vibrato, an optional overdrive and delay, and a small
   backing band (drums, bass, comping guitar, pad) that plays chord charts. */
(function (root) {
  'use strict';
  var ctx = null, cleanBus, master, leadIn, cleanG, driveG, delayNode, delayFb, delayWet, bandBus, cache = {}, noiseBuf = null, driveOn = true;

  function audio() {
    if (!ctx) {
      try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; }
      master = ctx.createGain(); master.gain.value = 0.8;
      var comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; master.connect(comp); comp.connect(ctx.destination);
      leadIn = ctx.createGain();
      cleanG = ctx.createGain(); driveG = ctx.createGain();
      var pre = ctx.createGain(); pre.gain.value = 6;
      var shaper = ctx.createWaveShaper(), curve = new Float32Array(1024), i;
      for (i = 0; i < 1024; i++) { var x = i / 512 - 1; curve[i] = Math.tanh(2.2 * x); }
      shaper.curve = curve; shaper.oversample = '2x';
      var tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 3600; tone.Q.value = 0.8;
      var mid = ctx.createBiquadFilter(); mid.type = 'peaking'; mid.frequency.value = 800; mid.gain.value = 4; mid.Q.value = 0.9;
      var post = ctx.createGain(); post.gain.value = 0.22;
      leadIn.connect(cleanG); leadIn.connect(pre); pre.connect(shaper); shaper.connect(mid); mid.connect(tone); tone.connect(post); post.connect(driveG);
      var leadOut = ctx.createGain(); leadOut.gain.value = 0.9;
      cleanG.connect(leadOut); driveG.connect(leadOut); leadOut.connect(master);
      delayNode = ctx.createDelay(2); delayFb = ctx.createGain(); delayWet = ctx.createGain(); delayFb.gain.value = 0.32; delayWet.gain.value = 0;
      leadOut.connect(delayNode); delayNode.connect(delayFb); delayFb.connect(delayNode); delayNode.connect(delayWet); delayWet.connect(master);
      bandBus = ctx.createGain(); bandBus.gain.value = 0.75; bandBus.connect(master);
      cleanBus = ctx.createGain(); cleanBus.gain.value = 1; cleanBus.connect(master);
      setDrive(driveOn);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function setDrive(on) { driveOn = !!on; if (!ctx) return; cleanG.gain.value = on ? 0 : 0.8; driveG.gain.value = on ? 1 : 0; }
  function setDelay(sec) { if (!audio()) return; if (sec) { delayNode.delayTime.value = sec; delayWet.gain.value = 0.38; } else delayWet.gain.value = 0; }
  function freq(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  /* one plucked string, rendered once per pitch and cached */
  function ks(midi) {
    if (cache[midi]) return cache[midi];
    var sr = ctx.sampleRate, f = freq(midi), N = Math.max(2, Math.round(sr / f - 0.5)), dur = midi < 52 ? 3.2 : 2.6, len = Math.floor(sr * dur);
    var buf = ctx.createBuffer(1, len, sr), y = buf.getChannelData(0), i, t60 = midi < 52 ? 3.4 : midi < 64 ? 2.6 : 1.9;
    var decay = Math.pow(0.001, 1 / (f * t60)) , bright = midi > 70 ? 0.42 : 0.5;
    var last = 0;
    for (i = 0; i < N; i++) { var r = Math.random() * 2 - 1; last = last * 0.35 + r * 0.65; y[i] = last; }
    for (i = N; i < len; i++) y[i] = decay * (bright * y[i - N] + (1 - bright) * y[i - N - 1 < 0 ? 0 : i - N - 1]) ;
    /* remove dc */
    var mean = 0; for (i = 0; i < N; i++) mean += y[i]; mean /= N; for (i = 0; i < len; i++) y[i] -= mean * Math.pow(decay, i / N);
    var actual = sr / (N + (1 - bright));
    return (cache[midi] = { buf: buf, fix: f / actual, len: dur });
  }

  /* o: { bus, gain, dur, bend (semitones), release, vib, from (midi to slide from), soft } */
  function pluck(midi, t, o) {
    o = o || {}; var c = audio(); if (!c) return null;
    var k = ks(midi), src = c.createBufferSource(), g = c.createGain(), base = k.fix, dur = Math.min(o.dur || 1, k.len - 0.05);
    src.buffer = k.buf;
    var pr = src.playbackRate;
    if (o.from != null && o.from !== midi) { pr.setValueAtTime(base * Math.pow(2, (o.from - midi) / 12), t); pr.linearRampToValueAtTime(base, t + Math.min(0.09, dur * 0.4)); }
    else pr.setValueAtTime(base, t);
    if (o.bend) {
      var up = base * Math.pow(2, o.bend / 12), tb = t + Math.min(0.07, dur * 0.2), te = t + Math.min(0.24, dur * 0.45);
      pr.setValueAtTime(base, tb); pr.linearRampToValueAtTime(up, te);
      if (o.release) { var tr = t + Math.max(dur * 0.6, 0.3); pr.setValueAtTime(up, tr); pr.linearRampToValueAtTime(base, tr + Math.min(0.2, dur * 0.3)); }
    }
    if (o.vib && dur > 0.25) {
      var lfo = c.createOscillator(), lg = c.createGain(), tv = t + Math.min(0.18, dur * 0.3) + (o.bend ? 0.15 : 0);
      lfo.frequency.value = 5.6; lg.gain.setValueAtTime(0, t); lg.gain.setValueAtTime(0, tv); lg.gain.linearRampToValueAtTime(base * (o.bend ? 0.012 : 0.017), tv + 0.15);
      lfo.connect(lg); lg.connect(pr); lfo.start(t); lfo.stop(t + dur + 0.2);
    }
    var gain = (o.gain || 0.5) * (o.soft ? 0.55 : 1);
    g.gain.setValueAtTime(gain, t); g.gain.setValueAtTime(gain, t + dur); g.gain.exponentialRampToValueAtTime(0.0005, t + dur + (o.ring || 0.08));
    src.connect(g); g.connect(o.bus || leadIn);
    src.start(t); src.stop(t + dur + (o.ring || 0.08) + 0.02);
    return src;
  }
  /* clean sounds for the ear trainers: a strummed chord and single notes that skip the drive */
  function cleanChord(midis, delay, sec) { var c = audio(); if (!c) return; var t = c.currentTime + 0.03 + (delay || 0); midis.forEach(function (m, i) { pluck(m, t + i * 0.03, { dur: sec || 1.6, gain: 0.3, bus: cleanBus }); }); }
  function cleanNote(midi, delay, sec) { var c = audio(); if (!c) return; pluck(midi, c.currentTime + 0.03 + (delay || 0), { dur: sec || 1, gain: 0.55, bus: cleanBus }); }
  function note(midi, sec, o) { var c = audio(); if (!c) return; pluck(midi, c.currentTime + 0.03 + ((o && o.delay) || 0), Object.assign({ dur: sec || 1 }, o || {})); }
  function now() { return audio() ? ctx.currentTime : 0; }

  /* play a parsed tab. Returns { stop }. onEvent(i) fires as each event sounds. */
  function playTab(parsed, bpm, onEvent, onEnd, o) {
    o = o || {}; var c = audio(); if (!c) return { stop: function () {} };
    var spb = 60 / bpm, t0 = c.currentTime + 0.12, timers = [], prevMidi = [], srcs = [];
    if (o.delay) setDelay(spb * 0.75); else setDelay(0);
    if (o.countIn) { for (var b = 0; b < 4; b++) tick(t0 + b * spb, b === 0); t0 += 4 * spb; }
    parsed.events.forEach(function (e) {
      var t = t0 + e.t * spb, dur = e.beats * spb * 0.97;
      if (!e.rest) e.notes.forEach(function (n, j) {
        var from = e.sl ? prevMidi[j] != null ? prevMidi[j] : prevMidi[0] : null;
        srcs.push(pluck(n.midi, t, { dur: dur, bend: e.bend, release: e.r, vib: e.v, from: from, soft: e.h || e.p || e.sl, gain: e.notes.length > 1 ? 0.36 : 0.5 }));
      });
      if (!e.rest) prevMidi = e.notes.map(function (n) { return n.midi; });
      timers.push(setTimeout(function () { onEvent && onEvent(e.i); }, Math.max(0, (t - c.currentTime) * 1000)));
    });
    var end = t0 + parsed.beats * spb;
    timers.push(setTimeout(function () { onEnd && onEnd(); }, Math.max(0, (end - c.currentTime) * 1000 + 60)));
    return { stop: function () { timers.forEach(clearTimeout); srcs.forEach(function (s) { try { s && s.stop(); } catch (e) {} }); }, start: t0, spb: spb };
  }

  /* ---------- drums ---------- */
  function noise() {
    if (noiseBuf) return noiseBuf;
    var len = ctx.sampleRate, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return (noiseBuf = b);
  }
  function kick(t, v) {
    var o = ctx.createOscillator(), g = ctx.createGain(); v = v == null ? 1 : v;
    o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(0.9 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
    o.connect(g); g.connect(bandBus); o.start(t); o.stop(t + 0.34);
  }
  function snare(t, v) {
    v = v == null ? 1 : v;
    var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 0.7;
    g.gain.setValueAtTime(0.5 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    s.connect(f); f.connect(g); g.connect(bandBus); s.start(t, Math.random() * 0.5); s.stop(t + 0.2);
    var o = ctx.createOscillator(), og = ctx.createGain(); o.frequency.value = 190; og.gain.setValueAtTime(0.25 * v, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    o.connect(og); og.connect(bandBus); o.start(t); o.stop(t + 0.1);
  }
  function hat(t, v, open) {
    v = v == null ? 1 : v;
    var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), d = open ? 0.25 : 0.05;
    s.buffer = noise(); f.type = 'highpass'; f.frequency.value = 7000;
    g.gain.setValueAtTime(0.16 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
    s.connect(f); f.connect(g); g.connect(bandBus); s.start(t, Math.random() * 0.5); s.stop(t + d + 0.02);
  }
  function tick(t, high) {
    var c = audio(); if (!c) return;
    var o = c.createOscillator(), g = c.createGain(); o.frequency.value = high ? 1500 : 1000;
    g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05); o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.06);
  }
  function pad(midis, t, dur, v) {
    var g = ctx.createGain(), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1100; lp.Q.value = 0.3;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05 * (v || 1), t + 0.35); g.gain.setValueAtTime(0.05 * (v || 1), t + Math.max(0.4, dur - 0.25)); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.3);
    lp.connect(g); g.connect(bandBus);
    midis.forEach(function (m) { [-6, 6].forEach(function (d) { var o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = freq(m); o.detune.value = d; o.connect(lp); o.start(t); o.stop(t + dur + 0.35); }); });
  }
  function strum(midis, t, dur, v, down) {
    var list = down === false ? midis.slice().reverse() : midis;
    list.forEach(function (m, i) { pluck(m, t + i * 0.011, { dur: dur, gain: 0.17 * (v || 1), bus: bandBus, ring: 0.05 }); });
  }
  function bass(m, t, dur, v) { pluck(m, t, { dur: dur, gain: 0.62 * (v || 1), bus: bandBus, ring: 0.04 }); }

  /* voicings */
  function voice(ch) {
    var r = ch.root, base = 52 + ((r - 4 + 12) % 12), out = [];
    if (base > 59) base -= 12;
    ch.iv.forEach(function (i) { var m = base + (i % 12); if (i >= 12) m = base + i - 12 + 12; if (m > 70) m -= 12; out.push(m); });
    out.sort(function (a, b) { return a - b; });
    return out.filter(function (m, i) { return out.indexOf(m) === i; });
  }
  function bassNote(ch, iv) { var m = 28 + ((ch.bass - 4 + 12) % 12) + (iv || 0); if (m > 43) m -= 12; return m; }
  function third(ch) { return ch.iv[1] === 3 ? 3 : ch.iv[1] === 4 ? 4 : 4; }

  /* feels: sub = steps per beat; play(ch, beat, step, t, stepDur, bar) */
  var FEEL = {
    shuffle: { sub: 3, name: 'Shuffle', play: function (ch, b, s, t, sd) {
      if (s === 0 || s === 2) hat(t, s === 0 ? 0.9 : 0.6);
      if (s === 0 && (b === 0 || b === 2)) kick(t, 0.8);
      if (s === 0 && (b === 1 || b === 3)) snare(t, 0.7);
      var walk = [0, third(ch), 7, 9, 10, 9, 7, third(ch)];
      if (s === 0 || s === 2) bass(bassNote(ch, walk[b * 2 + (s ? 1 : 0)]), t, sd * (s ? 0.9 : 1.8), 0.9);
      if (s === 2 && (b === 0 || b === 2) || s === 0 && (b === 1 || b === 3)) strum(voice(ch), t, sd * 1.4, 0.8);
    } },
    slow12: { sub: 3, name: 'Slow 12/8', play: function (ch, b, s, t, sd) {
      hat(t, s === 0 ? 0.7 : 0.4);
      if (s === 0 && (b === 0 || b === 2)) kick(t, 0.75);
      if (s === 0 && (b === 1 || b === 3)) snare(t, 0.65);
      if (s === 0) bass(bassNote(ch, [0, 7, 10, 7][b]), t, sd * 2.6, 0.9);
      if (b === 0 && s === 0) pad(voice(ch), t, sd * 12, 0.9);
      if (s === 1 || s === 2) strum(voice(ch).slice(-3), t, sd * 0.9, 0.45);
    } },
    rock8: { sub: 2, name: 'Rock eighths', play: function (ch, b, s, t, sd) {
      hat(t, s === 0 ? 0.9 : 0.6);
      if (s === 0 && (b === 0 || b === 2) || b === 2 && s === 1) kick(t, 0.85);
      if (s === 0 && (b === 1 || b === 3)) snare(t, 0.85);
      bass(bassNote(ch), t, sd * 0.95, 0.85);
      if (s === 0 && (b === 0 || b === 2) || s === 1 && b === 1) strum(voice(ch), t, sd * (b === 1 ? 2.8 : 1.9), 0.85, true);
    } },
    ballad: { sub: 2, name: 'Ballad', play: function (ch, b, s, t, sd, bar) {
      if (s === 0) hat(t, 0.45);
      if (s === 0 && b === 0 || b === 1 && s === 1) kick(t, 0.7);
      if (s === 0 && b === 2) snare(t, 0.55);
      if (s === 0 && (b === 0 || b === 2)) bass(bassNote(ch), t, sd * 3.8, 0.8);
      if (b === 0 && s === 0) pad(voice(ch), t, sd * 8, 1.2);
      var v = voice(ch), arp = [v[0], v[1], v[2] || v[0] + 12, v[1] + 12 > 76 ? v[1] : v[1] + 12, v[2] || v[0] + 12, v[1], v[0] + 12 > 76 ? v[0] : v[0] + 12, v[1]];
      pluck(arp[b * 2 + s], t, { dur: sd * 3, gain: 0.13, bus: bandBus });
    } },
    funk: { sub: 4, name: 'Groove', play: function (ch, b, s, t, sd) {
      hat(t, s % 2 ? 0.35 : 0.65);
      var st = b * 4 + s;
      if ([0, 6, 10].indexOf(st) >= 0) kick(t, 0.85);
      if (st === 4 || st === 12) snare(t, 0.85);
      var bl = { 0: 0, 3: 12, 6: 0, 7: 0, 10: 7, 12: 10, 14: 12 };
      if (bl[st] != null) bass(bassNote(ch, bl[st]), t, sd * 1.4, 0.85);
      if (st === 2 || st === 6 || st === 10 || st === 14 || st === 15) strum(voice(ch).slice(-3).map(function (m) { return m + 12 > 79 ? m : m + 12; }), t, sd * 0.55, 0.7, st % 2 === 0);
    } },
    country: { sub: 2, name: 'Train beat', play: function (ch, b, s, t, sd) {
      hat(t, s === 0 ? 0.6 : 0.8);
      if (s === 0 && (b === 0 || b === 2)) { kick(t, 0.65); bass(bassNote(ch, b === 0 ? 0 : 7), t, sd * 1.8, 0.9); }
      if (s === 0 && (b === 1 || b === 3)) { snare(t, 0.55); strum(voice(ch), t, sd * 0.8, 0.8); }
      if (s === 1 && b === 3) strum(voice(ch), t, sd * 0.6, 0.5, false);
    } }
  };

  /* The band. chart: array of bars, each a chord symbol or an array of symbols (split bars).
     cb(barIndex, beat) fires on every beat, on time. */
  function band(chart, bpm, feel, cb) {
    var c = audio(); if (!c) return { stop: function () {} };
    var F = FEEL[feel] || FEEL.rock8, sub = F.sub, spb = 60 / bpm, sd = spb / sub, step = 0, nextT = c.currentTime + 0.15, timer, timers = [], stopped = false;
    var swing = 0;
    var countSteps = 4 * sub;
    function chordAt(bar, beat) { var x = chart[bar % chart.length]; if (Array.isArray(x)) return x[Math.min(x.length - 1, Math.floor(beat / (4 / x.length)))]; return x; }
    var parsedCache = {};
    function ch(sym) { return parsedCache[sym] || (parsedCache[sym] = root.Gtr.chord(sym)); }
    function schedule() {
      while (nextT < c.currentTime + 0.14) {
        var cs = step - countSteps;
        if (cs < 0) { if (step % sub === 0) { tick(nextT, step === 0); (function (b, t) { timers.push(setTimeout(function () { if (!stopped) cb && cb(-1, b); }, Math.max(0, (t - c.currentTime) * 1000))); })(step / sub, nextT); } }
        else {
          var bar = Math.floor(cs / (4 * sub)), inBar = cs % (4 * sub), beat = Math.floor(inBar / sub), s = inBar % sub;
          F.play(ch(chordAt(bar, beat)), beat, s, nextT + swing, sd, bar);
          if (s === 0) (function (bar, beat, t) { timers.push(setTimeout(function () { if (!stopped) cb && cb(bar, beat); }, Math.max(0, (t - c.currentTime) * 1000))); })(bar, beat, nextT);
        }
        step++; nextT += sd;
      }
      timers = timers.slice(-40);
    }
    bandBus.gain.cancelScheduledValues(c.currentTime); bandBus.gain.setValueAtTime(0.75, c.currentTime);
    schedule(); timer = setInterval(schedule, 25);
    return { stop: function () { stopped = true; clearInterval(timer); timers.forEach(clearTimeout); var n = c.currentTime; bandBus.gain.cancelScheduledValues(n); bandBus.gain.setValueAtTime(bandBus.gain.value, n); bandBus.gain.linearRampToValueAtTime(0, n + 0.25); }, chordAt: chordAt };
  }

  root.Snd = { audio: audio, note: note, cleanChord: cleanChord, cleanNote: cleanNote, now: now, pluck: pluck, playTab: playTab, band: band, tick: tick, setDrive: setDrive, setDelay: setDelay, FEEL: FEEL,
    get ctx() { return ctx; }, voice: voice };
})(this);
