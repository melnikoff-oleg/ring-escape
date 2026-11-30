// Ring escape simulation, rebuilt from a frame-by-frame study of the reference video.
// One canvas, no libraries. Frame n (0-based, 60 fps) is a pure function of n.
// window.renderFrame(n) draws it. Opened in a browser it just plays.
//
// The whole video is: 2,000 rings that each miss one arc (the gap), one ball, one number.
// Rules are in CFG and the short functions below. reference_data.js holds what was measured
// from the reference: each ring's gap edges, the ring palette, and how fast rings fall per frame.

const CFG = {
  W: 1080, H: 1920, FPS: 60, FRAMES: 3519,
  CX: 539.5, CY: 901.9,
  RINGS: 2000,
  R0: 234, G: 1.0264,          // ring i (1..2000) sits at R0 * G^(i - Q). Q = rings destroyed so far (can be 12.4).
                               // A ring dies when it reaches R0, the edge of the centre disc. At rest the first ring is at 240.
  OMEGA: 0.25787,              // all rings turn together, degrees per frame (15.47 a second)
  PAL_PERIOD: 64.08,           // the colour pattern repeats every 64.18 rings
  // The colours are not locked to the rings. They are a round gradient whose centre circles the middle:
  // 50 px out, one lap every 17.9 s, the opposite way to the rings. Its bands shrink inward with the rings.
  COL_ORBIT_R: 50, COL_ORBIT_W: -0.3345, COL_ORBIT_A0: -83.4,   // radius px, degrees per frame, angle at frame 0
  BEAT: 31.7,                  // one beat of the song in frames (113.5 BPM). The ball hits the wall once a beat
  WALL: 227,                   // the ball's centre turns back at this radius
  BALL_SPEED: 13.2,            // px per frame the ball should fly at in a random show (the reference: 12 to 14)
  REST_R: 228, REST_ANG: 12,   // where the ball parks in the gap: 12 degrees off the gap centre
  HUE0: 30.7, HUE_RATE: 1.765, // ball colour: hue in degrees = HUE0 + HUE_RATE * frame
  // Rings come in blocks. Inside a block all gaps line up. The next block's gap is turned away,
  // so the ball is blocked there and goes back to bouncing. centre = gap centre at frame 0.
  BLOCKS: [
    { first: 0,    centre: -131.985 },
    { first: 350,  centre: -85.825 },
    { first: 630,  centre: -132.13 },
    { first: 770,  centre: -85.44 },
    { first: 820,  centre: -131.865 },
    { first: 1150, centre: -178.4 },
    { first: 1250, centre: -103.64 },
    { first: 1300, centre: -57.32 },
  ],
  GAP_HALF: 22.75,
  // Cue frames (1-based), read from the reference. They sit on the song's bar lines.
  // The ball bounces from `from` to `to`, hitting the wall `hits` times at even steps (one per beat),
  // each hit a fixed angle further on (the short way to the exit plus `turns` full circles),
  // and leaves through the gap centre exactly at `to`. Between phases it is parked and rings fall.
  BOUNCES: [
    { from: -15.0, to: 334.6, hits: 11, turns: 4, firstHit: 3.0 },   // the video opens mid-flight
    { from: 619.7,  to: 840.7,  hits: 7, turns: 2 },
    { from: 1126.7, to: 1348.7, hits: 7, turns: 4 },
    { from: 1476.2, to: 1601.2, hits: 4, turns: 1 },
    { from: 1634.8, to: 1855.8, hits: 7, turns: 4 },
    { from: 2112.8, to: 2364.8, hits: 8, turns: 3 },
    { from: 2431.3, to: 2620.3, hits: 6, turns: 2 },
    { from: 2654.7, to: 2876.7, hits: 7, turns: 2 },
  ],
  END_FRAME: 3261.9,           // last ring falls here, then the round sound picture
  SAT: 1.25, GLOW_W: 8, GLOW_A: 0.19, LINE_W: 3.0,   // ring look: colour strength, soft glow around each line, line width
  BG: [3, 4, 13],
};

