// Renders the simulation to PNG frames or stills with headless Chrome.
// node render.mjs stills out_dir 1 8 30        -> one PNG per second listed
// node render.mjs frames out_dir [from] [to]   -> every frame (seconds), for ffmpeg
// Needs playwright-core (NODE_PATH) and a Chrome: set CHROME to its path.
import { createRequire } from 'module';
import { pathToFileURL, fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');

const [mode, outDir, ...rest] = process.argv.slice(2);
const here = path.dirname(fileURLToPath(import.meta.url));
fs.mkdirSync(outDir, { recursive: true });
const profile = fs.mkdtempSync(path.join((await import('os')).tmpdir(), 'ringescape-'));
const ctx = await chromium.launchPersistentContext(profile, {
  executablePath: process.env.CHROME, headless: true,
  args: ['--use-mock-keychain', '--force-device-scale-factor=1'],
  viewport: { width: 1080, height: 1920 },
});
const page = await ctx.newPage();
await page.goto(pathToFileURL(path.join(here, 'index.html')).href + '?render=1' + (process.env.SEED ? '&seed=' + process.env.SEED : '') + (process.env.SPEED ? '&speed=' + process.env.SPEED : '') + (process.env.FONT ? '&font=' + process.env.FONT : '') + (process.env.THEME ? '&theme=' + process.env.THEME : ''));
await page.evaluate(() => Promise.all([...document.fonts].map((f) => f.load())));
const fps = await page.evaluate(() => CFG.FPS);
const total = await page.evaluate(() => TOTAL_FRAMES);
const grab = async (f, file) => {
  const jpg = file.endsWith('.jpg');   // frames go out as JPEG to save disk
  const b64 = await page.evaluate(([f, jpg]) => { renderFrame(f); const u = document.getElementById('c').toDataURL(jpg ? 'image/jpeg' : 'image/png', 0.95); return u.slice(u.indexOf(',') + 1); }, [f, jpg]);
  fs.writeFileSync(file, Buffer.from(b64, 'base64'));
};
page.on('console', (m) => console.log('page:', m.text()));
if (mode === 'eval') {            // print a JS expression from the page
  console.log(JSON.stringify(await page.evaluate(rest.join(' '))));
} else if (mode === 'at') {       // exact 1-based frame numbers, saved with the reference's numbering
  for (const s of rest) await grab(parseInt(s) - 1, path.join(outDir, `${String(parseInt(s)).padStart(5, '0')}.jpg`));
} else if (mode === 'stills') {
  for (const s of rest) await grab(Math.round(parseFloat(s) * fps), path.join(outDir, `still_${s}.png`));
} else {
  const from = Math.round(parseFloat(rest[0] ?? 0) * fps), to = rest[1] ? Math.round(parseFloat(rest[1]) * fps) : total;
  for (let f = from; f < to; f++) {
    await grab(f, path.join(outDir, `${String(f + 1).padStart(5, '0')}.jpg`));
    if (f % 300 === 0) console.log('frame', f, '/', to);
  }
}
await ctx.close();
fs.rmSync(profile, { recursive: true, force: true });
