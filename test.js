/* node test.js — checks every lick, jam and scale box. */
var G = require('./guitar.js'), D = require('./data.js'), bad = 0, n = 0;
function fail(m) { bad++; console.log('FAIL ' + m); }
function ok(c, m) { n++; if (!c) fail(m); }

/* boxes: twelve notes, two per string, frets within a five-fret span, every note in the scale */
G.KEYS.forEach(function (k) {
  ['minpent', 'majpent', 'blues', 'major', 'mixo', 'dorian', 'minor', 'majblues'].forEach(function (sc) {
    for (var b = 1; b <= 5; b++) {
      var pos = G.position(k, sc, b), fr = pos.map(function (d) { return d.f; });
      ok(pos.every(function (d) { return G.inScale(d.midi % 12, k, sc) && d.f >= 0; }), k + ' ' + sc + ' box ' + b + ' has a note outside the scale');
      ok(Math.max.apply(null, fr) - Math.min.apply(null, fr) <= 6, k + ' ' + sc + ' box ' + b + ' spans ' + (Math.max.apply(null, fr) - Math.min.apply(null, fr)) + ' frets');
      var seen = {}; pos.forEach(function (d) { ok(!seen[d.midi], k + ' ' + sc + ' box ' + b + ' repeats a pitch ' + d.midi); seen[d.midi] = 1; });
      var pcs = {}; pos.forEach(function (d) { pcs[d.midi % 12] = 1; });
      ok(Object.keys(pcs).length === G.SCALES[sc].iv.length, k + ' ' + sc + ' box ' + b + ' is missing scale notes');
    }
  });
});
/* the five minor pentatonic boxes tile the neck: box n+1 starts where box n's second low-E note is */
for (var b = 1; b <= 5; b++) { var x = G.pentBox(9, b, false), y = G.pentBox(9, b % 5 + 1, false); ok((x[1].midi - y[0].midi) % 12 === 0, 'box ' + b + ' does not lead into box ' + (b % 5 + 1)); }
ok(G.pentBox(9, 1).map(function (d) { return d.f; }).join(' ') === '5 8 5 7 5 7 5 7 5 8 5 8', 'A minor box 1 is not the standard shape');

/* licks */
var ids = {}, jams = {};
D.jams.forEach(function (j) { jams[j.id] = j; });
D.licks.forEach(function (l) {
  ok(!ids[l.id], 'duplicate lick id ' + l.id); ids[l.id] = 1;
  var p = G.parseTab(l.tab);
  ok(!p.error, l.id + ': ' + p.error);
  p.barLens.forEach(function (len, i) {
    if (i < p.barLens.length - 1) ok(Math.abs(len - 4) < 1e-6, l.id + ' bar ' + (i + 1) + ' has ' + len + ' beats');
    else ok(len <= 4 + 1e-6, l.id + ' last bar has ' + len + ' beats');
  });
  if (l.jam) ok(jams[l.jam], l.id + ' points at missing jam ' + l.jam);
  ok(l.level >= 0 && l.level <= 6 && l.name && l.tip && l.bpm, l.id + ' is missing fields');
  if (l.scale === 'chromatic') return;
  ok(G.SCALES[l.scale], l.id + ' unknown scale');
  var allowed = (l.out || []).map(function (o) { return (G.pc(l.key) + o) % 12; }), used = {};
  p.events.forEach(function (e) {
    e.notes.forEach(function (nn) {
      ok(nn.f <= 22, l.id + ' fret too high');
      var pcs = [nn.midi % 12]; if (e.bend) pcs.push((nn.midi + e.bend) % 12);
      pcs.forEach(function (q) { if (!G.inScale(q, l.key, l.scale) && allowed.indexOf(q) < 0) fail(l.id + ': ' + G.name(q) + ' (event ' + e.i + ') is not in ' + l.key + ' ' + l.scale); else n++; used[q] = 1; });
    });
  });
  (l.out || []).forEach(function (o) { ok(used[(G.pc(l.key) + o) % 12], l.id + ' lists out-note ' + o + ' but never plays it'); });
});

/* jams */
D.jams.forEach(function (j) {
  j.chart.forEach(function (c) { [].concat(c).forEach(function (s) { try { G.chord(s); n++; } catch (e) { fail(j.id + ': ' + e.message); } }); });
  j.scales.forEach(function (s) { ok(G.SCALES[s[0]], j.id + ' unknown scale ' + s[0]); });
  ok(G.KEYS.indexOf(j.key) >= 0, j.id + ' key');
});

/* tab drawing does not throw and every event gets drawn */
D.licks.forEach(function (l) { var p = G.parseTab(l.tab), sys = G.tabSvg(p, { width: 360 }), drawn = 0; sys.forEach(function (s) { drawn += (s.svg.match(/class="ev"/g) || []).length; }); ok(drawn === p.events.length, l.id + ' drew ' + drawn + ' of ' + p.events.length); });

/* pitch detector on synthetic tones across the guitar's range */
[82.41, 110, 196, 329.63, 659.25, 987.77].forEach(function (f) {
  var sr = 44100, buf = new Float32Array(4096); for (var i = 0; i < 4096; i++) buf[i] = 0.4 * Math.sin(2 * Math.PI * f * i / sr) + 0.2 * Math.sin(4 * Math.PI * f * i / sr) + 0.1 * Math.sin(6 * Math.PI * f * i / sr);
  var d = G.detect(buf, sr); ok(Math.abs(1200 * Math.log(d / f) / Math.LN2) < 10, 'detect ' + f + ' gave ' + d);
});

console.log((bad ? bad + ' failed, ' : 'all passed, ') + n + ' checks');
process.exit(bad ? 1 : 0);
