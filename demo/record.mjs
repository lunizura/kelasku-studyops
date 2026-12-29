// Records docs/DEMO_SCRIPT.md as a captioned 1080p video by driving the real app, one frame at a time.
// The app runs in an iframe. Only the title cards, caption band and pointer are drawn on top.
// Playwright lives outside the app: npm install --prefix ../cosmo-demo-tools playwright
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { chromium } from '../../cosmo-demo-tools/node_modules/playwright/index.mjs';
import { server } from '../server.js';

const FPS = 30;
const W = 1280;
const H = 720;
const SCALE = 1.5; // 1920 x 1080
const APP_H = 620;
const WORDS_PER_SECOND = 2.65; // a calm speaking pace, so a voice-over fits the same timing
const out = new URL('./out/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
await new Promise((r) => server.listen(4173, '127.0.0.1', r));

const STAGE = `<!doctype html><meta charset="utf-8"><title>Demo</title><style>
  * { box-sizing: border-box; margin: 0; }
  body { width: ${W}px; height: ${H}px; overflow: hidden; background: #10151d; font-family: "Noto Sans", system-ui, sans-serif; }
  iframe { display: block; width: ${W}px; height: ${APP_H}px; border: 0; background: #f9f9f9; }
  #band { position: absolute; left: 0; top: ${APP_H}px; width: 100%; height: ${H - APP_H}px; display: grid; place-items: center; padding: 0 70px; }
  #caption { color: #fff; font-size: 24px; line-height: 1.35; font-weight: 500; text-align: center; text-wrap: balance; }
  #pointer, #ring, .card { pointer-events: none; }
  #pointer { position: absolute; left: 0; top: 0; width: 26px; height: 26px; z-index: 2; }
  #ring { position: absolute; width: 44px; height: 44px; margin: -22px 0 0 -22px; border-radius: 50%; border: 3px solid #257de0; opacity: 0; z-index: 1; }
  .card { position: absolute; inset: 0; z-index: 3; display: flex; flex-direction: column; justify-content: center; padding: 0 120px; background: #10151d; color: #fff; }
  .card h1 { font-size: 64px; line-height: 1.1; letter-spacing: -0.02em; font-weight: 700; }
  .card h1 span { font-weight: 400; color: #9fb3cc; }
  .card .tag { margin-top: 20px; font-size: 30px; line-height: 1.35; max-width: 900px; }
  .card .small { margin-top: 40px; font-size: 20px; line-height: 1.6; color: #9fb3cc; }
  #outro { opacity: 0; }
</style>
<iframe id="app" src="/"></iframe>
<div id="band"><p id="caption"></p></div>
<div id="ring"></div>
<svg id="pointer" viewBox="0 0 26 26"><path d="M4 2l0 19 5-4.6 3.4 7.6 3.4-1.5-3.4-7.5 7-.6z" fill="#111" stroke="#fff" stroke-width="1.6"/></svg>
<div class="card" id="intro"><h1>KelasKu <span>StudyOps</span></h1>
  <p class="tag">Find out that your week doesn’t fit while you can still change it.</p>
  <p class="small">Cosmo Hacks 2026 · Tech for Student Life · College+ division</p></div>
<div class="card" id="outro"><h1>KelasKu <span>StudyOps</span></h1>
  <p class="tag">Find out your week doesn’t fit while you can still change it.</p>
  <p class="small">Plain JavaScript, no dependencies. Runs in the browser with no account.<br>
  Built with Claude in Claude Code. The app itself uses no AI.<br>
  The student and the week shown are invented.</p></div>`;

// Plays the whole script, but only photographs frames from `from` up to `to`. Without a file it is a dry run.
async function play(from, to, file) {
const browser = await chromium.launch();
try {
const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: SCALE, colorScheme: 'light' });
const page = await context.newPage();
page.setDefaultTimeout(8000);
const cdp = await context.newCDPSession(page);
const problems = [];
page.on('pageerror', (e) => problems.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
await page.route('**/stage', (route) => route.fulfill({ contentType: 'text/html', body: STAGE }));
await page.goto('http://localhost:4173/stage');
const app = page.frameLocator('#app');
await app.locator('h1').waitFor();
const frame = page.frames().find((f) => f !== page.mainFrame());

const ffmpeg = file && spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'png', '-framerate', String(FPS), '-i', '-',
  '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-threads', '2',
  '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', file],
{ stdio: ['pipe', 'inherit', 'inherit'] });
const encoded = ffmpeg && new Promise((resolve, reject) => ffmpeg.on('close', (code) => (code ? reject(new Error(`ffmpeg ${code}`)) : resolve())));