// 20 colour themes for random shows: the gradient each one runs through
window.THEMES = {
  blue: 'reference', rainbow: 'rainbow',
  silver: [[178, 188, 235], [238, 243, 255]],
  gold: [[236, 128, 30], [255, 220, 110]],
  sunset: [[255, 94, 98], [255, 153, 102], [255, 210, 120]],
  ocean: [[0, 119, 200], [0, 190, 225], [150, 230, 245]],
  aurora: [[0, 255, 170], [0, 200, 255], [140, 100, 255]],
  neon: [[255, 0, 150], [0, 229, 255]],
  fire: [[255, 60, 20], [255, 150, 0], [255, 230, 90]],
  ice: [[120, 170, 255], [160, 220, 255], [232, 250, 255]],
  emerald: [[0, 150, 110], [0, 205, 125], [130, 255, 185]],
  candy: [[255, 120, 200], [255, 200, 120], [150, 220, 255]],
  violet: [[140, 80, 255], [220, 120, 255], [255, 140, 220]],
  lava: [[150, 20, 90], [255, 30, 60], [255, 120, 30]],
  mint: [[90, 200, 255], [120, 255, 214], [205, 255, 240]],
  rose: [[230, 80, 130], [255, 110, 150], [255, 195, 205]],
  cyber: [[0, 255, 200], [255, 0, 220], [255, 240, 0]],
  peach: [[255, 130, 150], [255, 170, 130], [255, 218, 175]],
  forest: [[30, 150, 110], [80, 200, 90], [195, 232, 95]],
  cosmic: [[90, 60, 255], [255, 70, 180], [60, 200, 255]],
};
// a random show (gen.js, ?seed=N) replaces the measured reference
if (window.SHOW) {
  const SH = window.SHOW;
  CFG.BLOCKS = SH.blocks; CFG.BOUNCES = SH.bounces; CFG.END_FRAME = SH.END; CFG.FRAMES = SH.FRAMES;
  CFG.COL_ORBIT_A0 = SH.colourAngle; CFG.HUE0 = SH.hue0;
  CFG.BALL_SPEED = 13.2 * (SH.speed || 1);
  window.REF.gap = SH.gap; window.REF.timeline = SH.timeline; window.REF_SPARKS = null;
  // Colour themes. Each is a gradient the rings run through, round and round. The background and the centre disc
  // take a very dark shade of the first colour. 'blue' keeps the reference's own colours.
  const stops = window.THEMES[SH.theme];
  if (stops === 'rainbow' || Array.isArray(stops)) {
    const at = (u) => {
      if (stops === 'rainbow') { const h = u * 360, f = (n) => { const k = (n + h / 30) % 12; return 0.62 - 0.36 * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }; return [f(0) * 255, f(8) * 255, f(4) * 255]; }
      const x = u * stops.length, i = Math.floor(x) % stops.length, t = x - Math.floor(x), e = t * t * (3 - 2 * t);
      return mix(stops[i], stops[(i + 1) % stops.length], e);
    };
    window.REF.palette = Array.from({ length: 66 }, (_, j) => at(j / 66).map(Math.round));
    const c0 = stops === 'rainbow' ? [120, 80, 255] : stops[0];
    CFG.BG = c0.map((v) => v * 0.014); CFG.DISC = c0.map((v) => 7 + v * 0.07); CFG.SAT = 1.05; CFG.THEMED = true;
  }
}
const SONG = window.SONG || window.REF;      // sound data for the ending: the new song's, or the reference's
// the number's font: ?font=wix | inter | montserrat | bebas. Default: Open Sans ExtraBold, like the reference.
// New videos use Wix Madefor Display (Oleg's pick). The replay of the reference keeps Open Sans.
const NUM_FONT = { wix: '600 128px "Wix Madefor Display"', inter: '700 122px Inter', montserrat: '800 116px Montserrat', bebas: '400 168px "Bebas Neue"' }[new URLSearchParams(location.search).get('font') || (window.SHOW ? 'wix' : '')];
const cv = document.getElementById('c');
const ctx = cv.getContext('2d');
const TAU = Math.PI * 2, RAD = Math.PI / 180;
const REF = window.REF;

