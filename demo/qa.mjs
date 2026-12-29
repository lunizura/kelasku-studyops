// Walks the demo path in a real browser at three sizes/themes and checks what is on screen.
// Playwright lives outside the app: npm install --prefix ../cosmo-demo-tools playwright
import { mkdirSync } from 'node:fs';
import { chromium } from '../../cosmo-demo-tools/node_modules/playwright/index.mjs';
import { server } from '../server.js';

const out = new URL('./out/qa/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
await new Promise((r) => server.listen(4173, '127.0.0.1', r));
const browser = await chromium.launch();
let failures = 0;
const check = (ok, label) => { if (!ok) failures++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}`); };

const RUNS = [
  { name: 'desktop-light', viewport: { width: 1280, height: 720 }, colorScheme: 'light' },
  { name: 'desktop-dark', viewport: { width: 1280, height: 720 }, colorScheme: 'dark' },
  { name: 'phone-light', viewport: { width: 375, height: 812 }, colorScheme: 'light', isMobile: true, hasTouch: true },
  { name: 'phone-dark', viewport: { width: 375, height: 812 }, colorScheme: 'dark', isMobile: true, hasTouch: true },
];

for (const { name, ...options } of RUNS) {
  console.log(`\n# ${name}`);
  const context = await browser.newContext(options);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const problems = [];
  const external = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(m.text()); });
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('request', (r) => { if (!/^(http:\/\/localhost:4173|data:|blob:)/.test(r.url())) external.push(r.url()); });
  const click = (label) => page.getByRole('button', { name: label, exact: true }).first().click();
  const h1 = () => page.locator('h1').innerText();
  const shot = async (id) => {
    await page.screenshot({ path: `${out}${name}-${id}.png`, fullPage: true });
    const [sw, cw] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    check(sw <= cw, `${id}: no sideways scroll (${sw}/${cw})`);
  };

  await page.goto('http://localhost:4173/');
  check(await h1() === 'Does your week actually fit?', 'empty start screen');
  await shot('1-start');
  await click('Load a sample week');
  check(await h1() === 'You are 2h 30m short before Fri 15 Jan, 10:00.', `headline: ${await h1()}`);
  const body = await page.locator('main').innerText();
  check(body.includes('18h 40m') && body.includes('16h 10m'), 'work 18h 40m against 16h 10m');
  check(body.includes('about 4.2 grade points') && body.includes('would risk 7.8'), 'risk 4.2 against 7.8');
  await shot('2-short');
  await click('Draft request');
  await page.locator('dialog select').selectOption('id');
  const letter = await page.locator('dialog textarea').inputValue();
  check(letter.length > 100, 'Indonesian draft written');
  if (name === 'desktop-light') console.log(letter);
  await page.screenshot({ path: `${out}${name}-3-dialog.png` });
  await click('Close');
  await click('Use this plan');
  check(await h1() === 'Everything fits, with 0m to spare.', `headline: ${await h1()}`);
  await shot('4-fits');
  await click('Add work');
  await click('Use example text');
  check((await page.locator('#status').innerText()).startsWith('Found 4'), 'four deadlines found');
  await shot('5-add');
  await click('Add STAT210: Tugas');
  await click('Forecast');
  check((await h1()).startsWith('You are 2h 30m short'), `headline: ${await h1()}`);
  await shot('6-short-again');
  await click('Tasks');
  const essay = await page.locator('.item', { hasText: 'Essay on migration' }).innerText();
  check(essay.includes('Your guess was 4h') && essay.includes('5h 10m'), 'essay planned at 5h 10m from a 4h guess');
  await shot('7-tasks');
  await click('My week');
  await shot('8-week');
  await page.reload();
  check((await h1()).startsWith('You are 2h 30m short'), 'plan survives a reload');
  check(problems.length === 0, `no console errors ${problems.join(' | ')}`);
  check(external.length === 0, `no outside requests ${external.join(' ')}`);
  await context.close();
}
await browser.close();
server.close();
console.log(`\n${failures} failures`);
process.exitCode = failures ? 1 : 0;