let frames = 0;
/** Adds the current screen to the video `times` times. */
async function push(times = 1) {
  const wanted = Math.min(frames + times, to) - Math.max(frames, from);
  frames += times;
  if (!file || wanted <= 0) return;
  const { data } = await cdp.send('Page.captureScreenshot', {
    format: 'png', optimizeForSpeed: true, clip: { x: 0, y: 0, width: W, height: H, scale: SCALE },
  });
  const image = Buffer.from(data, 'base64');
  const size = `${image.readUInt32BE(16)}x${image.readUInt32BE(20)}`; // width and height in the PNG header
  if (size !== `${W * SCALE}x${H * SCALE}`) throw new Error(`Captured ${size}`);
  for (let i = 0; i < wanted; i++) {
    if (!ffmpeg.stdin.write(image)) await new Promise((r) => ffmpeg.stdin.once('drain', r));
  }
}
const hold = async (seconds) => push(Math.max(1, Math.round(seconds * FPS)));
const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
async function animate(seconds, step) {
  const n = Math.max(1, Math.round(seconds * FPS));
  for (let i = 1; i <= n; i++) { await step(ease(i / n)); await push(); }
}
const style = (selector, props) => page.evaluate(([s, p]) => Object.assign(document.querySelector(s).style, p), [selector, props]);
const fade = (selector, from, to, seconds) => animate(seconds, (t) => style(selector, { opacity: String(from + (to - from) * t) }));

// ---------- pointer ----------
let at = { x: 900, y: 430 };
async function place(x, y) {
  at = { x, y };
  await style('#pointer', { transform: `translate(${x - 4}px, ${y - 2}px)` });
}
async function moveTo(x, y, seconds = 0.7) {
  const from = { ...at };
  await animate(seconds, async (t) => {
    await place(from.x + (x - from.x) * t, from.y + (y - from.y) * t);
    await page.mouse.move(at.x, at.y);
  });
}
async function pointAt(locator, dx = 0.5, dy = 0.6, seconds) {
  const box = await locator.boundingBox();
  const x = box.x + box.width * dx;
  const y = box.y + box.height * dy;
  if (y < 0 || y > APP_H) throw new Error(`Off screen: ${locator} at ${y}`);
  await moveTo(x, y, seconds);
}
async function ripple() {
  await style('#ring', { left: `${at.x}px`, top: `${at.y}px` });
  await animate(0.2, (t) => style('#ring', { opacity: String(1 - t * 0.3), transform: `scale(${0.4 + 0.6 * t})` }));
  await style('#ring', { opacity: '0' });
}
async function click(locator, act = () => page.mouse.click(at.x, at.y)) {
  await pointAt(locator);
  await ripple();
  await act();
  await push();
}
const button = (name) => app.getByRole('button', { name, exact: true }).first();

// ---------- scrolling ----------
async function scrollTo(y, seconds = 0.9) {
  const from = await frame.evaluate(() => window.scrollY);
  await animate(seconds, (t) => frame.evaluate((v) => window.scrollTo(0, v), from + (y - from) * t));
}
const topOf = (locator) => locator.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);