// ---------- helpers ----------
function hash(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
function hash2(a, b) { return hash(a * 157.31 + b * 71.17 + 13.7); }
function lerp(a, b, t) { return a + (b - a) * t; }
function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
function mix(c1, c2, t) { return [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)]; }
function rgb(c, a = 1) { return `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`; }
function hsl(h, s, l) {                      // -> [r,g,b]
  h = ((h % 360) + 360) % 360; s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}
function palette(phase) {                    // phase 0..1 around the measured ring palette
  const P = REF.palette, n = P.length;
  const x = (((phase % 1) + 1) % 1) * n, i = Math.floor(x);
  return mix(P[i % n], P[(i + 1) % n], x - i);
}
function saturate(c, k) {                    // push a colour away from grey
  const g = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
  return [clamp(g + (c[0] - g) * k, 0, 255), clamp(g + (c[1] - g) * k, 0, 255), clamp(g + (c[2] - g) * k, 0, 255)];
}
function ringColor(i) { return saturate(palette(i / CFG.PAL_PERIOD), CFG.SAT); }
function wrap180(a) { return ((a + 180) % 360 + 360) % 360 - 180; }
function blockOf(i) { let b = 0; for (let k = 0; k < CFG.BLOCKS.length; k++) if (i > CFG.BLOCKS[k].first) b = k; return b; }
function gapOf(i) { return REF.gap[i] || (() => { const c = CFG.BLOCKS[blockOf(i)].centre; return [c - CFG.GAP_HALF, c + CFG.GAP_HALF]; })(); }
function gapCentre(block, f) { return CFG.BLOCKS[block].centre + CFG.OMEGA * f; }   // degrees at frame f

// ---------- the plan of the ball, worked out once ----------
// For every bounce phase: the wall angles it hits. The start is where the ball parked in the old gap,
// the end is the centre of the new block's gap at the exit beat.
const PLAN = [];
(function buildPlan() {
  let prevSign = 1;
  CFG.BOUNCES.forEach((ph, p) => {
    if (ph.step !== undefined) {             // a random show brings its own finished path (gen.js)
      PLAN.push({ ...ph, sign: ph.step < 180 ? 1 : -1, exitAng: gapCentre(p, ph.to) + ph.exitRel, flight: (ph.to - ph.from) / ph.hits });
      return;
    }
    const exitAng = gapCentre(p, ph.to);
    let startAng, step, legs = ph.hits;
    if (ph.firstHit !== undefined) { legs = ph.hits - 1; startAng = ph.firstHit; }   // reference opening: given by its first hit
    else if (ph.startAng !== undefined) startAng = ph.startAng;
    else startAng = gapCentre(p - 1, ph.from) + prevSign * CFG.REST_ANG;
    let hits = ph.hits;
    const turnsFor = (m) => (wrap180(exitAng - startAng) + 360 * m) / legs;
    let turns = ph.turns;
    if (turns === undefined) {
      // Choose the path. Rules: a wall hit must never land in the open gap (the ball would bounce off nothing),
      // and the ball should fly at about 13 px a frame like the reference. Free choices: the whole turns,
      // one or two hits more or fewer, and for the opening phase where the ball starts.
      const free = ph.startAng !== undefined, start0 = startAng;
      let best = null;
      const want = CFG.BALL_SPEED, x = want / 13.2, base = Math.round(ph.hits * x);   // a faster ball makes more hits in the same time
      for (const dh of [0, 1, -1, 2, -2, 3, -3, 4]) for (let k = 0; k < (free ? 12 : 1); k++) for (let m = 0; m <= 9 * Math.ceil(x); m++) {
        const h = base + dh; if (h < 3) continue;
        const sa = start0 + k * 30, st = (wrap180(exitAng - sa) + 360 * m) / h, flight = (ph.to - ph.from) / h;
        const speed = 2 * CFG.WALL * Math.abs(Math.sin(st * RAD / 2)) / flight;
        let near = 180;
        for (let j = 1; j < h; j++) near = Math.min(near, Math.abs(wrap180(sa + j * st - gapCentre(p, ph.from + j * flight))));
        const bad = (near < CFG.GAP_HALF + 9 ? 1000 : 0) + (speed < want * 0.87 || speed > want * 1.09 ? 100 : 0) + Math.abs(speed - want) + Math.abs(dh) * 0.3 + k * 0.01;
        if (!best || bad < best.bad) best = { bad, h, sa, m };
      }
      hits = legs = best.h; startAng = best.sa; turns = best.m;
    }
    step = turnsFor(turns);
    if (ph.firstHit !== undefined) startAng = ph.firstHit - step;
    const s = ((step % 360) + 360) % 360;
    const sign = s < 180 ? 1 : -1;           // which way the ball was sliding when it left
    PLAN.push({ ...ph, hits, startAng, step, sign, exitAng, flight: (ph.to - ph.from) / hits });
    prevSign = sign;
  });
})();

