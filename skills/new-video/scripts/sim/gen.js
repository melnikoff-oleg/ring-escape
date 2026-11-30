// Invents a new show by chance: how many rounds, how many rings fall in each, when the ball escapes,
// where every gap points. Open the page with ?seed=123 to get the same show again.
// Without ?seed the page replays the measured reference instead.
(function () {
  const qs = new URLSearchParams(location.search);
  if (!qs.has('seed')) return;
  const seed = parseInt(qs.get('seed')) || 1;
  let s = seed >>> 0;
  const rnd = () => { s += 0x6D2B79F5; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const BEAT = 31.7, RINGS = 2000;

  const speed = parseFloat(qs.get('speed')) || 2;         // ball speed, 1 = the reference's 13 px a frame
  const OMEGA = 0.25787, WALL = 227, REST = 12, V = 13.2 * speed;
  const wrap = (a) => ((a + 180) % 360 + 360) % 360 - 180;

  // One whole show is tried until it comes out about 55 to 57 seconds long.
  let rounds, hits, falls, counts, blocks, bounces, escapes, END;
  for (let tries = 0; tries < 400; tries++) {
    // rounds: the ball bounces a while, then rings fall for a few beats. The last fall is the long one.
    rounds = 6 + Math.floor(rnd() * 4);
    hits = [pick([9, 10, 11])]; falls = [];
    for (let p = 0; p < rounds; p++) {
      falls.push(p === rounds - 1 ? pick([10, 12]) : pick([1, 1, 2, 4, 4, 8, 9]));
      if (p < rounds - 1) hits.push(pick([4, 6, 7, 7, 8]));
    }
    // rings per fall: longer falls take more, rounded to tens, 2000 in all
    const w = falls.map((b) => b * (0.9 + 0.5 * rnd())), ws = w.reduce((a, b) => a + b, 0);
    counts = w.map((x) => Math.max(30, Math.round(x / ws * RINGS / 10) * 10));
    counts[rounds - 1] += RINGS - counts.reduce((a, b) => a + b, 0);
    // blocks: each next gap is turned about one gap width to a random side
    blocks = []; let first = 0, centre = rnd() * 360 - 180;
    for (let p = 0; p < rounds; p++) {
      blocks.push({ first, centre });
      first += counts[p];
      centre += (rnd() < 0.5 ? 1 : -1) * (44 + 6 * rnd()) * (rnd() < 0.15 ? 1.6 : 1);
    }
    // The ball, by honest physics. It flies straight at a fixed speed and bounces like a mirror, so every hit
    // lands the same angle further round the wall. The first hit that lands in the gap is the escape.
    // The starting direction is rolled until the bounce phase lasts about as long as wanted
    // and no hit lands on the torn edge of the gap, where in or out would be unclear.
    bounces = []; escapes = []; let ok = true, f = 0, startAng = rnd() * 360, sign = 1;
    for (let p = 0; p < rounds && ok; p++) {
      const want = hits[p] * BEAT, c0 = blocks[p].centre;
      let found = null;
      for (let t = 0; t < 600 && !found; t++) {
        const step = (100 + 160 * rnd()), flight = 2 * WALL * Math.sin(step * Math.PI / 360) / V;
        const from = p === 0 ? 3 - flight * rnd() : f;
        for (let j = 1; j <= 80; j++) {
          const fj = from + j * flight, rel = wrap(startAng + j * step - (c0 + OMEGA * fj));
          if (Math.abs(rel) < 15) { if (fj - from > want * 0.6 && fj - from < want * 1.4) found = { from, to: fj, hits: j, startAng, step, exitRel: rel }; break; }
          if (Math.abs(rel) < 29 || fj - from > want * 1.4) break;
        }
      }
      if (!found) { ok = false; break; }
      bounces.push(found);
      sign = found.step < 180 ? 1 : -1;                    // the side the ball was sliding to when it left
      const stop = found.to + falls[p] * BEAT;
      escapes.push([found.to, stop]); f = stop;
      startAng = c0 + OMEGA * stop + sign * REST;          // it parks 12 degrees off the gap centre and starts again from there
    }
    END = f;
    if (ok && END > 3100 && END < 3400) break;
  }
  const FRAMES = Math.round(END + 257);

  // every ring's own gap: torn edges
  const gap = [null];
  for (let i = 1, b = 0; i <= RINGS; i++) {
    while (b + 1 < blocks.length && i > blocks[b + 1].first) b++;
    const tear = () => (rnd() * 7 - 3.5) - (rnd() < 0.1 ? rnd() * 3.5 : 0);   // sometimes a ring pokes into the gap
    gap.push([+(blocks[b].centre - 22.75 - tear()).toFixed(1), +(blocks[b].centre + 22.75 + tear()).toFixed(1)]);
  }
  // rings gone at every frame: fast at the break-out, then steady with a little sway
  const timeline = new Array(FRAMES).fill(0);
  let done = 0, ei = 0;
  for (let p = 0; p < rounds; p++) {
    const [a, b] = escapes[p], n0 = Math.ceil(a), n1 = Math.floor(b), wts = [];
    const ph = rnd() * 6.28;
    for (let n = n0; n <= n1; n++) { const u = (n - a) / (b - a); wts.push(1 + 0.9 * Math.exp(-u * (b - a) / 14) + 0.25 * Math.sin(u * (b - a) / 9 + ph)); }
    const tot = wts.reduce((x, y) => x + y, 0); let acc = 0;
    for (let n = ei; n < n0 && n < FRAMES; n++) timeline[n] = done;
    for (let k = 0; k < wts.length; k++) { acc += wts[k]; if (n0 + k < FRAMES) timeline[n0 + k] = +(done + counts[p] * acc / tot).toFixed(2); }
    done += counts[p]; ei = n1 + 1;
  }
  for (let n = ei; n < FRAMES; n++) timeline[n] = RINGS;

  window.SHOW = { seed, rounds, hits, falls, counts, blocks, bounces, escapes, gap, timeline, END, FRAMES,
                  colourAngle: rnd() * 360, hue0: rnd() * 360, speed,
                  theme: ['silver', 'rainbow', 'gold', 'blue'].includes(qs.get('theme')) ? qs.get('theme') : ['silver', 'rainbow', 'gold'][seed % 3] };   // ?theme= picks the colours
})();
