// Prüft die Trennung von der Hundeschule-App (gleicher Origin).
const { chromium } = require('playwright');

const { APP, BASE, ROOT, OUT } = require('./lib');
const fs = require('fs');
const path = require('path');

// Version und Dateiliste aus sw.js lesen – so passt der Test zu jeder Version
const SW = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const SW_VERSION = /const VERSION = '([^']+)'/.exec(SW)[1];
const SW_FILES = (SW.match(/^  '[^']+',$/gm) || []).length;

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));

  // 1. Zustand "Hundeschule-App war schon da" herstellen (gleicher Origin)
  await page.goto(`${BASE}/`);
  await page.evaluate(async (app) => {
    localStorage.setItem('theme', 'dark');
    localStorage.setItem('lastType', 'expense');
    await new Promise((res, rej) => {
      const req = indexedDB.open('hundeschule', 3);
      req.onupgradeneeded = () => { req.result.createObjectStore('bookings', { keyPath: 'id' }); };
      req.onsuccess = () => {
        const tx = req.result.transaction('bookings', 'readwrite');
        tx.objectStore('bookings').put({ id: 'b-alt', amountCents: 8000 });
        tx.oncomplete = () => { req.result.close(); res(); };
      };
      req.onerror = () => rej(req.error);
    });
    const c = await caches.open('hundeschule-1.8.2');
    await c.put(new Request(location.origin + '/hundeschule/index.html'), new Response('original'));
    await c.put(new Request(app + 'index.html'), new Response('alte Kopie'));
    await c.put(new Request(app + 'js/app.js'), new Response('alte Kopie'));
  }, APP);

  // 2. Neue App öffnen und warten, bis der Service Worker aktiv ist
  await page.goto(APP);
  await page.waitForSelector('.page-title');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForTimeout(500);

  const result = await page.evaluate(async () => {
    const dbs = (await indexedDB.databases()).map((d) => d.name).sort();
    const cacheKeys = (await caches.keys()).sort();
    const old = await caches.open('hundeschule-1.8.2');
    const oldEntries = (await old.keys()).map((r) => new URL(r.url).pathname).sort();
    const own = await caches.open(cacheKeys.find((k) => k.startsWith('haushaltsbuch-')));
    const ownCount = (await own.keys()).length;
    const oldBooking = await new Promise((res) => {
      const req = indexedDB.open('hundeschule');
      req.onsuccess = () => {
        const g = req.result.transaction('bookings').objectStore('bookings').get('b-alt');
        g.onsuccess = () => { res(g.result); req.result.close(); };
      };
    });
    return {
      dbs, cacheKeys, oldEntries, ownCount, oldBooking,
      themeAttr: document.documentElement.dataset.theme || 'system',
      ls: Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])),
      title: document.title,
      manifest: await (await fetch('manifest.webmanifest')).json(),
    };
  });
  console.log(JSON.stringify(result, null, 2));

  // 3. Darstellung umstellen → eigener Schlüssel, alter bleibt
  await page.goto(APP + '#/einstellungen');
  await page.getByRole('button', { name: 'Hell' }).click();
  const ls2 = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])));
  console.log('localStorage nach "Hell":', JSON.stringify(ls2));

  const checks = [
    ['DB haushaltsbuch angelegt', result.dbs.includes('haushaltsbuch')],
    ['DB hundeschule unverändert', result.oldBooking?.amountCents === 8000],
    [`eigener Cache haushaltsbuch-${SW_VERSION} (${SW_FILES} Dateien)`, result.cacheKeys.includes(`haushaltsbuch-${SW_VERSION}`) && result.ownCount === SW_FILES],
    ['Hundeschule-Cache bleibt', result.cacheKeys.includes('hundeschule-1.8.2')],
    ['nur eigene Alt-Einträge entfernt', JSON.stringify(result.oldEntries) === JSON.stringify(['/hundeschule/index.html'])],
    ['fremdes Theme ignoriert', result.themeAttr === 'system'],
    ['eigener Theme-Schlüssel', ls2['haushaltsbuch.theme'] === 'light' && ls2.theme === 'dark'],
    ['Titel', result.title === 'Haushaltsbuch'],
    ['Manifest', result.manifest.name === 'Haushaltsbuch' && result.manifest.short_name === 'Haushalt'],
    ['keine Fehler in der Konsole', errors.length === 0],
  ];
  for (const [name, ok] of checks) console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}`);
  if (errors.length) console.log(errors);
  await browser.close();
  process.exit(checks.every(([, ok]) => ok) ? 0 : 1);
})();
