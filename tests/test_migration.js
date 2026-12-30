// Update von Version 1.2 (Überstunden in Minuten) auf Sekunden: Stand bleibt gleich; Beispiel 8:56 / 8,93.
const { chromium, devices } = require('playwright');

const { APP, BASE, ROOT, OUT, CALM } = require('./lib');
const results = [];
const check = (name, ok, info = '') => { results.push(!!ok); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${info ? ' – ' + info : ''}`); };
const clean = (s) => (s || '').replace(/ /g, ' ').replace(/\s+/g, ' ').trim();

(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ ...devices['iPhone 13'], ...CALM, locale: 'de-DE', timezoneId: 'Europe/Berlin' })).newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.clock.setFixedTime(new Date('2026-11-23T10:00:00+01:00'));

  // Datenbank wie in Version 1.2: DB-Version 2, Datenversion 1, Stunden in Minuten
  await page.goto(`${BASE}/`);
  await page.evaluate(() => new Promise((res, rej) => {
    const req = indexedDB.open('haushaltsbuch', 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const s of ['bookings', 'categories', 'receipts', 'tombstones', 'hours', 'recurring']) db.createObjectStore(s, { keyPath: 'id' });
      db.createObjectStore('meta', { keyPath: 'key' });
    };
    req.onsuccess = () => {
      const tx = req.result.transaction(['hours', 'meta'], 'readwrite');
      const t = '2026-11-01T10:00:00.000Z';
      tx.objectStore('hours').put({ id: 'h-2026-08', month: '2026-08', workedMinutes: 168 * 60, paidMinutes: 160 * 60, note: '', createdAt: t, updatedAt: t });
      tx.objectStore('hours').put({ id: 'h-2026-10', month: '2026-10', workedMinutes: 10367, paidMinutes: 10367, azkMinutes: 600, note: 'Okt', createdAt: t, updatedAt: t });
      tx.objectStore('meta').put({ key: 'dataVersion', value: 1 });
      tx.objectStore('meta').put({ key: 'settings', value: { backupReminderDays: 30, hoursStartMinutes: -150, hoursFormat: 'hm', updatedAt: t } });
      tx.oncomplete = () => { req.result.close(); res(); };
    };
    req.onerror = () => rej(req.error);
  }));

  await page.goto(APP + '#/stunden');
  await page.waitForSelector('[data-k="hours-balance"]');
  // vorher (in Minuten): −150 + 480 + 0 − 600 = −270 Min = −4,50 Std.
  check('Stand nach dem Update unverändert', clean(await page.textContent('[data-k="hours-balance"]')) === '−4,50 Std.', clean(await page.textContent('[data-k="hours-balance"]')));
  const stored = await page.evaluate(() => new Promise((res) => {
    const r = indexedDB.open('haushaltsbuch');
    r.onsuccess = () => {
      const tx = r.result.transaction(['hours', 'meta']);
      const hq = tx.objectStore('hours').getAll();
      const sq = tx.objectStore('meta').get('settings');
      const vq = tx.objectStore('meta').get('dataVersion');
      tx.oncomplete = () => { res({ hours: hq.result, settings: sq.result.value, version: vq.result.value }); r.result.close(); };
    };
  }));
  const oct = stored.hours.find((x) => x.month === '2026-10');
  check('Gespeichert in Sekunden', oct.workedSec === 10367 * 60 && oct.paidSec === 10367 * 60 && oct.azkSec === 36000 && !('workedMinutes' in oct), JSON.stringify(oct));
  check('Übertrag in Sekunden, Anzeige-Einstellung entfernt', stored.settings.hoursStartSec === -9000 && !('hoursStartMinutes' in stored.settings) && !('hoursFormat' in stored.settings));
  check('Datenversion 2', stored.version === 2);
  check('Anzeige jetzt als Kommazahl', clean(await page.textContent('#hours-list')).includes('172,78 − 172,78'));

  // Oktober öffnen: gearbeitet als Std./Min., ausbezahlt als Kommazahl
  await page.click('.hours-row:has-text("Oktober")');
  await page.waitForSelector('#hours-worked-min');
  check('Oktober: gearbeitet 172 Std. 47 Min.', (await page.inputValue('#hours-worked')) === '172' && (await page.inputValue('#hours-worked-min')) === '47');
  check('Oktober: ausbezahlt 172,78', (await page.inputValue('#hours-paid')) === '172,78');
  check('Oktober: AZK 10', (await page.inputValue('#hours-azk')) === '10,00');
  await page.click('.sheet .sheet-bar .round-btn:first-child');
  await page.waitForSelector('.sheet form', { state: 'detached' });

  // Dein Beispiel: 8:56 gearbeitet, 8,93 ausbezahlt
  await page.click('#hours-add');
  await page.waitForSelector('#hours-worked');
  await page.selectOption('#hours-month', '11');
  await page.selectOption('#hours-year', '2026');
  await page.fill('#hours-worked', '8');
  await page.fill('#hours-worked-min', '56');
  check('8:56 wird als 8,93 Std. angezeigt', clean(await page.textContent('.worked-eq')) === '= 8,93 Std.', clean(await page.textContent('.worked-eq')));
  await page.fill('#hours-paid', '8,93');
  const pv = clean(await page.textContent('.hours-preview')).replace(/ /g, '');
  check('Überstunden 8:56 − 8,93 → 0', pv.includes('ÜberstundenNovember0,00Std.'), pv);
  // Minuten über 59 werden abgefangen
  await page.fill('#hours-worked-min', '75');
  check('Minuten > 59: Hinweis', clean(await page.textContent('.worked-eq')).includes('0–59'));
  await page.fill('#hours-worked-min', '56');
  // "8:56" am Laptop ins Stundenfeld getippt → wird verteilt
  await page.fill('#hours-worked', '8:56');
  check('8:56 im Stundenfeld wird verteilt', (await page.inputValue('#hours-worked')) === '8' && (await page.inputValue('#hours-worked-min')) === '56');
  await page.click('.sheet .round-btn.confirm');
  await page.waitForSelector('.sheet form', { state: 'detached' });
  check('Stand nach 8:56 / 8,93', clean(await page.textContent('[data-k="hours-balance"]')) === '−4,50 Std.', clean(await page.textContent('[data-k="hours-balance"]')));
  const nov = await page.evaluate(async () => (await import('./js/data.js')).state.hours.find((x) => x.month === '2026-11'));
  check('Exakt gespeichert: 32160 s und 32148 s', nov.workedSec === 32160 && nov.paidSec === 32148, JSON.stringify(nov));

  // Notizen aus früheren Versionen: nirgends mehr zu sehen, beim Ändern des Monats aber nicht verloren
  const old = await page.evaluate(async () => {
    const d = await import('./js/data.js');
    const rec = d.state.hours.find((x) => x.month === '2026-10');
    await d.saveHours('2026-10', { workedSec: rec.workedSec, paidSec: rec.paidSec, azkSec: rec.azkSec });
    return { note: d.state.hours.find((x) => x.month === '2026-10').note, list: document.getElementById('hours-list').textContent };
  });
  check('Alte Notiz: nicht mehr angezeigt, aber erhalten', old.note === 'Okt' && !/Okt(?!ober)/.test(old.list), old.note);

  check('keine Fehler in der Konsole', errors.length === 0, errors.join(' | '));
  await browser.close();
  const ok = results.every(Boolean);
  console.log(ok ? 'alle Prüfungen bestanden' : `${results.filter((x) => !x).length} fehlgeschlagen`);
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
