// Takes the three submission screenshots listed in docs/SUBMISSION.md (3:2, 2400 x 1600).
import { mkdirSync } from 'node:fs';
import { chromium } from '../../cosmo-demo-tools/node_modules/playwright/index.mjs';
import { server } from '../server.js';

const out = new URL('./out/screenshots/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
await new Promise((r) => server.listen(4173, '127.0.0.1', r));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: 2, colorScheme: 'light' });
page.setDefaultTimeout(8000);
const click = (name) => page.getByRole('button', { name, exact: true }).first().click();
const shot = async (name, y) => {
  await page.mouse.move(0, 0);
  await page.evaluate((v) => window.scrollTo(0, v), y);
  await page.screenshot({ path: `${out}${name}.png` });
};
const topOf = (text) => page.locator('h2', { hasText: text }).evaluate((el) => el.getBoundingClientRect().top + window.scrollY);

await page.goto('http://localhost:4173/');
await click('Load a sample week');
await shot('1-short-and-fixes', 155);
await click('Use this plan');
await shot('2-seven-day-plan', 185);
await click('Add work');
await click('Use example text');
await shot('3-add-work', await topOf('Check these') - 340);
await browser.close();
server.close();
console.log('3 screenshots written');
