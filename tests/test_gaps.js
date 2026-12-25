// Ende-zu-Ende-Test: Hinweis auf fehlende Überstunden-Monate nur bei Lücken zwischen zwei erfassten Monaten.
const { chromium, devices } = require('playwright');
const path = require('path');
const fs = require('fs');

const { APP, BASE, ROOT, OUT, CALM } = require('./lib');
const SHOTS = OUT;
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const check = (name, ok, info = '') => { results.push([name, !!ok]); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${info ? ' – ' + info : ''}`); };
const clean = (s) => (s || '').replace(/ /g, ' ').trim();

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'], ...CALM, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date('2026-12-15T10:00:00+01:00'));
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));

  await page.goto(APP);
  await page.waitForSelector('.page-title');
  await page.click('#tabs a[data-route="stunden"]');
  await page.waitForSelector('#hours-add');

  const suggestion = async () => {
    await page.click('#fab');
    await page.waitForSelector('#hours-worked');
    return `${await page.inputValue('#hours-year')}-${await page.inputValue('#hours-month')}`;
  };
  const closeSheet = async () => {
    await page.click('.sheet .sheet-bar .round-btn:first-child');
    const dlg = await page.$('dialog[open] .btn.danger');
    if (dlg) await dlg.click();
    await page.waitForSelector('.sheet', { state: 'detached' });
  };
  const addMonth = async (month) => {
    await page.click('#hours-add');
    await page.waitForSelector('#hours-worked');
    await page.selectOption('#hours-year', month.slice(0, 4));
    await page.selectOption('#hours-month', month.slice(5));
    await page.fill('#hours-worked', '165');
    await page.fill('#hours-paid', '160');
    await page.click('.sheet .round-btn.confirm');
    await page.waitForSelector('.sheet', { state: 'detached' });
  };
  const state = async () => ({
    hint: (await page.$('#hours-missing')) ? clean(await page.textContent('#hours-missing')) : null,
    missingRows: await page.$$eval('.hours-row.missing .row-title', (els) => els.map((e) => e.textContent)),
  });
  const overviewHint = async () => {
    await page.click('#tabs a[data-route="uebersicht"]');
    await page.waitForSelector('.hours-card');
    const has = !!(await page.$('#hours-missing'));
    await page.click('#tabs a[data-route="stunden"]');
    await page.waitForSelector('#hours-add');
    return has;
  };

  // 1. Nur August erfasst – September bis November fehlen „hinten“: kein Hinweis
  await addMonth('2026-08');
  let s = await state();
  check('Nur letzter Monat(e) fehlen: kein Hinweis', s.hint === null, String(s.hint));
  check('Nur letzter Monat(e) fehlen: keine Zeile „nicht erfasst“', s.missingRows.length === 0, s.missingRows.join(', '));
  check('Übersicht: kein Hinweis', !(await overviewHint()));
  let sug = await suggestion();
  check('Vorschlag: Monat nach dem letzten erfassten', sug === '2026-09', sug);
  await closeSheet();

  // 2. Oktober dazu – September ist jetzt eine Lücke, November weiterhin nicht gemeldet
  await addMonth('2026-10');
  s = await state();
  check('Lücke: Hinweis', s.hint && s.hint.includes('September 2026 noch nicht erfasst'), String(s.hint));
  check('Lücke: genau eine Zeile (September)', s.missingRows.length === 1 && s.missingRows[0] === 'September 2026', s.missingRows.join(', '));
  check('Übersicht: Hinweis bei Lücke', await overviewHint());
  sug = await suggestion();
  check('Vorschlag: Monat nach dem letzten (nicht die Lücke)', sug === '2026-11', sug);
  await closeSheet();
  await page.screenshot({ path: path.join(SHOTS, 'gaps-luecke.png'), fullPage: true });

  // 3. Lücke füllen – kein Hinweis mehr, November wird nicht gemeldet
  await page.click('#hours-missing');
  await page.waitForSelector('#hours-worked');
  check('Hinweis öffnet die Lücke', `${await page.inputValue('#hours-year')}-${await page.inputValue('#hours-month')}` === '2026-09');
  await page.fill('#hours-worked', '160');
  await page.fill('#hours-paid', '160');
  await page.click('.sheet .round-btn.confirm');
  await page.waitForSelector('.sheet', { state: 'detached' });
  s = await state();
  check('Lücke gefüllt: kein Hinweis', s.hint === null, String(s.hint));
  check('Lücke gefüllt: keine Zeile „nicht erfasst“', s.missingRows.length === 0, s.missingRows.join(', '));
  sug = await suggestion();
  check('Vorschlag: November (nach dem letzten erfassten)', sug === '2026-11', sug);
  await closeSheet();

  // 4. Lücke über den Jahreswechsel: Dezember 2025 und Februar 2026 → nur Januar 2026 fehlt
  await addMonth('2025-12');
  s = await state();
  check('Jahr 2026: Hinweis nennt die Lücken (Jan–Jul 2026)', s.hint && s.hint.includes('7 Monate noch nicht erfasst (ab Januar 2026)'), String(s.hint));
  await page.screenshot({ path: path.join(SHOTS, 'gaps-jahr.png'), fullPage: true });

  check('Keine Fehler in der Konsole', errors.length === 0, errors.join(' | '));
  await browser.close();
  const failed = results.filter(([, ok]) => !ok);
  console.log(`\n${results.length - failed.length}/${results.length} OK`);
  process.exit(failed.length ? 1 : 0);
})();