// ball position for a (possibly fractional) 1-based frame f. Returns {x,y,mode,phase}
function ballAt(f) {
  for (let p = 0; p < PLAN.length; p++) {
    const ph = PLAN[p];
    if (f >= ph.from && f < ph.to) {         // bouncing: straight chord between two wall points
      const b = (f - ph.from) / ph.flight, j = Math.floor(b), u = b - j;
      const a0 = (ph.startAng + j * ph.step) * RAD, a1 = (ph.startAng + (j + 1) * ph.step) * RAD;
      const W = CFG.WALL;
      return { x: lerp(Math.cos(a0), Math.cos(a1), u) * W, y: lerp(Math.sin(a0), Math.sin(a1), u) * W, mode: 'bounce', phase: p };
    }
    const next = p + 1 < PLAN.length ? PLAN[p + 1].from : Infinity;
    if (f >= ph.to && f < next) {            // parked in the gap of block p
      const m = f - ph.to;                   // frames since it got out
      const target = ph.sign * CFG.REST_ANG, rel = target + ((ph.exitRel || 0) - target) * Math.exp(-m / 14);   // slides from where it got out to its parking spot
      // How far out it sits. Reference: it drifts onto the ring line over about 6 frames (measured).
      // Random shows: it pops onto the line within one frame, so the crossing is seen the moment it is heard.
      const r = window.SHOW ? CFG.REST_R - Math.exp(-m / 0.6) + 10 * Math.exp(-m / 7) * (1 - Math.exp(-m / 0.6))
                            : CFG.REST_R - Math.exp(-m / 3) + 7 * (m / 7) * Math.exp(1 - m / 7);
      const a = (gapCentre(p, f) + rel) * RAD;
      return { x: Math.cos(a) * r, y: Math.sin(a) * r, mode: 'escape', phase: p, since: m };
    }
  }
  return { x: 0, y: 0, mode: 'none', phase: 0 };
}
function ballHue(f) { return CFG.HUE0 + CFG.HUE_RATE * f; }

// ---------- how many rings are gone at frame n ----------
function progress(n) { return REF.timeline[clamp(n, 0, REF.timeline.length - 1)]; }
// is the ball out (rings falling) at 1-based frame f, and since when
function escapeInfo(f) {
  for (let p = 0; p < PLAN.length; p++) {
    const to = PLAN[p].to, next = p + 1 < PLAN.length ? PLAN[p + 1].from : CFG.END_FRAME;
    if (f >= to && f < next) return { out: true, since: f - to, until: next - f, block: p };
    if (f >= PLAN[p].from && f < to) {
      const sinceStop = p > 0 ? f - PLAN[p].from : 1e9;
      return { out: false, sinceStop, block: p > 0 ? p - 1 : 0 };
    }
  }
  return { out: false, sinceStop: f - CFG.END_FRAME, ended: true, block: PLAN.length - 1 };
}

