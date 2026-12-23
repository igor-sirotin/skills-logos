// Screenshots or a video of a page made from template.html.
//   node capture.mjs shots page.html out/
//   node capture.mjs video page.html out.mp4 [--gif]
// Needs playwright, plus ffmpeg for video. CHROME=<path> uses an installed browser.
// THREE=<path to three.min.js> serves the library from disk when the CDN is blocked.
import {chromium} from 'playwright';
import {execFileSync} from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const [mode, page, out] = process.argv.slice(2), gif = process.argv.includes('--gif');
if (!['shots', 'video'].includes(mode) || !page || !out) { console.error('usage: capture.mjs shots|video page.html out [--gif]'); process.exit(2); }
const html = fs.readFileSync(page, 'utf8');
const browser = await chromium.launch({executablePath: process.env.CHROME, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
let failed = false;

async function open(options, body = html, init) {
  const p = await browser.newPage(options);
  p.on('pageerror', e => { failed = true; console.error('page error:', e.message); });
  p.on('console', m => { if (m.type() === 'warning' && m.text().startsWith('Skipped')) console.warn(m.text()); if (m.type() === 'error' && !/favicon|Failed to load/.test(m.text())) { failed = true; console.error('console error:', m.text()); } });
  if (init) await p.addInitScript(init);
  await p.route('http://page.test/**', r => r.fulfill({body, contentType: 'text/html'}));
  if (process.env.THREE) await p.route('**/three.min.js', r => r.fulfill({path: process.env.THREE, contentType: 'text/javascript'}));
  await p.goto('http://page.test/');
  await p.waitForSelector('#stage canvas', {state: 'attached', timeout: 15000});
  await p.waitForTimeout(800);
  return p;
}

if (mode === 'shots') {
  fs.mkdirSync(out, {recursive: true});
  const sizes = [['wide', 1360, 820, 'light'], ['tall', 800, 1150, 'light'], ['phone', 390, 760, 'light'], ['dark', 1100, 760, 'dark']];
  await Promise.all(sizes.map(async ([name, width, height, colorScheme]) => {
    const p = await open({viewport: {width, height}, colorScheme, reducedMotion: 'reduce'});
    const shot = async tag => { await p.waitForTimeout(500); await p.screenshot({path: path.join(out, `${name}-${tag}.jpg`), type: 'jpeg', quality: 80}); };
    const seek = f => p.evaluate(f => { const s = document.getElementById('seek'); s.value = Math.round(s.max * f); s.oninput({target: s}); }, f);
    await shot('start');
    for (const f of [.5, 1]) { await seek(f); await shot(`step-${f * 100}`); }
    await seek(.5); await p.click('#v-flat'); await shot('flat');
    await p.click('#v-all'); await shot('all');
    await p.click('#v-deep');
    await p.mouse.move(width / 2, height / 2); await p.mouse.down(); await p.mouse.move(width / 2 - 190, height / 2 + 40, {steps: 8}); await p.mouse.up();
    await shot('turned');
  }));
} else {
  const FPS = 30, TURN = 2, PLAY = 4.6, STEP = .36, END = 2.2;
  const css = '<style>header,#bar{display:none!important}</style></head>';
  // The page runs on a clock this script moves, so every frame lands on time.
  const p = await open({viewport: {width: 1280, height: 720}, deviceScaleFactor: 1.5, colorScheme: 'light', reducedMotion: 'no-preference'}, html.replace('</head>', css), () => {
    let queue = [], now = 0;
    performance.now = () => now;
    window.requestAnimationFrame = f => queue.push(f);
    window.tick = t => { now = t; const run = queue; queue = []; run.forEach(f => f(t)); };
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, o) { return get.call(this, kind, /webgl/.test(kind) ? {...o, preserveDrawingBuffer: true} : o); };
  });
  const last = await p.evaluate(() => {
    document.getElementById('v-flat').click();
    for (let i = 1; i <= 30; i++) tick(i * 50);
    const c = document.querySelector('#stage canvas'), o = document.createElement('canvas'), g = o.getContext('2d');
    o.width = c.width; o.height = c.height;
    window.grab = () => { g.fillStyle = getComputedStyle(document.body).backgroundColor; g.fillRect(0, 0, o.width, o.height); g.drawImage(c, 0, 0); return o.toDataURL('image/jpeg', .93); };
    return +document.getElementById('seek').max;
  });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'frames-')), frames = Math.round((PLAY + last * STEP + END) * FPS);
  for (let f = 0, t = 1500, step = 0; f < frames; f++) {
    const s = f / FPS, want = s < PLAY ? 0 : Math.min(last, 1 + Math.floor((s - PLAY) / STEP + 1e-6));
    t += 1000 / FPS * (s < TURN ? 1 : s < PLAY ? .6 : 1.9);
    const url = await p.evaluate(([t, turn, n]) => {
      if (turn) document.getElementById('v-deep').click();
      while (n--) document.getElementById('next').click();
      tick(t); return grab();
    }, [t, f === TURN * FPS, want - step]);
    step = want;
    fs.writeFileSync(path.join(dir, `${String(f).padStart(5, '0')}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
  }
  const ffmpeg = (...a) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a], {stdio: 'inherit'});
  ffmpeg('-framerate', `${FPS}`, '-i', path.join(dir, '%05d.jpg'), '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', '-vf', 'scale=in_range=pc:out_range=tv', '-movflags', '+faststart', out);
  if (gif) ffmpeg('-i', out, '-vf', 'fps=15,scale=1100:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=160[p];[b][p]paletteuse=dither=none', out.replace(/\.\w+$/, '.gif'));
  fs.rmSync(dir, {recursive: true});
}
await browser.close();
process.exit(failed ? 1 : 0);
