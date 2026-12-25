// Ende-zu-Ende-Test: Kästen der Übersicht in den Einstellungen ein- und ausblenden.
const { chromium, devices } = require('playwright');
const path = require('path');
const fs = require('fs');

const { APP, BASE, ROOT, OUT, CALM } = require('./lib');
const SHOTS = OUT;
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const check = (name, ok, info = '') => { results.push([name, !!ok]); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${info ? ' – ' + info : ''}`); };

const CARDS = ['month', 'year', 'hours', 'recent'];
const IDS = { month: '#ov-month', year: '#ov-year', hours: '#ov-hours', recent: '#ov-recent' };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'], ...CALM, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date('2026-12-15T10:00:00+01:00'));
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));

  const visible = async () => {
    const out = {};
    for (const k of CARDS) out[k] = !!(await page.$(IDS[k]));
    return out;
  };
  const goOverview = async () => {
    await page.click('#tabs a[data-route="uebersicht"]');
    await page.waitForFunction(() => document.querySelector('.page-title')?.textContent === 'Übersicht');
  };
  const goSettings = async () => { await page.click('.settings-btn'); await page.waitForSelector('#overview-card'); };

  await page.goto(APP);
  await page.waitForSelector('.page-title');

  // Lücke bei den Überstunden anlegen, damit der Hinweis da ist (gehört zum Kasten Überstunden)
  await page.evaluate(async () => {
    const d = await import('./js/data.js');
    await d.saveHours('2026-08', { workedSec: 165 * 3600, paidSec: 160 * 3600 });
    await d.saveHours('2026-10', { workedSec: 165 * 3600, paidSec: 160 * 3600 });
  });
  await goOverview();

  // 1. Standard: alle Kästen sichtbar
  let v = await visible();
  check('Standard: alle vier Kästen', CARDS.every((k) => v[k]), JSON.stringify(v));
  check('Standard: Hinweis auf Lücke', !!(await page.$('#hours-missing')));

  // 2. Einstellungen: Kasten „Übersicht“ mit vier Schaltern, alle an
  await goSettings();
  const toggles = await page.$$eval('#overview-card input[type=checkbox]', (els) => els.map((e) => [e.id, e.checked]));
  check('Einstellungen: vier Schalter', toggles.length === 4, JSON.stringify(toggles));
  check('Einstellungen: alle an', toggles.every(([, c]) => c));
  const labels = await page.$$eval('#overview-card .row-title', (els) => els.map((e) => e.textContent));
  check('Einstellungen: Namen', labels.join('|') === 'Aktueller Monat|Aktuelles Jahr|Überstunden|Zuletzt erfasst', labels.join('|'));
  check('Einstellungen: Überschrift im Kasten', (await page.textContent('#overview-card .ov-title')) === 'Übersicht');
  await page.$eval('#overview-card', (e) => e.scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: path.join(SHOTS, 'ovcards-settings.png') });

  // 3. Jahr und Überstunden ausblenden (Tipp auf die Zeile, nicht nur auf den Schalter)
  await page.click('label[for="ov-show-year"] .row-title');
  await page.click('label[for="ov-show-hours"] .row-title');
  check('Schalter Jahr aus', !(await page.isChecked('#ov-show-year')));
  check('Schalter Überstunden aus', !(await page.isChecked('#ov-show-hours')));
  await page.waitForFunction(async () => (await import('./js/data.js')).state.settings.overviewHidden.length === 2);
  const saved = await page.evaluate(async () => (await import('./js/data.js')).state.settings.overviewHidden);
  check('Gespeichert in Reihenfolge der Übersicht', JSON.stringify(saved) === '["year","hours"]', JSON.stringify(saved));
  await goOverview();
  v = await visible();
  check('Übersicht: Jahr und Überstunden weg', v.month && !v.year && !v.hours && v.recent, JSON.stringify(v));
  check('Übersicht: Lücken-Hinweis mit Überstunden weg', !(await page.$('#hours-missing')));
  check('Übersicht: kein Hinweis „alle ausgeblendet“', !(await page.$('#ov-all-hidden')));
  await page.screenshot({ path: path.join(SHOTS, 'ovcards-overview-2.png') });
  // Reiter Stunden zeigt die Lücke weiterhin
  await page.click('#tabs a[data-route="stunden"]');
  await page.waitForSelector('#hours-add');
  await page.waitForSelector('#hours-missing', { timeout: 3000 }).catch(() => {});
  check('Stunden: Lücken-Hinweis bleibt', !!(await page.$('#hours-missing')));

  // 4. Bleibt nach Neuladen
  await page.reload();
  await page.waitForSelector('.page-title');
  await goOverview();
  v = await visible();
  check('Nach Neuladen gleich', v.month && !v.year && !v.hours && v.recent, JSON.stringify(v));

  // 5. Alle aus → Hinweis mit Weg zurück
  await goSettings();
  await page.click('label[for="ov-show-month"]');
  await page.click('label[for="ov-show-recent"]');
  await page.waitForFunction(async () => (await import('./js/data.js')).state.settings.overviewHidden.length === 4);
  await goOverview();
  v = await visible();
  check('Alle aus: keine Kästen', CARDS.every((k) => !v[k]), JSON.stringify(v));
  check('Alle aus: Hinweis', !!(await page.$('#ov-all-hidden')));
  await page.screenshot({ path: path.join(SHOTS, 'ovcards-all-hidden.png') });
  await page.click('#ov-all-hidden button');
  await page.waitForSelector('#overview-card');
  await page.waitForTimeout(300);
  const pos = await page.$eval('#overview-card', (e) => { const r = e.getBoundingClientRect(); return [r.top, r.bottom, innerHeight]; });
  check('Knopf führt zum Kasten „Übersicht“ (im Bild)', pos[0] >= -2 && pos[0] < pos[2] - 100, JSON.stringify(pos));
  check('Route Einstellungen', (await page.evaluate(() => location.hash)) === '#/einstellungen');
  await page.screenshot({ path: path.join(SHOTS, 'ovcards-scrolled.png') });

  // 6. Wieder alle an
  for (const k of CARDS) await page.click(`label[for="ov-show-${k}"]`);
  await page.waitForFunction(async () => (await import('./js/data.js')).state.settings.overviewHidden.length === 0);
  await goOverview();
  v = await visible();
  check('Wieder alle an', CARDS.every((k) => v[k]) && !(await page.$('#ov-all-hidden')), JSON.stringify(v));

  // 7. Backup: Einstellung ist dabei und wird beim Einlesen geprüft
  const bk = await page.evaluate(async () => {
    const b = await import('./js/backup.js');
    const d = await import('./js/data.js');
    await d.updateSettings({ overviewHidden: ['recent'] }, { silent: true });
    const { file } = await b.createBackupFile();
    const exported = JSON.parse(await file.text()).settings.overviewHidden;
    const mk = (settings) => new File([JSON.stringify({ app: 'haushaltsbuch', format: 4, bookings: [], settings })], 'x.json');
    const good = (await b.readBackupFile(mk({ overviewHidden: ['year', 5, 'hours'] }))).settings.overviewHidden;
    const bad = (await b.readBackupFile(mk({ overviewHidden: { year: true } }))).settings.overviewHidden;
    const old = (await b.readBackupFile(mk({ backupReminderDays: 14 }))).settings.overviewHidden;
    await d.updateSettings({ overviewHidden: [] }, { silent: true });
    return { exported, good, bad, old };
  });
  check('Backup enthält ausgeblendete Kästen', JSON.stringify(bk.exported) === '["recent"]', JSON.stringify(bk.exported));
  check('Backup einlesen: nur Texte', JSON.stringify(bk.good) === '["year","hours"]', JSON.stringify(bk.good));
  check('Backup einlesen: falscher Typ → leer', JSON.stringify(bk.bad) === '[]', JSON.stringify(bk.bad));
  check('Älteres Backup ohne Angabe → alle sichtbar', JSON.stringify(bk.old) === '[]', JSON.stringify(bk.old));

  // 8. Dunkel: Schalter gut sichtbar
  await page.emulateMedia({ colorScheme: 'dark' });
  await goSettings();
  await page.click('label[for="ov-show-year"]');
  await page.$eval('#overview-card', (e) => e.scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: path.join(SHOTS, 'ovcards-settings-dark.png') });
  await page.click('label[for="ov-show-year"]');

  check('Keine Fehler in der Konsole', errors.length === 0, errors.join(' | '));
  await browser.close();
  const failed = results.filter(([, ok]) => !ok);
  console.log(`\n${results.length - failed.length}/${results.length} OK`);
  process.exit(failed.length ? 1 : 0);
})();
