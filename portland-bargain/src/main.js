// "the portland bargain": constructivist plates with canvas overlays.
// Everything is a pure function of time t, so the same code drives live preview and frame export.
'use strict';
(function () {
  const W = 1920, H = 1080;
  const P = {
    paper: '#e9dcc0', ink: '#2a2633', red: '#e4572e', teal: '#1b998b', gold: '#f2a541', blue: '#3f6fd8',
    plum: '#8d5a9e', green: '#4fa35b', grey: '#8f897d', cream: '#fffaf0', cash: '#7fb77e', crust: '#b9822f',
    skin: ['#f2d3b3', '#d9a679', '#a8754f', '#f0c8a0', '#7a4e33'],
  };
  const HAND = "'Caveat'", PRINT = "'Patrick Hand'";
  const Q = new URLSearchParams(location.search);

  let cv, ctx, rc, PAPER, TL, SCRIPT, SCN = [], EVENTS = [], NARR = {}, CAPTIONS = Q.has('captions'), SCALE = 1, IMG = {};
  let T = 0, KC = 0;

  // ---------- math ----------
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, u) => a + (b - a) * u;
  const prog = (t, a, b) => { if (b < a + 0.12) b = a + 0.35; return clamp((t - a) / (b - a)); };
  const eIO = (u) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);
  const eOut = (u) => 1 - Math.pow(1 - u, 3);
  const eBack = (u) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2); };
  const popS = (t0, d = 0.45) => (T < t0 ? 0 : eBack(prog(T, t0, t0 + d)));
  const fadeIn = (t0, d = 0.4) => prog(T, t0, t0 + d);
  const fadeOut = (t0, d = 0.4) => 1 - prog(T, t0, t0 + d);
  function rand(seed) { let a = seed; return () => { a = (a * 16807) % 2147483647; return (a - 1) / 2147483646; }; }

  // ---------- timeline ----------
  function estimate(s) {
    const words = s.split(/\s+/).length, pauses = (s.match(/[.?!:;]/g) || []).length + (s.match(/,/g) || []).length * 0.5;
    return words / 2.75 + pauses * 0.2 + 0.15;
  }
  function buildTimeline(script, durs) {
    const lines = {}; let t = 3.8;
    script.lines.forEach((l) => {
      const info = durs && durs[l.id];
      const d = (info && info.duration) || estimate(l.say || l.text);
      lines[l.id] = Object.assign({}, l, { start: t, dur: d, end: t + d, chars: info && info.chars });
      t += d + (l.gap != null ? l.gap : 0.42);
    });
    return { lines, order: script.lines.map((l) => l.id), total: t + 4.2 };
  }
  // cue: fraction f through a line (mapped through real character timings when present)
  const c = (id, f = 0) => {
    const L = TL.lines[id];
    if (!L.chars || f <= 0) return L.start + f * L.dur;
    if (f >= 1) return L.end;
    return L.start + L.chars[Math.min(L.chars.length - 1, Math.floor(f * L.chars.length))];
  };
  // cue: the moment `word` is spoken in line `id` (plus `extra` seconds)
  const w = (id, word, extra = 0) => {
    const L = TL.lines[id], s = L.say || L.text, i = s.indexOf(word);
    if (i < 0) { console.warn('word cue not found', id, word); return L.start + extra; }
    return (L.chars ? L.start + L.chars[Math.min(i, L.chars.length - 1)] : L.start + (i / s.length) * L.dur) + extra;
  };
  const ce = (id, extra = 0) => TL.lines[id].end + extra;

  // ---------- drawing primitives ----------
  function sd() { const f = Math.floor(T * 7); return ((f * 9301 + (KC++) * 49297) % 233280) + 1; }
  function o(extra) { return Object.assign({ roughness: 1.25, bowing: 1.1, stroke: P.ink, strokeWidth: 3.2, seed: sd() }, extra || {}); }

  function draw(kind, args, p = 1, op = {}, len = 1000) {
    if (p <= 0) { KC += 2; return; }
    const { fill, fillAlpha = 1, ...rest } = op;
    if (fill) {
      const fa = p >= 1 ? 1 : clamp((p - 0.55) / 0.45);
      if (fa > 0) {
        ctx.save(); ctx.globalAlpha *= fa * fillAlpha;
        rc[kind](...args, o(Object.assign({ fillStyle: 'hachure', hachureGap: 9, fillWeight: 2.3 }, rest, { fill, stroke: 'none' })));
        ctx.restore();
      } else KC++;
    } else KC++;
    const dash = p < 1 ? { strokeLineDash: [len * p + 0.5, len * 3] } : {};
    rc[kind](...args, o(Object.assign({}, rest, dash, { fill: undefined })));
  }
  const line = (x1, y1, x2, y2, p = 1, op) => draw('line', [x1, y1, x2, y2], p, op, Math.hypot(x2 - x1, y2 - y1));
  const rect = (x, y, w, h, p = 1, op) => draw('rectangle', [x, y, w, h], p, op, 2 * (w + h));
  const circ = (x, y, d, p = 1, op) => draw('circle', [x, y, d], p, op, Math.PI * d);
  const ell = (x, y, w, h, p = 1, op) => draw('ellipse', [x, y, w, h], p, op, (Math.PI * (w + h)) / 2);
  const path = (d, p = 1, op, len = 900) => draw('path', [d], p, op, len);
  const poly = (pts, p = 1, op) => draw('polygon', [pts], p, op, pts.reduce((s, q, i) => s + Math.hypot(q[0] - pts[(i + 1) % pts.length][0], q[1] - pts[(i + 1) % pts.length][1]), 0));
  function curveP(pts, p = 1, op = {}, smooth = true) {
    if (p <= 0) { KC += 2; return; }
    let L = 0; const seg = [];
    for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(d); L += d; }
    let rem = L * clamp(p); const out = [pts[0]];
    for (let i = 1; i < pts.length && rem > 0; i++) {
      if (seg[i - 1] <= rem) { out.push(pts[i]); rem -= seg[i - 1]; }
      else { const u = rem / seg[i - 1]; out.push([lerp(pts[i - 1][0], pts[i][0], u), lerp(pts[i - 1][1], pts[i][1], u)]); rem = 0; }
    }
    if (out.length < 2) { KC += 2; return; }
    KC++;
    rc[smooth && out.length > 2 ? 'curve' : 'linearPath'](out, o(op));
  }
  function arrow(x1, y1, x2, y2, p = 1, op = {}) {
    line(x1, y1, x2, y2, p, op);
    if (p > 0.85) {
      const a = Math.atan2(y2 - y1, x2 - x1), L = op.head || 28;
      line(x2, y2, x2 - L * Math.cos(a - 0.45), y2 - L * Math.sin(a - 0.45), 1, op);
      line(x2, y2, x2 - L * Math.cos(a + 0.45), y2 - L * Math.sin(a + 0.45), 1, op);
    } else KC += 4;
  }
  function dot(x, y, r, col = P.ink) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }

  function txt(s, x, y, size, op = {}) {
    const { p = 1, color = P.ink, font = HAND, weight, align = 'center', rot = 0, alpha = 1, halo = 0 } = op;
    KC++;
    if (p <= 0 || alpha <= 0) return 0;
    const wgt = weight != null ? weight : font === HAND ? 700 : 400;
    ctx.save();
    ctx.translate(x, y);
    const j = (((Math.floor(T * 7) * 31 + KC * 17) % 100) / 100 - 0.5) * 0.008;
    ctx.rotate(rot + j);
    ctx.font = `${wgt} ${size}px ${font}, 'Patrick Hand', 'DejaVu Sans', sans-serif`;
    ctx.fillStyle = color; ctx.globalAlpha *= alpha; ctx.textBaseline = 'middle';
    const full = ctx.measureText(s).width;
    const sx = align === 'center' ? -full / 2 : align === 'right' ? -full : 0;
    ctx.textAlign = 'left';
    const shown = p >= 1 ? s : s.slice(0, Math.ceil(s.length * p));
    if (halo) { ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(255,250,240,0.92)'; ctx.lineWidth = halo; ctx.strokeText(shown, sx, 0); }
    ctx.fillText(shown, sx, 0);
    ctx.restore();
    return full;
  }
  // write-on text between two times
  const wt = (s, x, y, size, t0, t1, op = {}) => txt(s, x, y, size, Object.assign({}, op, { p: prog(T, t0, t1) }));

  function grp(x, y, s, r, fn, alpha = 1) {
    if (s <= 0.001 || alpha <= 0.001) { KC += 40; return; }
    ctx.save(); ctx.translate(x, y); if (r) ctx.rotate(r); ctx.scale(s, s); ctx.globalAlpha *= clamp(alpha); fn(); ctx.restore();
  }
  function stamp(s, x, y, size, t0, op = {}) {
    if (T < t0) { KC += 4; return; }
    const u = prog(T, t0, t0 + 0.22), sc = lerp(1.8, 1, eOut(u));
    const col = op.color || P.red;
    grp(x, y, sc, op.rot != null ? op.rot : -0.08, () => {
      ctx.font = `700 ${size}px ${HAND}`;
      const w = ctx.measureText(s).width + size * 0.8;
      ctx.fillStyle = 'rgba(255,250,240,0.93)'; ctx.fillRect(-w / 2, -size * 0.62, w, size * 1.24);
      rect(-w / 2, -size * 0.62, w, size * 1.24, 1, { stroke: col, strokeWidth: 5, roughness: 1.6 });
      txt(s, 0, 2, size, { color: col });
    }, u * 1.2 * (op.alpha != null ? op.alpha : 1));
  }

  // ---------- background ----------
  function makePaper() {
    const c2 = document.createElement('canvas'); c2.width = W; c2.height = H;
    const g = c2.getContext('2d'), r = rand(42);
    g.fillStyle = P.paper; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(120,100,70,${r() * 0.06})`; g.fillRect(r() * W, r() * H, 1 + r() * 2, 1 + r() * 2); }
    g.strokeStyle = 'rgba(120,100,70,0.05)';
    for (let i = 0; i < 160; i++) { g.lineWidth = 0.6 + r(); g.beginPath(); const x = r() * W, y = r() * H; g.moveTo(x, y); g.quadraticCurveTo(x + r() * 40, y + r() * 10, x + 30 + r() * 60, y + r() * 20 - 10); g.stroke(); }
    
    const v = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 1.05);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(80,60,30,0.22)');
    g.fillStyle = v; g.fillRect(0, 0, W, H);
    return c2;
  }


  // ---------- constructivist kit ----------
  const K = { blue: '#1f4d3a', red: '#1f4d3a', black: '#161616', cream: '#f0e7d4', paper: '#ece2cd', grey: '#69645b', gold: '#cf5673', orange: '#b8324f', river: '#3f6480', mari: '#e0a526' };
  const DISP = "'Oswald'", MONO = "'IBM Plex Mono'";
  const up = (s) => s.toUpperCase();
  const D = (s, x, y, size, op = {}) => txt(op.raw ? s : up(s), x, y, size, Object.assign({ font: DISP, weight: 700, color: K.black }, op));
  const Dm = (s, x, y, size, op = {}) => txt(s, x, y, size, Object.assign({ font: DISP, weight: 500, color: K.black }, op));
  const M = (s, x, y, size, op = {}) => txt(s, x, y, size, Object.assign({ font: MONO, weight: 500, color: K.black }, op));
  function textW(s, size, font = DISP, weight = 700) { ctx.save(); ctx.font = `${weight} ${size}px ${font}`; const w = ctx.measureText(s).width; ctx.restore(); return w; }
  function box(x, y, w, h, fill, alpha = 1) { if (alpha <= 0) return; ctx.save(); ctx.globalAlpha *= alpha; ctx.fillStyle = fill; ctx.fillRect(x, y, w, h); ctx.restore(); }
  function frame(x, y, w, h, col, lw, alpha = 1) { if (alpha <= 0) return; ctx.save(); ctx.globalAlpha *= alpha; ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.strokeRect(x, y, w, h); ctx.restore(); }
  // a cue: [lineId, word] or [lineId, word, extra] or a number
  const at = (q) => (typeof q === 'number' ? q : q.length === 1 ? c(q[0]) : w(q[0], q[1], q[2] || 0));
  const vis = (t0, out) => (T < t0 ? 0 : fadeIn(t0, 0.2) * (out != null ? fadeOut(out, 0.3) : 1));

  // plate with camera drift
  function plate(name, t0, t1, cam = {}, alpha = 1) {
    const im = IMG[name];
    if (!im || alpha <= 0.001) return;
    const u = eIO(clamp((T - t0) / Math.max(0.01, t1 - t0)));
    const z = lerp((cam.z || [1, 1.07])[0], (cam.z || [1, 1.07])[1], u);
    const fx = lerp((cam.x || [0, 0])[0], (cam.x || [0, 0])[1], u), fy = lerp((cam.y || [0, 0])[0], (cam.y || [0, 0])[1], u);
    const sc = Math.max(W / im.width, H / im.height) * z * 1.02;
    const dw = im.width * sc, dh = im.height * sc, mx = (dw - W) / 2, my = (dh - H) / 2;
    ctx.save(); ctx.globalAlpha *= clamp(alpha);
    ctx.drawImage(im, -mx + clamp(fx, -1, 1) * mx, -my + clamp(fy, -1, 1) * my, dw, dh);
    ctx.restore();
  }
  // plates switching inside a scene: [[name, cue, cam], ...]
  function plates(list, tEnd) {
    const L = list.map(([n, q, cam]) => [n, at(q), cam]);
    L.forEach(([name, ts, cam], i) => {
      const nx = L[i + 1];
      if (T < ts - 0.01 || (nx && T > nx[1] + 0.5)) return;
      plate(name, ts, nx ? nx[1] + 0.5 : tEnd, cam, i === 0 ? 1 : fadeIn(ts, 0.5));
    });
  }
  // slanted banner bar, wipes in left to right
  function banner(s, x, y, size, q, op = {}) {
    const t0 = at(q), out = op.out != null ? at(op.out) : null;
    if (T < t0 || (out != null && T > out + 0.3)) { KC += 2; return; }
    const S = op.raw ? s : up(s), pad = size * 0.38, tw = textW(S, size), bw = tw + pad * 2, bh = size * 1.32;
    const u = eOut(prog(T, t0, t0 + 0.28)), a = out != null ? fadeOut(out, 0.3) : 1;
    const ax = op.align === 'left' ? x : op.align === 'right' ? x - bw : x - bw / 2;
    ctx.save(); ctx.globalAlpha *= a; ctx.translate(ax, y); ctx.rotate(op.rot != null ? op.rot : -0.035);
    ctx.beginPath(); ctx.rect(0, -bh / 2, bw * u, bh); ctx.clip();
    if (op.shadow !== false) box(10, -bh / 2 + 10, bw, bh, op.shadowCol || (op.bg === K.blue ? K.gold : K.blue));
    box(0, -bh / 2, bw, bh, op.bg || K.black);
    txt(S, pad, 2, size, { font: DISP, weight: 700, color: op.fg || K.cream, align: 'left' });
    ctx.restore();
  }
  // cream card with heavy border and red offset block; fn draws content in card-local coords (origin = centre)
  function card(x, y, w, h, q, fn, op = {}) {
    const t0 = at(q), out = op.out != null ? at(op.out) : null;
    if (T < t0 || (out != null && T > out + 0.35)) { KC += 80; return; }
    const s = lerp(0.92, 1, eOut(prog(T, t0, t0 + 0.3))), a = fadeIn(t0, 0.2) * (out != null ? fadeOut(out, 0.3) : 1);
    grp(x, y, s, op.rot || 0, () => {
      box(-w / 2 + 14, -h / 2 + 14, w, h, op.shadow || K.blue);
      box(-w / 2, -h / 2, w, h, op.bg || K.cream);
      frame(-w / 2, -h / 2, w, h, K.black, 6);
      if (fn) fn();
    }, a);
  }
  function stampX(s, x, y, size, q, op = {}) {
    const t0 = at(q), out = op.out != null ? at(op.out) : null;
    if (T < t0 || (out != null && T > out + 0.3)) { KC += 4; return; }
    const u = prog(T, t0, t0 + 0.18), sc = lerp(1.7, 1, eOut(u)), col = op.color || K.orange;
    const S = up(s), tw = textW(S, size), bw = tw + size * 0.7, bh = size * 1.25;
    grp(x, y, sc, op.rot != null ? op.rot : -0.09, () => {
      box(-bw / 2, -bh / 2, bw, bh, op.bg || 'rgba(239,228,204,0.94)');
      frame(-bw / 2, -bh / 2, bw, bh, col, size * 0.1);
      frame(-bw / 2 + size * 0.14, -bh / 2 + size * 0.14, bw - size * 0.28, bh - size * 0.28, col, size * 0.03);
      txt(S, 0, 3, size, { font: DISP, weight: 700, color: col });
    }, clamp(u * 1.3) * (out != null ? fadeOut(out, 0.3) : 1));
  }
  // source strip, bottom left
  function cite(s, q, out) {
    const t0 = at(q), a = vis(t0, out != null ? at(out) : null);
    if (a <= 0) { KC++; return; }
    const tw = textW(s, 24, MONO, 500);
    box(40, H - 78, tw + 36, 42, K.black, a * 0.88);
    M(s, 58, H - 56, 24, { color: K.cream, align: 'left', alpha: a });
  }
  const strikeBar = (x1, y, x2, q) => { const u = eOut(prog(T, at(q), at(q) + 0.25)); if (u > 0) box(x1, y - 5, (x2 - x1) * u, 11, K.orange); };
  // a list of lines that reveal on cues; rows: [text, cue, op]
  function rows(list, x, y, size, gap, op = {}) {
    list.forEach(([s, q, o], i) => { const a = vis(at(q), op.out != null ? at(op.out) : null); if (a > 0) (o && o.mono ? M : D)(s, x, y + i * gap, (o && o.size) || size, Object.assign({ align: op.align || 'left', alpha: a, color: K.black }, op.style || {}, o || {})); else KC++; });
  }
  // the clean red/black paper background for chart scenes
  function paperBg() {
    ctx.drawImage(PAPER, 0, 0, W, H);
    ctx.save(); ctx.globalAlpha = 0.9; ctx.fillStyle = K.blue;
    ctx.beginPath(); ctx.moveTo(W, 0); ctx.lineTo(W, 260); ctx.lineTo(W - 520, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = K.gold; ctx.beginPath(); ctx.moveTo(W, 260); ctx.lineTo(W, 300); ctx.lineTo(W - 560, 0); ctx.lineTo(W - 520, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = K.black; ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, H - 140); ctx.lineTo(380, H); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  const span = (a, b, ext = 0.6) => [c(a) - 0.6, ce(b) + ext];

  // ---------- extra helpers ----------
  const FIR = K.blue, ROSE = K.gold, DEEP = K.orange, RIVER = K.river, MARI = K.mari;
  const LT = (shadowCol = FIR) => ({ bg: K.cream, fg: K.black, shadowCol });
  const RO = { bg: ROSE, fg: K.black, shadowCol: K.black };
  const B = (s, x, y, size, q, out, st = {}) => banner(s, x, y, size, q, Object.assign({}, st, out != null ? { out } : {}));

  // 1. the payment nobody collects
  function sOpen() {
    plates([['jam', 0, { z: [1.0, 1.1], x: [-0.2, 0.2] }]], ce('B2') + 0.6);
    B('every weekday morning', 960, 180, 72, ['B1', 'Every weekday'], c('B2'));
    stampX('they pay with their time', 960, 880, 84, ['B1', 'with their time'], { out: c('B2') });
    B('who collects it?', 960, 170, 76, ['B2', 'Nobody collects'], ce('B2', 0.3), { bg: FIR });
    card(960, 560, 1000, 460, ['B2', 'Not the city'], () => {
      const L = [['the city', 'Not the city'], ['the bus rider', 'Not the bus'], ['the plumber', 'Not the plumber']];
      L.forEach(([s, q], i) => { const t = w('B2', q), a = fadeIn(t, 0.2); if (a <= 0) { KC += 2; return; } D(s, 0, -140 + i * 100, 64, { alpha: a }); strikeBar(-260, -140 + i * 100, 260, t + 0.35); });
      D('it just disappears', 0, 170, 58, { color: DEEP, alpha: fadeIn(w('B2', 'It just'), 0.2) });
    }, { out: ce('B2', 0.3) });
  }
  function sFee() {
    plates([['pothole', c('B3') - 0.6, { z: [1.0, 1.1] }], ['waterbill', c('B3b') - 0.3, { z: [1.0, 1.12] }], ['twobills', c('B4') - 0.3, { z: [1.0, 1.06] }], ['jam', c('B4b') - 0.3, { z: [1.1, 1.0] }], ['swap', c('B5') - 0.3, { z: [1.0, 1.08] }]], ce('B5') + 0.6);
    B('new on your utility bill', 960, 170, 80, ['B3', 'new charge'], c('B3b'), { bg: FIR });
    card(1260, 600, 980, 440, ['B3', 'Twelve dollars'], () => {
      D('$12 a month', 0, -100, 110, { color: DEEP }); Dm('for a house', 0, -10, 40);
      D('$8.40', 0, 90, 80, { color: FIR, alpha: fadeIn(w('B3', 'eight dollars'), 0.2) }); Dm('for most apartments', 0, 160, 40, { alpha: fadeIn(w('B3', 'eight dollars'), 0.2) });
    }, { out: c('B3b') });
    cite('Portland Bureau of Transportation: transportation utility fee, starts January 2027', ['B3', 'January'], c('B3b'));
    B('it\'s called a "street fee"', 960, 160, 90, ['B3b', 'street fee'], w('B3b', 'How much'), { bg: FIR });
    B('it\'s a fee for having a home', 960, 310, 90, ['B3b', 'having a home'], w('B3b', 'How much'), RO);
    card(960, 530, 1300, 620, ['B3b', 'How much'], () => {
      const L3 = [['how much you drive', 'How much'], ['when you drive', 'When you'], ['whether you drive', 'Whether you']];
      L3.forEach(([t, q], i) => { const t0 = w('B3b', q), a = fadeIn(t0, 0.2); if (a <= 0) { KC += 2; return; } D(t, 0, -185 + i * 185, 100, { alpha: a }); strikeBar(-560, -185 + i * 185, 560, t0 + 0.75); });
    }, { out: c('B4') });
    const side = (x, q, l1, l2, big, qb, col) => card(x, 760, 820, 430, q, () => { Dm(l1, 0, -140, 44); Dm(l2, 0, -80, 44); D(big, 0, 60, 150, { color: col, alpha: fadeIn(at(qb), 0.15) }); }, { out: c('B4b'), shadow: col });
    side(490, ['B4', 'a woman'], 'no car for ten years', 'bikes everywhere', 'full price', ['B4', 'Full price'], DEEP);
    side(1430, ['B4', 'A commuter'], 'drives in from Beaverton', 'every rush hour', '$0', ['B4', 'Zero'], FIR);
    stampX('cars taken off the road: 0', 960, 860, 92, ['B4b', "won't take"], { out: c('B5') });
    B('charge for the rush-hour drive', 960, 150, 72, ['B5', 'Charge for'], ce('B5', 0.2), { bg: FIR });
    B('delete the street fee', 960, 270, 72, ['B5', 'Delete'], ce('B5', 0.2), RO);
    B("close the hole in the city's budget", 960, 810, 68, ['B5', 'Close'], ce('B5', 0.2), LT());
    B('send everybody the same check', 960, 930, 72, ['B5', 'And send'], ce('B5', 0.2), { bg: FIR });
  }
  function sTitle() {
    const t0 = ce('B5') + 0.1;
    plate('title', t0 - 0.5, t0 + 5.2, { z: [1.08, 1.0] });
    const a = fadeIn(t0 + 0.3, 0.3);
    box(0, 90, W, 330, 'rgba(22,22,22,0.88)', a * eOut(prog(T, t0 + 0.2, t0 + 0.6)));
    D('the portland', 960, 175, 100, { color: K.cream, alpha: fadeIn(t0 + 0.5, 0.25) });
    D('bargain', 960, 320, 180, { color: '#e88aa0', alpha: fadeIn(t0 + 0.9, 0.25) });
  }

  // 2. two questions
  function sFight() {
    plate('council', c('C1') - 0.6, ce('C1') + 0.6, { z: [1.0, 1.1] });
    B('portland, 2026: the tax fight', 960, 170, 70, c('C1'), null);
    card(500, 560, 780, 360, ['C1', 'a higher tax'], () => {
      Dm('higher tax on big CEO pay gaps', 0, -90, 42, { color: K.grey });
      D('failed 6–6', 0, 0, 84, { alpha: fadeIn(w('C1', 'failed'), 0.2) }); Dm("on the mayor's tie-breaking vote", 0, 90, 38, { alpha: fadeIn(w('C1', 'tie-breaking'), 0.2) });
    });
    card(1420, 560, 780, 360, ['C1', 'Another plan'], () => {
      Dm('surcharge on big retailers', 0, -90, 42, { color: K.grey });
      D('1% → 4%', 0, 20, 120, { color: DEEP, alpha: fadeIn(w('C1', 'one percent'), 0.2) });
    }, { shadow: ROSE });
    cite('KGW, Dec 16, 2026 · The Chronicle, 2026', ['C1', 'failed']);
  }
  // same move for the two rival taxes: what do they actually charge for?
  function sRivals() {
    plates([['ratio', c('C1b') - 0.6, { z: [1.0, 1.06] }], ['handbag', c('C1d') - 0.3, { z: [1.0, 1.06] }]], ce('C1d') + 0.6);
    const side = (x, q, l1, l2, big, qb, col, out) => card(x, 770, 820, 410, q, () => { Dm(l1, 0, -135, 44); Dm(l2, 0, -75, 40, { color: K.grey }); D(big, 0, 60, 130, { color: col, alpha: fadeIn(at(qb), 0.15) }); }, { out, shadow: col });
    B('the CEO pay tax: same profit, same CEO pay', 960, 160, 58, ['C1b', 'same profit'], c('C1c'));
    side(490, ['C1b', 'One is a grocery'], 'grocery chain', 'typical worker: a cashier', 'taxed', ['C1b', 'gets taxed'], DEEP, c('C1c'));
    side(1430, ['C1b', 'The other is'], 'investment firm', 'typical worker: a banker', '$0 extra', ['C1b', 'owe nothing'], FIR, c('C1c'));
    B('how to dodge it', 960, 170, 84, ['C1c', 'cut that tax'], c('C1d'), LT());
    card(960, 700, 1200, 420, ['C1c', 'without touching'], () => { D("CEO's paycheck: same", 0, -95, 70); D('lowest-paid jobs: contracted out', 0, 10, 64, { color: DEEP, alpha: fadeIn(w('C1c', 'hand the lowest'), 0.2) }); D('tax: down', 0, 120, 80, { color: FIR, alpha: fadeIn(w('C1c', 'contractor'), 0.2) }); }, { out: c('C1d') });
    cite('City of Portland, Pay Ratio Surtax (LIC-5.02): public companies, CEO-to-median-worker pay', ['C1b', 'compares'], c('C1d'));
    side(490, ['C1d', 'A pack'], 'diapers', 'at Target', 'taxed', ['C1d', 'Taxed'], DEEP, w('C1d', 'The surcharge'));
    side(1430, ['C1d', 'A two-thousand'], '$2,000 handbag', 'at a local boutique', '$0', ['C1d', 'Not taxed'], FIR, w('C1d', 'The surcharge'));
    stampX("who's buying? doesn't matter", 960, 760, 84, ['C1d', "who's buying"]);
    B('how big the store is: that decides it', 960, 170, 62, ['C1d', 'It looks at'], null, RO);
    cite('Portland Clean Energy Fund FAQ: retailers with $1 billion+ in sales nationally', ['C1d', 'A pack']);
  }
  function sTwo() {
    paperBg();
    D('two different questions', 960, 170, 80, { alpha: fadeIn(c('C2'), 0.3) });
    const dial = (x, col, q, a1, l1, l2) => { const t = at(q), a = fadeIn(t, 0.25); if (a <= 0) { KC += 3; return; }
      ctx.save(); ctx.globalAlpha *= a; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, 510, 170, 0, Math.PI * 2); ctx.fill();
      ctx.translate(x, 510); ctx.rotate(lerp(-1.9, a1, eOut(prog(T, t, t + 1.2)))); ctx.fillStyle = K.cream; ctx.fillRect(-9, -150, 18, 110); ctx.restore();
      D(l1, x, 760, 52, { alpha: a }); D(l2, x, 830, 52, { alpha: a, color: col }); };
    dial(560, FIR, ['C2', 'How do we'], 0.9, 'how do we raise money', 'without doing damage?');
    dial(1360, DEEP, ['C2', 'who should'], -0.6, 'who should', 'come out ahead?');
    B('one tax for both = a bad answer to each', 960, 960, 50, ['C3', 'bad answer'], null, { bg: K.black, shadowCol: ROSE });
  }

  // 3. a good tax
  function sGood() {
    plates([['scissors', c('D1') - 0.6, { z: [1.0, 1.1] }], ['lot', c('D2') - 0.3, { z: [1.08, 1.0] }], ['ripple', c('D3') - 0.3, { z: [1.0, 1.1] }], ['jam', c('D5') - 0.3, { z: [1.12, 1.0], x: [0.3, -0.2] }]], ce('D5') + 0.6);
    B("tax a sale: some sales don't happen", 960, 170, 58, ['D1', 'Tax a sale'], c('D2'));
    B("tax a paycheck: some work doesn't happen", 960, 280, 52, ['D1', 'Tax a paycheck'], c('D2'), LT());
    stampX('deadweight loss', 960, 880, 110, ['D1', 'deadweight'], { out: c('D2') });
    B('the best known answer: tax land value', 960, 170, 62, ['D2', 'land value'], c('D3'), { bg: FIR });
    B('no trade for it to block', 960, 280, 52, ['D2', 'no trade'], c('D3'), LT());
    B('Measures 5 & 50: not without Salem', 960, 890, 60, ['D2', 'Measures'], c('D3'), RO);
    B('or: price a cost you put on others', 960, 170, 64, ['D3', 'a price on'], c('D5'), { bg: FIR });
    card(1330, 680, 900, 330, ['D4', 'your own delay'], () => {
      D('your delay: you feel it', 0, -80, 54); D("theirs: you don't", 0, 10, 54, { color: DEEP, alpha: fadeIn(w('D4', 'You don'), 0.2) });
      Dm('nothing asks you to consider it', 0, 95, 38, { color: K.grey, alpha: fadeIn(w('D4', 'nothing asks'), 0.2) });
    }, { out: c('D5') });
    B('we already ration this road', 960, 170, 68, ['D5', 'already ration'], null);
    stampX('with misery', 960, 860, 130, ['D5', 'with misery']);
  }

  // 4. the trade
  function sCharge() {
    plates([['gantry', c('E1') - 0.6, { z: [1.08, 1.0] }], ['nyc', c('E2') - 0.3, { z: [1.0, 1.1] }], ['clear', c('E3') - 0.3, { z: [1.0, 1.1], x: [-0.2, 0.2] }]], ce('E3') + 0.6);
    B('so charge for it', 960, 170, 96, ['E1', 'charge for it'], c('E2'), { bg: FIR });
    card(1330, 640, 900, 400, ['E1', 'A few dollars'], () => {
      rows([['busiest hours: a few dollars', ['E1', 'A few dollars'], { color: DEEP }], ['nights: free', ['E1', 'Free at night']], ['weekends: free', ['E1', 'free on weekends']]], -380, -100, 56, 100);
    }, { out: c('E2') });
    B('new york, year one', 960, 170, 76, ['E2', 'New York'], c('E3'));
    card(960, 640, 1200, 360, ['E2', 'eleven percent'], () => {
      D('11% fewer vehicles', 0, -70, 96, { color: FIR }); D('$550 million raised in year one', 0, 70, 76, { alpha: fadeIn(w('E2', 'half a billion'), 0.2) });
    }, { out: c('E3') });
    cite('MTA / Governor of New York, Jan 5, 2026', ['E2', 'eleven'], c('E3'));
    B('shift an hour', 480, 190, 62, ['E3', 'shift their trip'], null, LT());
    B('take a bus that moves', 1330, 190, 62, ['E3', 'take a bus'], null, { bg: RIVER });
    B('or pay a few dollars for a clear road', 960, 910, 60, ['E3', 'clear road'], null, RO);
  }
  function sSwap() {
    paperBg();
    D('the trade', 960, 140, 80, { alpha: fadeIn(c('E4'), 0.3) });
    const bar = (y, wd, col, q, lab, val) => { const t = at(q), u = eOut(prog(T, t, t + 0.8)); if (u <= 0) { KC += 3; return; }
      D(lab, 620, y, 50, { align: 'right', alpha: u }); box(660, y - 55, wd * u, 110, col); frame(660, y - 55, wd * u, 110, K.black, 4); D(val, 690 + wd * u, y, 70, { align: 'left', alpha: clamp(u * 2 - 1) }); };
    bar(360, 56 * 15, FIR, ['E4', 'fifty-six'], 'rush-hour, after costs', '$56M');
    bar(530, 47 * 15, ROSE, ['E4', 'forty-seven'], 'street fee', 'up to $47M');
    if (T > w('E5', 'comes off')) strikeBar(200, 530, 660 + 47 * 15, w('E5', 'comes off')); else KC++;
    stampX('swap them', 960, 780, 140, ['E5', 'swap them']);
    B('whatever is left: more for streets', 960, 930, 48, ['E5', "Whatever's left"], null, LT());
    cite("proposal's own target · PBOT", ['E4', 'proposal']);
  }
  function sSave() {
    plates([['mailbox', c('E6') - 0.6, { z: [1.0, 1.1] }], ['paving', c('E7') - 0.3, { z: [1.06, 1.0] }]], ce('E7') + 0.6);
    card(1370, 440, 900, 520, ['E6', 'The house saves'], () => {
      D('$144 a year', 0, -170, 104, { color: FIR }); Dm('back to a house', 0, -80, 42);
      D('about $100', 0, 30, 84, { color: DEEP, alpha: fadeIn(w('E6', 'about a hundred'), 0.2) }); Dm('back to most apartments', 0, 110, 42, { alpha: fadeIn(w('E6', 'about a hundred'), 0.2) });
      Dm('less with utility bill assistance', 0, 200, 34, { color: K.grey, alpha: fadeIn(w('E6', 'already get help'), 0.2) });
    }, { out: c('E7') });
    B('a flat fee bites small paychecks hardest', 960, 900, 54, ['E6', 'bigger bite'], c('E7'), RO);
    B('and the streets still get fixed', 960, 180, 76, c('E7'), null, { bg: FIR });
  }

  // 5. who pays
  function sWho() {
    plates([['aide', c('F1') - 0.6, { z: [1.0, 1.1] }], ['waiver', c('F2') - 0.3, { z: [1.0, 1.08] }], ['check', c('F2b') - 0.3, { z: [1.0, 1.08] }], ['suburb', c('F3') - 0.3, { z: [1.1, 1.0] }], ['border', c('F4') - 0.3, { z: [1.0, 1.08] }], ['gantry', w('F4', "can't move", -0.3), { z: [1.0, 1.08] }]], ce('F4') + 0.6);
    B('the person with no choice', 960, 180, 76, ['F1', 'no choice'], c('F2'));
    B('has to be across the river at 8', 960, 890, 58, ['F1', 'across the river'], c('F2'), LT());
    B('the usual fix: waive the charge', 960, 160, 76, ['F2', 'waive the charge'], c('F2b'));
    const pair = (x, q, l1, big, qb, col) => card(x, 760, 820, 340, q, () => { Dm(l1, 0, -95, 46); D(big, 0, 40, 120, { color: col, alpha: fadeIn(at(qb), 0.15) }); }, { out: c('F2b'), shadow: col });
    pair(490, ['F2', 'only get by'], 'drives in at rush hour', 'help', ['F2', 'driving downtown'], FIR);
    pair(1430, ['F2', 'The aide who'], 'takes the bus', '$0', ['F2', 'gets nothing'], DEEP);
    B('and every waived car still slows the bus', 960, 290, 56, ['F2', 'every waived'], c('F2b'), RO);
    B('everyone pays the same charge', 960, 170, 76, ['F2b', 'everyone pays'], c('F3'));
    B('everyone gets the same check', 960, 300, 76, ['F2b', 'everyone gets'], c('F3'), { bg: FIR });
    card(960, 720, 1500, 380, ['F2c', 'Someone with'], () => {
      Dm('bottom fifth, drives in every workday', -350, -120, 42, { color: K.grey }); D('≈ $837 behind', -350, -20, 76, { color: DEEP, alpha: fadeIn(w('F2c', 'comes out behind'), 0.2) });
      const t = fadeIn(w('F2c', 'average household'), 0.2); Dm('bottom fifth, on average', 350, -120, 42, { color: K.grey, alpha: t }); D('≈ $364 ahead', 350, -20, 76, { color: FIR, alpha: fadeIn(w('F2c', 'three hundred sixty'), 0.2) });
      Dm("per year, both halves running, proposal's rough estimate at $5 a trip", 0, 115, 36, { alpha: fadeIn(w('F2c', 'estimate'), 0.2) });
    }, { out: c('F3') });
    B('many rush-hour drivers live outside the city', 960, 180, 58, ['F3', 'outside the city'], c('F4'));
    B('the household fee never reaches them', 960, 890, 58, ['F3', 'never reaches'], c('F4'), RO);
    const cut = w('F4', "can't move", -0.3);
    card(960, 250, 1340, 330, ['F4', 'four percent'], () => {
      D('the 4% surcharge', 0, -95, 64, { color: DEEP });
      Dm('exempt: groceries, medicine', 0, -15, 42, { alpha: fadeIn(w('F4', 'Groceries'), 0.2) }); Dm('taxed: detergent, diapers', 0, 45, 42, { alpha: fadeIn(w('F4', 'detergent'), 0.2) });
      Dm('not in Beaverton. not in Clackamas County.', 0, 110, 42, { color: FIR, alpha: fadeIn(w('F4', 'Beaverton doesn'), 0.2) });
    }, { out: cut });
    cite('Portland Clean Energy Fund FAQ: SNAP-eligible groceries and medicine exempt', ['F4', 'Groceries'], cut);
    stampX("you can't move a bridge", 960, 860, 104, ['F4', "can't move"]);
    B('nights and weekends: free', 960, 180, 76, ['F4', 'nights and weekends'], null, { bg: FIR });
  }

  // 6. the law
  function sLaw() {
    plates([['mailbox', c('G1') - 0.6, { z: [1.08, 1.0] }], ['law', c('G2') - 0.3, { z: [1.0, 1.1] }], ['paving', c('G3') - 0.3, { z: [1.0, 1.08] }]], ce('G3') + 0.6);
    B('why not just mail everyone a check?', 960, 180, 64, ['G1', 'mail everyone'], c('G2'));
    card(960, 560, 1500, 420, ['G2', 'money from'], () => {
      Dm('Oregon Constitution, Article IX, Section 3a', 0, -140, 40, { color: K.grey });
      Dm('money from charges on driving "shall be used', 0, -60, 46); Dm('exclusively" for "public highways, roads, streets"', 0, 5, 46);
      D('cash rebates: likely ineligible', 0, 120, 64, { color: DEEP, alpha: fadeIn(w('G2', 'cash rebates'), 0.2) });
    }, { out: c('G3') });
    cite('Equitable Mobility Task Force, meeting 9 summary (ODOT interpretation), Oct 2020', ['G2', 'materials'], c('G3'));
    B('road money → roads', 960, 180, 88, ['G3', 'Road money'], null, { bg: FIR });
    B('flat fee → gone', 960, 890, 88, ['G3', 'goes away'], null, RO);
  }

  // parking, and the check
  function sPark() {
    plates([['curb', c('P1') - 0.6, { z: [1.08, 1.0] }], ['stalls', c('P3') - 0.3, { z: [1.0, 1.08] }]], ce('P4') + 0.6);
    B('want a check? use parking money', 960, 170, 66, ['P1', 'Parking'], c('P2'), { bg: FIR });
    B('priced too low, so always full', 960, 170, 64, ['P2', 'too low'], c('P3'));
    stampX('a space open on every block', 960, 890, 74, ['P2', 'a space or two'], { out: c('P3') });
    B('a flat monthly charge per stall', 960, 170, 64, ['P3', 'flat monthly'], null, { bg: FIR });
    card(960, 760, 1000, 260, ['P4', 'thirty million'], () => { D('≈ $30 million a year', 0, -25, 100, { color: DEEP }); Dm("proposal's estimate", 0, 75, 36, { color: K.grey }); });
    B('part of it: meters in new places', 960, 290, 54, ['P4', 'adding meters'], null, LT());
  }
  function sCheck() {
    plate('check', c('K1') - 0.6, ce('K3') + 0.6, { z: [1.0, 1.1] });
    card(960, 540, 1100, 380, ['K1', 'eighteen million'], () => { D('$18 million a year', 0, -70, 100, { color: FIR }); D('≈ $62 per household', 0, 50, 72, { alpha: fadeIn(w('K1', 'sixty-two'), 0.2) }); Dm('split evenly across ~292,000 households', 0, 125, 32, { color: K.grey, alpha: fadeIn(w('K1', 'sixty-two'), 0.2) }); }, { out: c('K2') });
    card(960, 540, 1500, 560, c('K2'), () => {
      const row = (y, a, q, lab, x, col) => { const t = fadeIn(w('K2', q), 0.25); if (t <= 0) { KC += 2; return; } D(lab, -660, y, 54, { align: 'left', alpha: t, color: K.grey }); D(a, 660, y, 64, { align: 'right', alpha: t, color: col }); };
      row(-170, '$101 + $62 = $163', 'An apartment', 'apartment', 0, DEEP);
      row(-40, '$144 + $62 = $206', 'A house', 'house', 0, FIR);
      box(-660, 50, 1320, 6, K.black, fadeIn(w('K2', 'before whatever'), 0.2));
      Dm('street fee saved + check, per year', 0, 110, 42, { alpha: fadeIn(w('K2', 'before whatever'), 0.2) });
      Dm('before rush-hour and parking charges', 0, 180, 42, { color: DEEP, alpha: fadeIn(w('K2', 'before whatever'), 0.2) });
    }, { out: c('K3') });
    B('same check for everybody', 960, 200, 80, ['K3', 'same check'], null, { bg: FIR });
    B('no income test, no cliff', 960, 890, 76, ['K3', 'no income test'], null, RO);
  }

  // track 2: the income tax, the bigger check, and the plan it replaces
  function sVote() {
    plates([['hole', c('T1') - 0.6, { z: [1.0, 1.1] }], ['ballot', c('T2') - 0.3, { z: [1.06, 1.12] }], ['share', c('T3') - 0.3, { z: [1.07, 1.14] }], ['check', c('T4') - 0.3, { z: [1.1, 1.0] }], ['desk', c('T5') - 0.3, { z: [1.0, 1.06] }], ['council', c('N1') - 0.3, { z: [1.0, 1.08] }], ['kitchen', c('N2') - 0.3, { z: [1.06, 1.12] }]], ce('N2') + 0.6);
    B("the hole in the city's budget", 960, 170, 76, ['T1', 'hole in its'], c('T2'));
    stampX('$34.5 million, every year', 1330, 400, 78, ['T1', 'Thirty-four'], { out: c('T2') });
    cite('City of Portland forecast, Dec 2026: ongoing General Fund gap', ['T1', 'Thirty-four'], c('T2'));
    B('part two: ask the voters', 960, 160, 80, ['T2', 'voters'], c('T3'), { bg: FIR });
    B("0.5% of residents' taxable income", 960, 780, 72, ['T2', 'half a percent'], c('T3'), RO);
    B("commuters from outside don't pay this one", 960, 910, 54, ['T2', 'Commuters'], c('T3'), LT());
    card(960, 560, 1500, 680, ['T3', 'The first'], () => {
      const row = (y, l, v, q, col, sz = 66) => { const a = fadeIn(w('T3', q), 0.25); if (a <= 0) { KC += 2; return; } D(l, -670, y, 50, { align: 'left', alpha: a, color: K.grey }); D(v, 670, y, sz, { align: 'right', alpha: a, color: col }); };
      row(-250, 'first: close the hole', '$34.5M', 'The first', DEEP);
      row(-140, 'then: split the rest evenly', '≈ $98M', 'Every other', FIR);
      box(-670, -75, 1340, 6, K.black, fadeIn(w('T3', 'three hundred'), 0.2));
      row(-5, 'income tax check', '≈ $335', 'three hundred', K.black);
      row(100, 'parking check', '+ $62', 'parking check', K.black);
      row(225, 'per household, per year', '≈ $397', 'four hundred', FIR, 110);
    }, { out: c('T4') });
    cite("proposal's rough estimate: 10% lost to collection and avoidance", ['T3', 'three hundred'], c('T4'));
    B('same rate. same check.', 960, 150, 80, ['T4', 'same rate'], c('T5'), { bg: FIR });
    card(960, 640, 1400, 640, ['T4', 'So a household'], () => {
      Dm('income tax minus its check, per household per year', 0, -270, 36, { color: K.grey });
      const V = [['bottom fifth', 294], ['second', 175], ['middle', 63], ['fourth', -113], ['top fifth', -1145]], t0 = w('T4', 'So a household');
      V.forEach(([l, v], i) => { const s = i < 4 ? t0 + 0.4 + i * 0.35 : w('T4', 'The top fifth'), u = eOut(prog(T, s, s + 0.7)), y = -190 + i * 92; if (u <= 0) { KC += 2; return; }
        D(l, -250, y, 46, { align: 'right', alpha: u }); const wd = Math.abs(v) * 0.55 * u; box(-220, y - 30, wd, 60, v > 0 ? FIR : DEEP);
        D((v > 0 ? '+$' : '−$') + Math.abs(v).toLocaleString('en-US'), -195 + wd, y, 50, { align: 'left', alpha: clamp(u * 2 - 1), color: v > 0 ? FIR : DEEP }); });
      Dm('break-even: about $67,000 in taxable income', 0, 278, 38, { alpha: fadeIn(w('T4', 'sixty-seven'), 0.2) });
    }, { out: c('T5') });
    B('the trade-off: it discourages some work', 960, 170, 62, ['T5', 'discourages'], c('N1'));
    B('so it stops at half a percent', 960, 890, 72, ['T5', 'stops at'], c('N1'), RO);
    B('where the 4% surcharge goes', 960, 160, 76, ['N1', 'four percent'], c('N2'));
    card(960, 620, 1400, 460, ['N1', 'eight hundred'], () => {
      D('up to $800M a year', 0, -110, 100, { color: DEEP }); Dm('before the taxes it cancels', 0, -20, 42, { alpha: fadeIn(w('N1', 'before the taxes'), 0.2) });
      D('about $450M: city services', 0, 110, 76, { alpha: fadeIn(w('N1', 'four hundred fifty'), 0.2) });
    }, { out: c('N2') });
    cite('The Chronicle, 2026, on the PDX New Deal', ['N1', 'eight hundred'], c('N2'));
    B('the city picks', 470, 800, 72, ['N2', 'city picks'], null, LT());
    B('you pick', 1450, 800, 84, ['N2', 'Cash does'], null, { bg: FIR });
    B('close the hole, hand back the rest', 960, 950, 68, ['N2', 'closes the hole'], null, RO);
  }
  function sRepairs() {
    plates([['ramp', c('S1') - 0.6, { z: [1.0, 1.08] }], ['surtax', c('S2b') - 0.3, { z: [1.0, 1.08] }], ['condo', c('S3') - 0.3, { z: [1.0, 1.1] }]], ce('S3') + 0.6);
    B('three repairs', 960, 170, 100, ['S1', 'three repairs'], c('S2'));
    card(1330, 640, 980, 440, ['S2', 'up to a hundred'], () => {
      Dm('city business tax, 2027', 0, -160, 40, { color: K.grey });
      D('$100,000 in sales: exempt', 0, -80, 56);
      D('$100,001: tax on it all', 0, 15, 60, { color: DEEP, alpha: fadeIn(w('S2', 'one dollar over'), 0.2) });
      Dm('(its whole net income)', 0, 80, 36, { alpha: fadeIn(w('S2', 'whole net'), 0.2) });
      D('make the cliff a ramp', 0, 160, 54, { color: FIR, alpha: fadeIn(w('S2', 'ramp'), 0.2) });
    }, { out: c('S2b') });
    cite('City of Portland, business license tax exemption (Council, April 2026)', ['S2', 'exempt'], c('S2b'));
    B('repeal the CEO pay surtax', 1330, 330, 68, ['S2b', 'repeal it'], c('S3'), RO);
    card(1330, 640, 980, 400, ['S2b', 'surtax on big'], () => {
      Dm("added to a public company's city business tax", 0, -140, 36, { color: K.grey });
      D('CEO paid 100x the median: +10%', 0, -70, 50); D('250x or more: +25%', 0, 0, 50);
      D('aimed at the CEO,', 0, 80, 46, { color: DEEP, alpha: fadeIn(w('S2b', 'aimed at'), 0.2) }); D('billed to the company', 0, 140, 54, { color: DEEP, alpha: fadeIn(w('S2b', 'bill goes'), 0.2) });
    }, { out: c('S3') });
    cite('City of Portland, Pay Ratio Surtax (LIC-5.02)', ['S2b', 'surtax on big'], c('S3'));
    B('the affordable condo rule, after 9 years', 960, 170, 60, ['S3', 'affordable housing rule'], null);
    stampX('3 condos', 960, 860, 150, ['S3', 'three affordable']);
    B('plus a hidden cost on new homes', 960, 290, 60, ['S3', 'hidden cost'], null, LT());
    B('repeal it', 960, 410, 84, ['S3', 'repeal it'], null, RO);
    cite('Sightline Institute, 2025-2026', ['S3', 'three affordable']);
  }
  function sFine() {
    plates([['desk', c('V1') - 0.6, { z: [1.0, 1.08] }], ['salem', c('V2') - 0.3, { z: [1.08, 1.0] }]], ce('V2') + 0.6);
    card(960, 560, 1500, 640, ['V1', 'The dollar'], () => {
      D('before anyone votes', 0, -245, 50, { color: K.grey });
      rows([["figures are the proposal's estimates", ['V1', 'estimates']], ["the city hasn't run them", ['V1', "hasn't run"]], ['likely needs federal approval', ['V1', 'federal approval']], ['target start: January 2030', ['V1', 'target start']], ['about 3 years of street fee first', ['V1', 'three years']], ['city lawyers sign off', ['V1', 'city lawyers']]], -620, -150, 52, 78);
    }, { out: c('V1b') });
    card(960, 560, 1500, 560, ['V1b', 'The income tax'], () => {
      D('the income tax half', 0, -205, 50, { color: K.grey });
      rows([['needs a public vote', ['V1b', 'public vote']], ['some high earners could leave', ['V1b', 'high earners']], ['bad year: the check shrinks', ['V1b', 'bad year']], ["doesn't cover the $76M one-time gap", ['V1b', 'not the seventy']]], -620, -95, 56, 92);
    }, { out: c('V2') });
    B('still off the table: taxing land value', 960, 170, 64, ['V2', 'off the table'], null);
    B('needs Salem and a statewide vote', 960, 290, 60, ['V2', 'take Salem'], null, LT());
    B('it could replace the income tax', 960, 890, 70, ['V2', 'replace the'], null, { bg: FIR });
  }

  // 7. close
  function sEnd() {
    const t0 = c('H1') - 0.6;
    plate('close', t0, ce('H2') + 6, { z: [1.12, 1.0] });
    B("you're paying for rush hour now", 960, 180, 72, ['H1', 'paying for rush'], c('H2'));
    B('in time', 620, 880, 84, ['H1', 'You pay in time'], c('H2'), LT());
    B("plus a fee that won't fix it", 1280, 880, 64, ['H1', 'flat street fee'], c('H2'), RO);
    const a = fadeIn(c('H2') - 0.1, 0.4);
    if (a > 0) {
      box(0, 300, W, 520, 'rgba(22,22,22,0.88)', a);
      D('charge for rush hour and parking.', 960, 410, 88, { color: K.cream, alpha: fadeIn(w('H2', 'Charge for'), 0.3) });
      D('delete the street fee.', 610, 530, 72, { color: '#e88aa0', alpha: fadeIn(w('H2', 'Delete'), 0.3) }); D('close the gap.', 1395, 530, 72, { color: '#e88aa0', alpha: fadeIn(w('H2', 'Close'), 0.3) });
      D('send everyone the same check.', 960, 640, 88, { color: K.cream, alpha: fadeIn(w('H2', 'send everyone'), 0.3) });
      M('the portland bargain', 960, 760, 38, { color: K.cream, alpha: fadeIn(ce('H2', 0.4), 0.4) });
    } else KC += 5;
  }

  // ---------- assembly ----------
  function buildScenes() {
    const S = (id, draw, paper = false, lead = 0.6) => ({ start: Math.max(0, c(id) - lead), draw, paper });
    SCN = [{ start: 0, draw: sOpen }, S('B3', sFee), { start: ce('B5') - 0.1, draw: sTitle }, S('C1', sFight), S('C1b', sRivals), S('C2', sTwo, true), S('D1', sGood), S('E1', sCharge), S('E4', sSwap, true), S('E6', sSave), S('G1', sLaw), S('P1', sPark), S('K1', sCheck), S('T1', sVote), S('S1', sRepairs), S('F1', sWho), S('V1', sFine), S('H1', sEnd)];
    const E = [];
    SCN.slice(1).forEach((s) => E.push({ name: 'cut', t: s.start + 0.05 }));
    E.push({ name: 'title', t: ce('B5') + 0.3 });
    EVENTS = E.sort((a, b) => a.t - b.t);
  }

  function wrapLines(s, max) {
    const words = s.split(' '), out = []; let cur = '';
    words.forEach((w) => { if ((cur + ' ' + w).trim().length > max) { out.push(cur.trim()); cur = w; } else cur += ' ' + w; });
    if (cur.trim()) out.push(cur.trim());
    return out;
  }
  function drawCaption(t) {
    const id = TL.order.find((k) => t >= TL.lines[k].start - 0.1 && t <= TL.lines[k].end + 0.2);
    if (!id) return;
    const rows = wrapLines(TL.lines[id].text, 64);
    ctx.save();
    ctx.font = `500 38px 'Oswald'`;
    const w = Math.max(...rows.map((r) => ctx.measureText(r).width)) + 60, h = rows.length * 48 + 24;
    ctx.fillStyle = 'rgba(42,38,51,0.78)';
    ctx.fillRect(960 - w / 2, 1060 - h, w, h);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    rows.forEach((r, i) => ctx.fillText(r, 960, 1060 - h + 36 + i * 48));
    ctx.restore();
  }

  function render(t) {
    T = t; KC = 0;
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    ctx.globalAlpha = 1;
    ctx.drawImage(PAPER, 0, 0, W, H);
    let i = 0; for (let k = 0; k < SCN.length; k++) if (SCN[k].start <= t) i = k;
    const TR = 0.6, dt = t - SCN[i].start;
    const one = (k, a) => {
      ctx.save(); ctx.globalAlpha = a; KC = k * 5000;
      if (SCN[k].paper) ctx.drawImage(PAPER, 0, 0, W, H);
      SCN[k].draw(t); ctx.restore();
    };
    if (i > 0 && dt < TR) { one(i - 1, 1); one(i, eIO(dt / TR)); }
    else one(i, 1);
    if (CAPTIONS) drawCaption(t);
    const fi = 1 - prog(t, 0, 0.6), fo = prog(t, TL.total - 0.8, TL.total);
    if (fi > 0 || fo > 0) { ctx.fillStyle = `rgba(248,241,227,${Math.max(fi * 0.0, fo)})`; ctx.fillRect(0, 0, W, H); }
    if (fi > 0) { ctx.fillStyle = `rgba(0,0,0,${fi})`; ctx.fillRect(0, 0, W, H); }
  }

  function srt() {
    const f = (s) => { const ms = Math.round(s * 1000), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, se = Math.floor(ms / 1000) % 60, r = ms % 1000; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(se).padStart(2, '0')},${String(r).padStart(3, '0')}`; };
    let n = 1, out = '';
    TL.order.forEach((id) => {
      const L = TL.lines[id];
      // split long lines into sentence-ish chunks, time proportional to length
      const parts = L.text.match(/[^.?!:]+[.?!:]*\s*/g) || [L.text];
      const total = parts.reduce((s, p) => s + p.length, 0); let acc = 0;
      parts.forEach((p) => {
        const a = L.start + (acc / total) * L.dur; acc += p.length; const b = L.start + (acc / total) * L.dur;
        out += `${n++}\n${f(a)} --> ${f(b)}\n${wrapLines(p.trim(), 42).join('\n')}\n\n`;
      });
    });
    return out;
  }

  async function loadNarration(ac) {
    let man = null;
    try { const r = await fetch('../narration/manifest.json', { cache: 'no-store' }); if (r.ok) man = await r.json(); } catch (e) { /* no narration yet */ }
    if (!man) return { durs: null, bufs: {} };
    const durs = {}, bufs = {};
    await Promise.all(Object.keys(man.lines).map(async (id) => {
      const info = man.lines[id];
      durs[id] = { duration: info.duration, chars: info.chars };
      if (ac) {
        try { const r = await fetch('../narration/' + info.file); bufs[id] = await ac.decodeAudioData(await r.arrayBuffer()); } catch (e) { console.warn('narration', id, e); }
      }
    }));
    return { durs, bufs, voice: man.voice };
  }

  async function init() {
    cv = document.getElementById('c');
    ctx = cv.getContext('2d');
    rc = rough.canvas(cv);
    const fonts = [
      new FontFace('Oswald', 'url(fonts/oswald-latin-700-normal.woff2)', { weight: '700' }),
      new FontFace('Oswald', 'url(fonts/oswald-latin-500-normal.woff2)', { weight: '500' }),
      new FontFace('Oswald', 'url(fonts/oswald-latin-400-normal.woff2)', { weight: '400' }),
      new FontFace('IBM Plex Mono', 'url(fonts/ibm-plex-mono-latin-500-normal.woff2)', { weight: '500' }),
      new FontFace('IBM Plex Mono', 'url(fonts/ibm-plex-mono-latin-400-normal.woff2)', { weight: '400' }),
      new FontFace('Caveat', 'url(fonts/caveat-latin-700-normal.woff2)', { weight: '700' }),
      new FontFace('Patrick Hand', 'url(fonts/patrick-hand-latin-400-normal.woff2)', { weight: '400' }),
    ];
    await Promise.all(fonts.map((f) => f.load().then((ff) => document.fonts.add(ff))));
    SCRIPT = await (await fetch('script.json', { cache: 'no-store' })).json();
    const tmp = new (window.OfflineAudioContext)(2, 48000, 48000);
    const n = await loadNarration(tmp);
    NARR = n.bufs;
    TL = buildTimeline(SCRIPT, n.durs);
    const names = (await (await fetch('../gemini/plates.json', { cache: 'no-store' })).json());
    await Promise.all(names.map((n) => new Promise((res) => { const im = new Image(); im.onload = () => { IMG[n] = im; res(); }; im.onerror = () => { console.warn('missing plate', n); res(); }; im.src = '../gemini/plates/' + n + '.jpg'; })));
    buildScenes();
    PAPER = makePaper();
    return { duration: TL.total, hasNarration: !!n.durs };
  }

  function setScale(s) { SCALE = s; cv.width = Math.round(W * s); cv.height = Math.round(H * s); }

  async function renderAudio() {
    const sr = 48000, ac = new OfflineAudioContext(2, Math.ceil(TL.total * sr), sr);
    // re-decode narration into this context's sample rate
    const n = await loadNarration(ac);
    EPAudio.build(ac, { TL, events: EVENTS, narr: n.bufs, from: 0, base: 0 });
    const buf = await ac.startRendering();
    window.__wav = EPAudio.wav(buf);
    return window.__wav.length;
  }
  // hand the WAV back in base64 slices; one giant string over CDP is pathologically slow
  function audioChunk(i, size) {
    const sub = window.__wav.subarray(i, i + size);
    let s = ''; const CH = 0x8000;
    for (let k = 0; k < sub.length; k += CH) s += String.fromCharCode.apply(null, sub.subarray(k, k + CH));
    return btoa(s);
  }

  window.EP = {
    ready: null,
    get duration() { return TL.total; },
    render,
    setScale,
    setCaptions(v) { CAPTIONS = !!v; },
    frame(t, q = 0.92) { render(t); return cv.toDataURL('image/jpeg', q); },
    renderAudio,
    audioChunk,
    srt,
    timeline: () => TL,
    events: () => EVENTS,
  };
  window.EP.ready = init();

  // ---------- live preview player ----------
  window.addEventListener('DOMContentLoaded', () => {
    if (Q.has('render')) return;
    const ui = document.getElementById('ui');
    let ac = null, t0 = 0, from = 0, playing = false, raf = 0, live = null;
    const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    const tick = () => {
      const t = playing ? from + (ac.currentTime - t0) : from;
      render(Math.min(t, TL.total));
      document.getElementById('time').textContent = `${fmt(t)} / ${fmt(TL.total)}`;
      document.getElementById('bar').style.width = `${(100 * t) / TL.total}%`;
      if (playing && t >= TL.total) stop();
      raf = requestAnimationFrame(tick);
    };
    async function play(at) {
      if (ac) await ac.close();
      ac = new AudioContext({ sampleRate: 48000 });
      const n = await loadNarration(ac);
      from = at; t0 = ac.currentTime + 0.12;
      live = EPAudio.build(ac, { TL, events: EVENTS, narr: n.bufs, from, base: t0 });
      playing = true; ui.classList.add('playing');
    }
    function stop() { if (ac) { from = from + (ac.currentTime - t0); ac.close(); ac = null; } playing = false; ui.classList.remove('playing'); }
    EP.ready.then(() => {
      tick();
      document.getElementById('play').onclick = () => (playing ? stop() : play(from >= TL.total - 0.1 ? 0 : from));
      document.getElementById('seek').onclick = (e) => { const r = e.currentTarget.getBoundingClientRect(); const at = ((e.clientX - r.left) / r.width) * TL.total; if (playing) play(at); else from = at; };
      window.addEventListener('keydown', (e) => {
        if (e.code === 'Space') { e.preventDefault(); document.getElementById('play').click(); }
        if (e.key === 'c') CAPTIONS = !CAPTIONS;
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { const at = clamp((playing ? from + ac.currentTime - t0 : from) + (e.key === 'ArrowRight' ? 5 : -5), 0, TL.total); if (playing) play(at); else from = at; }
      });
    });
    void raf; void live;
  });
})();