// ---------- captions ----------
const cues = [];
async function cue(text, action) {
  const start = frames;
  await page.evaluate((t) => { document.querySelector('#caption').textContent = t; }, text);
  const seconds = Math.max(2.4, text.split(/\s+/).length / WORDS_PER_SECOND + 0.5);
  await fade('#caption', 0, 1, 0.17);
  if (action) await action();
  const left = start + Math.round(seconds * FPS) - frames;
  if (left > 0) await hold(left / FPS);
  cues.push({ start: start / FPS, end: frames / FPS, text });
}
async function expectHeadline(text) {
  const found = await app.locator('h1').innerText();
  if (found !== text) throw new Error(`Expected "${text}", saw "${found}"`);
}
const SHORT = 'You are 2h 30m short before Fri 15 Jan, 10:00.';

// ---------- the script ----------
await place(at.x, at.y);
await hold(3);
await fade('#intro', 1, 0, 0.5);

await expectHeadline('Does your week actually fit?');
await cue('Every student has a list of deadlines. What the list doesn’t tell you is whether there are enough hours to meet them.');
await cue('You usually find that out the night before.', () => pointAt(button('Load a sample week')));

await cue('This is an invented student with four courses, a café job and a midterm on Friday.', async () => {
  await click(button('Load a sample week'));
  await expectHeadline(SHORT);
});
await cue('It’s Monday, four in the afternoon.', () => pointAt(app.locator('#banner .note span'), 0.7));

await cue('KelasKu StudyOps takes the free time between classes and shifts and compares it with the work.', () => pointAt(app.locator('h1'), 1.06, 0.8));
await cue('There are 18 hours 40 of work due by Friday morning, and 16 hours 10 to do it in.', () => pointAt(app.locator('.hero > p'), 0.5, 1.1));
await cue('It’s only Monday, so there is still time to act.');

const cut = app.locator('.fix').nth(0);
const ask = app.locator('.fix').nth(1);
await cue('There are three kinds of fix. First, cut the work that costs least.', async () => {
  await scrollTo(await topOf(app.locator('h2', { hasText: 'Ways to make it fit' })) - 40);
  await pointAt(cut.locator('h3'), 0.8, 1.1);
});
await cue('Working in deadline order would put about 7.8 grade points at risk. This plan risks about 4.2,', () => pointAt(cut.locator('p'), 0.6, 0.95));
await cue('by doing half an hour of one problem set and protecting the midterm.', () => pointAt(cut.locator('li'), 0.6, 0.85));

await cue('Or ask for more time. It finds the single extensions that would fix the week', async () => {
  await pointAt(ask.locator('h3'), 0.4, 1.1);
  await hold(1.2);
  await pointAt(ask.getByRole('button', { name: 'Draft request' }).first());
});
await cue('and drafts the message in English or Indonesian.', async () => {
  await click(ask.getByRole('button', { name: 'Draft request' }).first());
  await hold(1.3);
  const select = app.locator('dialog select');
  await click(select, () => select.selectOption('id'));
});
await cue('It never invents an excuse. That line is left for the student.', async () => {
  const dialog = app.locator('dialog');
  const text = app.locator('dialog textarea');
  const max = await dialog.evaluate((el) => el.scrollHeight - el.clientHeight);
  const inner = await text.evaluate((el) => el.scrollHeight - el.clientHeight);
  await animate(0.8, async (t) => {
    await dialog.evaluate((el, v) => { el.scrollTop = v; }, max * t);
    await text.evaluate((el, v) => { el.scrollTop = v; }, inner * t);
  });
  await hold(2.6);
  await click(button('Close'));
});

await cue('Accept the cut, and now it fits, with nothing to spare.', async () => {
  await click(button('Use this plan'));
  await scrollTo(0, 0.7);
  await expectHeadline('Everything fits, with 0m to spare.');
  await hold(1.4);
});
await cue('Every block goes around classes and shifts, and the plan exports as a standard calendar file.', async () => {
  await scrollTo(await topOf(app.locator('h2', { hasText: 'The next seven days' })) - 24, 1.1);
  await hold(1);
  const save = button('Export plan to calendar (.ics)');
  await scrollTo(await topOf(save) - APP_H + 90, 1.1);
  await pointAt(save);
});