// ---------- drawing ----------
function colourCentre(f) {
  const a = (CFG.COL_ORBIT_A0 + CFG.COL_ORBIT_W * f) * RAD;
  return [CFG.CX + CFG.COL_ORBIT_R * Math.cos(a), CFG.CY + CFG.COL_ORBIT_R * Math.sin(a)];
}
// colour at a point: the palette read by distance from the moving colour centre
function colourAt(x, y, f, Q) {
  const [ox, oy] = colourCentre(f);
  const idx = Q + Math.log(Math.max(Math.hypot(x - ox, y - oy), 1) / CFG.R0) / Math.log(CFG.G);
  return saturate(palette(idx / CFG.PAL_PERIOD), CFG.SAT);
}
function ringGradient(f, Q, sat, alpha) {
  const [ox, oy] = colourCentre(f), RMAX = 1400;
  const g = ctx.createRadialGradient(ox, oy, 0, ox, oy, RMAX);
  const j0 = Math.log(120 / CFG.R0) / Math.log(CFG.G), j1 = Math.log(RMAX / CFG.R0) / Math.log(CFG.G);
  for (let j = j0; j <= j1; j += 1.5) {
    const r = CFG.R0 * Math.pow(CFG.G, j);
    g.addColorStop(clamp(r / RMAX, 0, 1), rgb(saturate(palette((Q + j) / CFG.PAL_PERIOD), sat), alpha));
  }
  return g;
}
function drawRings(n, Q, flash) {
  const { CX, CY, R0, G, RINGS, OMEGA } = CFG, f = n + 1, rot = OMEGA * f;
  const first = Math.floor(Q);
  ctx.lineCap = 'butt';
  const glow = ringGradient(f, Q, CFG.SAT * 1.2, CFG.GLOW_A + 0.2 * flash);
  const line = ringGradient(f, Q, CFG.SAT, 1 - 0.15 * flash);
  for (let pass = 0; pass < 2; pass++) {
    ctx.strokeStyle = pass === 0 ? glow : line;
    for (let i = first + 1; i <= RINGS; i++) {
      const r = R0 * Math.pow(G, i - Q);
      if (r > 1190) break;
      const g = gapOf(i);
      let span = g[0] - g[1]; while (span <= 0) span += 360;          // the solid part: from gap end round to gap start
      const a0 = (g[1] + rot) * RAD, a1 = (g[1] + rot + span) * RAD;
      ctx.beginPath(); ctx.arc(CX, CY, r, a0, a1);
      ctx.lineWidth = pass === 0 ? CFG.GLOW_W + 0.004 * (r - R0) + 7 * flash : CFG.LINE_W + 0.8 * flash;
      ctx.stroke();
    }
  }
}

