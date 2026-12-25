// Teilen auf dem iPhone: nur die Datei übergeben (kein title/text → keine zusätzliche Textdatei in „Dateien“).
const { chromium, devices } = require('playwright');

const { APP, BASE, ROOT, OUT, CALM } = require('./lib');
const results = [];
const check = (name, ok, info = '') => { results.push(!!ok); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${info ? ' – ' + info : ''}`); };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'], ...CALM, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
  // Teilen-Menü des iPhones nachbilden und mitschreiben, was übergeben wird
  await ctx.addInitScript(() => {
    // im sessionStorage, damit es Neuladen übersteht
    const read = () => JSON.parse(sessionStorage.getItem('__shared') || '[]');
    Object.defineProperty(window, '__shared', { get: read });
    navigator.canShare = () => true;
    navigator.share = (data) => {
      sessionStorage.setItem('__shared', JSON.stringify([...read(), { keys: Object.keys(data).sort(), files: (data.files || []).map((f) => f.name) }]));
      return Promise.resolve();
    };
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.clock.setFixedTime(new Date('2026-12-15T10:00:00+01:00'));
  await page.goto(APP);
  await page.waitForSelector('.page-title');
  await page.evaluate(async () => {
    const d = await import('./js/data.js');
    await d.updateLocal({ installHintDismissed: true }, { silent: true });
    await d.saveBooking({ type: 'expense', amountCents: 6234, categoryId: 'cat-lebensmittel', description: 'Wocheneinkauf', date: '2026-12-12' });
    await d.saveHours('2026-11', { workedSec: 600000, paidSec: 590000, azkSec: 0, note: '' });
  });
  check('Gerät teilt statt herunterzuladen', await page.evaluate(async () => (await import('./js/files.js')).prefersShare(new File(['x'], 'x.json'))));

  // Backup
  await page.goto(APP + '#/einstellungen');
  await page.click('button:has-text("Backup erstellen")');
  await page.click('dialog.dlg button:has-text("Sichern")');
  await page.waitForFunction(() => window.__shared.length === 1);

  // PDF und CSV der Jahresauswertung
  await page.goto(APP + '#/finanzen/jahr');
  await page.reload();
  await page.click('.export-btn');
  await page.click('dialog.dlg button:has-text("PDF")');
  await page.waitForFunction(() => window.__shared.length === 2);
  await page.click('.export-btn');
  await page.click('dialog.dlg button:has-text("CSV")');
  await page.waitForFunction(() => window.__shared.length === 3);

  // Überstunden-Export (PDF und CSV)
  await page.goto(APP + '#/stunden');
  await page.reload();
  await page.waitForSelector('#hours-export');
  for (const label of ['PDF-Übersicht', 'Monate als CSV']) {
    await page.click('#hours-export');
    await page.waitForSelector('dialog[open]');
    await page.click(`dialog[open] button:has-text("${label}")`);
    await page.waitForTimeout(200);
  }
  await page.waitForTimeout(300);

  const shared = await page.evaluate(() => window.__shared);
  console.log(JSON.stringify(shared));
  const backup = shared[0];
  check('Backup: nur die .json-Datei, kein Titel',
    JSON.stringify(backup.keys) === '["files"]' && backup.files.length === 1 && backup.files[0] === 'haushaltsbuch-backup-2026-12-15.json');
  check('Alle Exporte nur mit Datei (kein title/text)',
    shared.length >= 5 && shared.every((s) => JSON.stringify(s.keys) === '["files"]' && s.files.length === 1),
    shared.map((s) => s.files[0]).join(', '));
  check('Backup als erledigt vermerkt', await page.evaluate(async () => !!(await import('./js/data.js')).state.local.lastBackupAt));

  check('keine Fehler in der Konsole', errors.length === 0, errors.join(' | '));
  await browser.close();
  const ok = results.every(Boolean);
  console.log(ok ? 'alle Prüfungen bestanden' : `${results.filter((x) => !x).length} fehlgeschlagen`);
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