await cue('New work usually arrives as a syllabus or a chat message. Paste it in, English or Indonesian.', async () => {
  await scrollTo(0, 0.7);
  await click(button('Add work'));
  await hold(0.6);
  await scrollTo(170, 0.6);
  await click(button('Use example text'));
});
await cue('It shows what it found, what it assumed, and which lines it didn’t use.', async () => {
  await scrollTo(await topOf(app.locator('h2', { hasText: 'Check these' })) - 24, 0.9);
  await hold(1.5);
  await scrollTo(await topOf(app.locator('h2', { hasText: 'Lines not used' })) - 400, 1.1);
  await hold(1.4);
});
await cue('One message from the class chat,', async () => {
  const add = button('Add STAT210: Tugas');
  await scrollTo(await topOf(add) - 260, 0.7);
  await click(add);
  await hold(0.5);
});
await cue('and the week is short again. You know straight away.', async () => {
  await scrollTo(0, 0.7);
  await click(button('Forecast'));
  await expectHeadline(SHORT);
  await hold(1.4);
});

const essay = app.locator('.item', { hasText: 'Essay on migration' });
await cue('It also learns your pace. The guess for this essay was four hours.', async () => {
  await click(button('Tasks'));
  await scrollTo(await topOf(essay) - 230, 0.9);
  await pointAt(essay.locator('p').nth(2), 0.3, 1.1);
});
await cue('The last three essays ran over, so it plans five hours ten.');

await cue('It runs in the browser with no account, and nothing leaves the device.', async () => {
  await scrollTo(0, 0.5);
  await click(button('Forecast'));
  await scrollTo(await frame.evaluate(() => document.documentElement.scrollHeight - innerHeight), 1.4);
  await pointAt(app.locator('footer'), 0.38, 0.9);
});
await cue('KelasKu StudyOps: find out your week doesn’t fit while you can still change it.', async () => {
  await scrollTo(0, 1);
  await moveTo(900, 300);
});
await fade('#outro', 0, 1, 0.5);
await hold(4.5);

if (ffmpeg) {
  ffmpeg.stdin.end();
  await encoded;
}
return { frames, cues, problems };
} finally {
  await browser.close();
}
}

const { frames, cues, problems } = await play(0, 0, null);
console.log(`Dry run passed: ${frames} frames, ${(frames / FPS).toFixed(1)} s, page errors: ${problems.length ? problems.join(' | ') : 'none'}`);
if (process.argv.includes('--dry')) process.exit(0);

const workers = Math.max(1, Math.min(6, Math.floor(availableParallelism() * 0.75)));
const parts = Array.from({ length: workers }, (_, i) => `part${i}.mp4`);
const edge = (i) => Math.round((frames * i) / workers);
await Promise.all(parts.map((name, i) => play(edge(i), edge(i + 1), out + name)));
server.close();
writeFileSync(`${out}parts.txt`, parts.map((name) => `file '${name}'\n`).join(''));
await new Promise((resolve, reject) => spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-i', `${out}parts.txt`,
  '-c', 'copy', '-movflags', '+faststart', `${out}kelasku-demo.mp4`], { stdio: 'inherit' })
  .on('close', (code) => (code ? reject(new Error(`ffmpeg ${code}`)) : resolve())));
for (const name of [...parts, 'parts.txt']) rmSync(out + name);

const stamp = (s) => {
  const ms = Math.round(s * 1000);
  const two = (n) => String(n).padStart(2, '0');
  return `${two(Math.floor(ms / 3600000))}:${two(Math.floor(ms / 60000) % 60)}:${two(Math.floor(ms / 1000) % 60)},${String(ms % 1000).padStart(3, '0')}`;
};
writeFileSync(`${out}kelasku-demo.srt`, cues.map((c, i) => `${i + 1}\n${stamp(c.start)} --> ${stamp(c.end)}\n${c.text}\n`).join('\n'));
for (const c of cues) console.log(`${c.start.toFixed(1).padStart(6)}  ${(c.end - c.start).toFixed(1).padStart(4)}s  ${c.text}`);
console.log(`\nWrote kelasku-demo.mp4 with ${workers} parallel browsers`);
