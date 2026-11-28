import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/app.ts';

const pages = mkdtempSync(join(tmpdir(), 'pages-'));
mkdirSync(join(pages, 'app'));
mkdirSync(join(pages, 'assets'));
writeFileSync(join(pages, 'index.html'), '<title>Landing</title>');
writeFileSync(join(pages, 'app', 'index.html'), '<title>Dashboard</title>');
writeFileSync(join(pages, '404.html'), '<title>Not found</title>');
writeFileSync(join(pages, 'assets', 'app.js'), 'export {};');
let base = '';
let close: () => void;

before(async () => {
  const { server } = createApp({ dashboardDir: pages, ingestToken: 'secret', arenaDir: join(pages, 'arenas', 'up-or-down') });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  close = () => server.close();
});
after(() => close());

describe('API', () => {
  it('reports health', async () => {
    const res = await fetch(`${base}/api/health`);
    const body = await res.json() as Record<string, unknown>;
    assert.equal(res.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.arenas, 0);
    assert.equal(body.ingestProtected, true);
    assert.match(String(body.version), /^\d+\.\d+\.\d+$/);
  });

  it('answers an unknown API route with a 404 in JSON', async () => {
    const res = await fetch(`${base}/api/checks`);
    assert.equal(res.status, 404);
    assert.match((await res.json() as { error: string }).error, /No route/);
  });

  it('rejects a state report that is not JSON', async () => {
    const res = await fetch(`${base}/api/arena/state`, { method: 'POST', headers: { authorization: 'Bearer secret' }, body: 'not json' });
    assert.equal(res.status, 400);
  });
});

describe('Pages', () => {
  const page = async (path: string) => {
    const res = await fetch(base + path);
    return { status: res.status, text: await res.text(), cache: res.headers.get('cache-control') };
  };

  it('serves the landing page and the dashboard', async () => {
    assert.match((await page('/')).text, /Landing/);
    assert.match((await page('/app/')).text, /Dashboard/);
  });

  it('caches built assets and nothing else', async () => {
    assert.match((await page('/assets/app.js')).cache ?? '', /immutable/);
    assert.equal((await page('/')).cache, 'no-cache');
  });

  it('answers an unknown page with the 404 page', async () => {
    const { status, text } = await page('/nothing-here');
    assert.equal(status, 404);
    assert.match(text, /Not found/);
  });

  it('never reads outside the built pages', async () => {
    const res = await fetch(`${base}/..%2f..%2fpackage.json`);
    assert.notEqual(res.status, 200);
    await res.text();
  });

  it('only reads pages', async () => {
    const res = await fetch(`${base}/`, { method: 'POST' });
    assert.equal(res.status, 405);
    await res.text();
  });
});