function drawDisc(n, Q, info) {
  const { CX, CY } = CFG, f = n + 1;
  const inner = colourAt(CX, CY + 236, f, Q);
  // the tightly packed inner rings glow: a soft halo of their colour just outside the disc
  const halo = ctx.createRadialGradient(CX, CY, 226, CX, CY, 300);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const gcH = gapCentre(blockOf(Math.floor(Q)), f), hh = CFG.GAP_HALF + 2;
  for (let q = 0; q < 24; q++) {             // in 24 slices, each in the colour of the rings it touches
    const a = (q + 0.5) * 15, d = ((a - gcH + 540) % 360) - 180;
    if (Math.abs(d) < hh) continue;
    const hc = saturate(colourAt(CX + 250 * Math.cos(a * RAD), CY + 250 * Math.sin(a * RAD), f, Q), 1.3);
    halo.addColorStop(0, rgb(hc, 0.2));
    const hg = ctx.createRadialGradient(CX, CY, 226, CX, CY, 300);
    hg.addColorStop(0, rgb(hc, 0.2)); hg.addColorStop(0.45, rgb(hc, 0.06)); hg.addColorStop(1, rgb(hc, 0));
    ctx.fillStyle = hg; ctx.beginPath(); ctx.moveTo(CX, CY); ctx.arc(CX, CY, 300, (a - 7.6) * RAD, (a + 7.6) * RAD); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // dark disc. Its edge picks up light: the colour of the nearest rings while bouncing, grey-white under the hot rim
  let rim = 0;
  if (info.out) rim = clamp((info.since - 1) / 4, 0, 1);
  else if (info.sinceStop !== undefined && info.sinceStop < 50 && !info.ended) rim = Math.pow(1 - info.sinceStop / 50, 1.5) * 0.9;
  const base = CFG.DISC || [15, 19, 38], tint = saturate(inner, 2.2);
  const edge = mix([base[0] + 0.16 * tint[0] * (1 - rim), base[1] + 0.16 * tint[1] * (1 - rim), base[2] + 0.17 * tint[2] * (1 - rim)],
                   [34, 45, 61], rim);
  const g = ctx.createRadialGradient(CX, CY, 150, CX, CY, 230);
  g.addColorStop(0, rgb(base)); g.addColorStop(0.5, rgb(mix(base, edge, 0.14))); g.addColorStop(0.78, rgb(mix(base, edge, 0.5))); g.addColorStop(1, rgb(edge));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(CX, CY, 235, 0, TAU); ctx.fill();
  // a dim outline closes the disc where no ring touches it
  ctx.strokeStyle = rgb(mix(base, saturate(inner, 1.6), 0.5), 0.85); ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.arc(CX, CY, 236.6, 0, TAU); ctx.stroke();
  // the gap also cuts the disc edge: paint the mouth dark so the wedge reaches the disc
  // white hot rim while rings fall in. It cools off after the fall stops.
  if (rim > 0.01) {
    const b = info.block, c0 = gapCentre(b, f), h = CFG.GAP_HALF;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.shadowColor = rgb(mix(inner, [255, 255, 255], 0.6), 0.6 * rim); ctx.shadowBlur = 9;
    ctx.strokeStyle = `rgba(214,226,240,${rim})`; ctx.lineWidth = 9.5;
    ctx.beginPath(); ctx.arc(CX, CY, 236.3, (c0 + h + 1) * RAD, (c0 - h - 1 + 360) * RAD); ctx.stroke();
    ctx.restore();
  }
}

// the reference's own sparks, sorted into frames once
const SPARK_FRAMES = {};
if (window.REF_SPARKS) for (const sp of window.REF_SPARKS) for (let k = 0; k < sp[1]; k++) (SPARK_FRAMES[sp[0] + k] = SPARK_FRAMES[sp[0] + k] || []).push([sp, k]);
function drawSparks(n, info) {
  if (window.REF_SPARKS) {                   // replay the measured dots
    const list = SPARK_FRAMES[n + 1] || [];
    for (const [sp, k] of list) {
      const u = sp[1] > 1 ? k / (sp[1] - 1) : 0;
      const x = CFG.CX + lerp(sp[2], sp[4], u), y = CFG.CY + lerp(sp[3], sp[5], u);
      ctx.fillStyle = `rgba(226,232,246,${clamp((sp[7] - 70) / 170, 0.2, 0.9)})`;
      ctx.beginPath(); ctx.arc(x, y, clamp(sp[6] * 0.62, 0.9, 1.9), 0, TAU); ctx.fill();
    }
    return;
  }
  // without measured data: the rule
  // about six sparks are born at the rim on every frame of a fall. They drift inward and die in half a second.
  const { CX, CY } = CFG;
  for (let born = n - 36; born <= n; born++) {
    const bi = escapeInfo(born + 1);
    if (!bi.out || bi.since < 0.5) continue;
    const gc = gapCentre(bi.block, born + 1);
    for (let j = 0; j < 11; j++) {
      const s = born * 13 + j;
      if (hash2(s, 1) > 0.92) continue;
      const life = 20 + 16 * hash2(s, 2), age = n - born;
      if (age >= life) continue;
      let ang = hash2(s, 3) * 360;
      const d = ((ang - gc + 540) % 360) - 180;
      if (Math.abs(d) < CFG.GAP_HALF) ang += 180;
      const speed = 0.8 + 2.4 * hash2(s, 4);
      const r = 226 - 4 * hash2(s, 7) - speed * age;
      const a = ang * RAD + 0.004 * age * (hash2(s, 8) - 0.5);
      const fade = Math.min(1, (life - age) / (life * 0.35));
      const size = 2.8 + 1.6 * hash2(s, 9);
      ctx.fillStyle = `rgba(226,232,246,${(0.55 + 0.4 * hash2(s, 10)) * fade})`;
      ctx.beginPath(); ctx.arc(CX + Math.cos(a) * r, CY + Math.sin(a) * r, size / 2, 0, TAU); ctx.fill();
    }
  }
}

function drawBall(n, alpha = 1) {
  const { CX, CY } = CFG, f = n + 1;
  const b = ballAt(f);
  if (b.mode === 'none' || n < 2) return;
  const col = hsl(ballHue(f), 100, 62), x = CX + b.x, y = CY + b.y;
  ctx.save();
  ctx.globalAlpha = alpha;
  if (b.mode === 'bounce' || (b.mode === 'escape' && b.since < 8)) {
    // tail: the path of the last eight frames as one tapered shape. After a wall hit it bends,
    // so the old stretch hangs on for a moment like a ghost.
    const pts = [];
    const tailStep = 0.5 * 13.2 / Math.max(CFG.BALL_SPEED, 1);   // the tail keeps its length in px at any speed
    for (let k = 0; k <= 16; k++) {
      const ff = f - k * tailStep;
      if (ff < 3) break;
      const q = ballAt(ff); pts.push([CX + q.x, CY + q.y]);
    }
    ctx.lineCap = 'round';
    for (let k = pts.length - 1; k >= 1; k--) {
      const w = 1 - k / pts.length;
      ctx.strokeStyle = rgb(mix(col, [255, 255, 255], 0.25 * w), 0.25 + 0.7 * w); ctx.lineWidth = 2.5 + 9.5 * w;
      ctx.beginPath(); ctx.moveTo(pts[k][0], pts[k][1]); ctx.lineTo(pts[k - 1][0], pts[k - 1][1]); ctx.stroke();
    }
    const g = ctx.createRadialGradient(x, y, 4, x, y, 24);
    g.addColorStop(0, rgb(col, 0.95)); g.addColorStop(0.6, rgb(col, 0.7)); g.addColorStop(1, rgb(col, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 24, 0, TAU); ctx.fill();
    const core = ctx.createRadialGradient(x, y, 0, x, y, 14);     // soft pale core
    core.addColorStop(0, rgb(mix(col, [255, 255, 255], 0.8))); core.addColorStop(0.6, rgb(mix(col, [255, 255, 255], 0.65), 0.9)); core.addColorStop(1, rgb(col, 0));
    ctx.fillStyle = core; ctx.beginPath(); ctx.arc(x, y, 14, 0, TAU); ctx.fill();
  } else {
    // parked: a plain pale disc with a faint glow
    const g = ctx.createRadialGradient(x, y, 8, x, y, 34);
    g.addColorStop(0, rgb(col, 0.4)); g.addColorStop(1, rgb(col, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 34, 0, TAU); ctx.fill();
    ctx.fillStyle = rgb(mix(col, [255, 255, 255], 0.68));
    ctx.beginPath(); ctx.arc(x, y, 10.5, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

function drawNumber(v, alpha = 1, scale = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(540, 896); ctx.scale(scale, scale); ctx.translate(-540, -896);
  ctx.font = NUM_FONT || '800 125px SimNum, "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgb(243,245,250)';
  // other fonts are centred by the real height of their digits
  ctx.fillText(String(v), 540, NUM_FONT ? 896 + ctx.measureText('0').actualBoundingBoxAscent / 2 : 941);
  ctx.restore();
}

// bar colours as measured around the reference's circle: one run per half turn, starting at the right-bottom
const BAR_PAL = [[81,224,206],[89,235,199],[104,246,204],[164,212,208],[206,223,230],[178,223,231],[133,204,213],
                 [152,150,214],[165,137,211],[177,151,220],[163,136,228],[98,145,234],[96,188,230],[101,209,232]];
function barColor(deg) {
  if (CFG.THEMED) return saturate(palette((deg - 91) / 180), CFG.SAT);
  const x = ((((deg - 91) / 180) % 1) + 1) % 1 * BAR_PAL.length, i = Math.floor(x);
  return mix(BAR_PAL[i], BAR_PAL[(i + 1) % BAR_PAL.length], x - i);
}
function drawFinale(n) {
  // the rings are gone: 140 bars show the sound, bass at the top, left and right mirrored.
  // The whole picture eases in from 90% size over half a second and eases out the same way at the end.
  const { CX, CY } = CFG, f = n + 1, f0 = CFG.END_FRAME;
  const tin = clamp((f - f0 - 2) / 32, 0, 1), tout = clamp((CFG.FRAMES + 2 - f) / 36, 0, 1);
  const ease = (x) => x * x * (3 - 2 * x);
  const k = ease(tin), o = ease(tout);
  const S = 0.9 + 0.1 * Math.min(k, o);                      // size of the whole picture
  const idx = clamp(f - SONG.endStart, 0, SONG.bars.length - 1);
  const bars = SONG.bars[idx], wave = SONG.wave[idx];
  ctx.save();
  ctx.lineCap = 'butt';
  const base = 246 * S;
  for (let j = 0; j < 140; j++) {
    const deg = (j + 0.5) * 360 / 140;
    const fromTop = ((deg - 270) % 360 + 360) % 360;         // 0 at the top, clockwise
    const bin = fromTop < 180 ? Math.floor(fromTop / (360 / 140)) : Math.floor((360 - fromTop) / (360 / 140));
    const len = Math.max(3, bars[clamp(bin, 0, 69)] * k * o);
    const a = deg * RAD;
    ctx.strokeStyle = rgb(barColor(deg), (0.25 + 0.72 * k) * (0.2 + 0.8 * o));
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(CX + Math.cos(a) * base, CY + Math.sin(a) * base);
    ctx.lineTo(CX + Math.cos(a) * (base + len), CY + Math.sin(a) * (base + len));
    ctx.stroke();
  }
  // two white loops: the sound wave of the last moment and of the moment before, wrapped around a circle.
  // Each starts and ends at the top, which makes the small notch there.
  const loopAlpha = clamp((f - f0) / 6, 0, 1) * (0.45 + 0.55 * k) * (0.3 + 0.7 * o);
  [[203, 0], [203, 1]].forEach(([r0, ch]) => {
    const w = wave[ch], N = w.length;
    ctx.strokeStyle = `rgba(236,240,248,${loopAlpha})`; ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let s = 0; s < N; s++) {
      const a = -Math.PI / 2 + s / N * TAU, r = r0 * S + 90 * w[s] * k * o;
      const x = CX + Math.cos(a) * r, y = CY + Math.sin(a) * r;
      s ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.closePath(); ctx.stroke();
  });
  ctx.restore();
}

function drawFrame(n) {
  const f = n + 1;
  const Q = progress(n), info = escapeInfo(f);
  ctx.fillStyle = rgb(CFG.BG); ctx.fillRect(0, 0, CFG.W, CFG.H);
  const endF = CFG.END_FRAME;
  if (Q < CFG.RINGS) {
    // a soft flash on the frame the ball gets out: lines glow wider for two frames, gone in five
    let flash = 0;
    if (info.out) flash = [1, 0.9, 0.3, 0.12, 0.04][Math.floor(info.since)] || 0;
    drawRings(n, Q, flash);
    drawDisc(n, Q, info);
    drawSparks(n, info);
    drawBall(n);
    drawNumber(CFG.RINGS - Math.floor(Q));
  } else {
    const since = f - endF;
    drawFinale(n);
    drawBall(n, clamp(1 - since / 20, 0, 1));
    drawNumber(0, clamp(1 - since / 11, 0, 1) * 0.8, 1 - 0.25 * clamp(since / 11, 0, 1));   // the 0 shrinks away
  }
}

window.CFG = CFG; window.PLAN = PLAN; window.ballAt = ballAt;
// self-check: every wall hit of every bounce phase, and how far it lands from the gap centre (must be over the half gap)
window.hitReport = () => PLAN.map((ph, p) => {
  const out = [];
  for (let j = 1; j < ph.hits; j++) out.push(Math.round(Math.abs(wrap180(ph.startAng + j * ph.step - gapCentre(p, ph.from + j * ph.flight)))));
  return { phase: p, step: Math.round(((ph.step % 360) + 360) % 360), speed: +(2 * CFG.WALL * Math.abs(Math.sin(ph.step * RAD / 2)) / ph.flight).toFixed(1), degFromGap: out };
});
window.renderFrame = drawFrame;
window.TOTAL_FRAMES = CFG.FRAMES;

if (!new URLSearchParams(location.search).has('render')) {
  document.fonts.load('800 125px SimNum').then(() => {
    const start = performance.now();
    (function tick() {
      drawFrame(Math.floor((performance.now() - start) / 1000 * CFG.FPS) % CFG.FRAMES);
      requestAnimationFrame(tick);
    })();
  });
}
