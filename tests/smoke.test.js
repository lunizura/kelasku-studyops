// Checks the page and server fit together. This does not replace a browser run.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { server } from '../server.js';

test('the server delivers the app and nothing else', async (t) => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const get = (path) => fetch(`http://127.0.0.1:${server.address().port}${path}`);

  const page = await get('/');
  assert.equal(page.status, 200);
  const html = await page.text();
  for (const [, path] of html.matchAll(/(?:src|href)="((?:src\/)?[a-z]+\.(?:js|css))"/g)) {
    assert.equal((await get(`/${path}`)).status, 200, path);
  }
  for (const path of ['/package.json', '/server.js', '/tests/smoke.test.js', '/src/%2e%2e/package.json', '/nope']) {
    const res = await get(path);
    assert.equal(res.status, 404, path);
    await res.arrayBuffer();
  }
});

test('every module the app imports exists and is served by name', async () => {
  const app = await readFile(new URL('../src/app.js', import.meta.url), 'utf8');
  const imports = [...app.matchAll(/from '\.\/([a-z]+)\.js'/g)].map((m) => m[1]);
  assert.ok(imports.length >= 6);
  for (const name of imports) await import(`../src/${name}.js`);
});

test('the page has every element the app looks up, and blocks network calls', async () => {
  const app = await readFile(new URL('../src/app.js', import.meta.url), 'utf8');
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  for (const [, id] of app.matchAll(/\$\('([a-z-]+)'\)/g)) assert.ok(html.includes(`id="${id}"`), id);
  for (const view of ['forecast', 'add', 'tasks', 'week']) assert.ok(html.includes(`data-view="${view}"`), view);
  assert.ok(html.includes("connect-src 'none'"));
  assert.ok(!/innerHTML|insertAdjacentHTML|fetch\(|XMLHttpRequest/.test(app));
});
