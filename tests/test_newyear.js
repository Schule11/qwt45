// Jahreswechsel: Die App bleibt über Nacht offen (mit und ohne fälligen Dauerauftrag) und zeigt danach den neuen Monat
// und das neue Jahr. Dazu: 0,00 € ohne Vorzeichen und Farbe, „1 Buchung“ in der Einzahl. Alle Zahlen sind erfunden.
const { chromium, devices } = require('playwright');

const { APP, CALM } = require('./lib');
const results = [];
const check = (name, ok, info = '') => { results.push(!!ok); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${info ? ' – ' + info : ''}`); };
const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const open = async (time) => {
    const page = await (await browser.newContext({ ...devices['iPhone 13'], ...CALM, colorScheme: 'dark', serviceWorkers: 'block', locale: 'de-DE', timezoneId: 'Europe/Berlin' })).newPage();
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(String(e.stack || e)));
    await page.clock.setFixedTime(new Date(time));
    await page.goto(APP);
    await page.waitForSelector('.page-title');
    await page.evaluate(async () => { const d = await import('./js/data.js'); await d.updateLocal({ installHintDismissed: true, lastBackupAt: new Date(Date.now() + 864e5).toISOString() }, { silent: true }); });
    return page;
  };
  const book = (page, list) => page.evaluate(async (l) => { const d = await import('./js/data.js'); for (const [type, amountCents, cat, date] of l) await d.saveBooking({ type, amountCents, categoryId: `cat-${cat}`, description: '', date }); }, list);
  const go = async (page, hash) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForTimeout(80); };
  /** Handy weggelegt und zur angegebenen Zeit wieder zur App gewechselt (sie war die ganze Zeit im Speicher) */
  const back = async (page, time) => { await page.clock.setFixedTime(new Date(time)); await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await page.waitForTimeout(250); };
  const heads = (page) => page.$$eval('#view .ov-title, #view .period-label', (els) => els.map((e) => e.textContent.trim()));
  const value = (page, key) => page.$eval(`[data-k="${key}"]`, (e) => [e.textContent.replace(/\s/g, ' '), getComputedStyle(e).color]);
  const DEC = [['income', 200000, 'gehalt', '2026-12-01'], ['expense', 60000, 'wohnen', '2026-12-02'], ['expense', 1500, 'lebensmittel', '2026-11-20']];

  // --- Ohne Dauerauftrag: über Nacht offen, auf der Übersicht ---
  const page = await open('2026-12-31T23:50:00+01:00');
  await book(page, DEC);
  const ink = await page.evaluate(() => Object.fromEntries([['text', '--text'], ['pos', '--income'], ['neg', '--expense']].map(([k, v]) => {
    const el = document.createElement('i'); el.style.color = `var(${v})`; document.body.append(el); const c = getComputedStyle(el).color; el.remove(); return [k, c];
  })));
  check('Dezember: Einnahmen grün mit +, Ausgaben rot mit −', JSON.stringify([await value(page, 'month-income'), await value(page, 'month-expense')]) === JSON.stringify([['+2.000,00 €', ink.pos], ['−600,00 €', ink.neg]]), JSON.stringify(await value(page, 'month-income')));
  await page.$eval('#ov-month', (e) => { e.dataset.probe = 'alt'; });
  await back(page, '2026-12-31T23:58:00+01:00');
  check('Am selben Tag zurück: nichts wird neu gezeichnet', await page.$eval('#ov-month', (e) => e.dataset.probe === 'alt'));
  await back(page, '2027-01-01T08:00:00+01:00');
  check('Am 1. Januar zurück: Übersicht zeigt Januar und Jahr 2027', (await heads(page)).slice(0, 2).join() === 'Januar 2027,Jahr 2027', (await heads(page)).join(' | '));
  const zero = [];
  for (const k of ['month-income', 'month-expense', 'month-balance', 'year-income', 'year-expense', 'year-balance']) zero.push(await value(page, k));
  check('Noch nichts gebucht: überall 0,00 € ohne Vorzeichen und Farbe', zero.every(([t, c]) => t === '0,00 €' && c === ink.text), JSON.stringify(zero));
  await go(page, '#/finanzen/monat');
  check('Finanzen → Monat: Januar 2027', (await heads(page))[0] === 'Januar 2027', (await heads(page)).join(' | '));
  await go(page, '#/finanzen/jahr');
  check('Finanzen → Jahr: 2027', (await heads(page))[0] === '2027', (await heads(page)).join(' | '));

  // --- Einzahl und Mehrzahl unter Finanzen → Monat ---
  const link = () => page.$$eval('#view .btn-text', (els) => els.map((e) => e.textContent).find((t) => / im \S+ \d{4}$/.test(t)) || '');
  await book(page, [['expense', 1200, 'lebensmittel', '2027-01-01']]);
  await go(page, '#/finanzen/monat');
  check('Eine Buchung: „1 Buchung im Januar 2027“', (await link()) === '1 Buchung im Januar 2027', await link());
  check('Nur Ausgaben: Einnahmen 0,00 € ohne Farbe, Ausgaben rot', JSON.stringify([await value(page, 'report-income'), await value(page, 'report-expense')]) === JSON.stringify([['0,00 €', ink.text], ['−12,00 €', ink.neg]]), JSON.stringify(await value(page, 'report-income')));
  await page.click('#view .btn-text:has-text("1 Buchung im Januar 2027")');
  await page.waitForSelector('.booking-row, .row', { timeout: 3000 });
  check('Der Link öffnet diese Buchung', clean(await page.textContent('#view')).includes('1 Buchung') && !clean(await page.textContent('#view')).includes('1 Buchungen'));
  await book(page, [['expense', 1300, 'lebensmittel', '2027-01-01']]);
  await go(page, '#/finanzen/monat');
  check('Zwei Buchungen: „Alle 2 Buchungen im Januar 2027“', (await link()) === 'Alle 2 Buchungen im Januar 2027', await link());

  // --- Andere Auswahl bleibt, ein offenes Formular auch ---
  const other = await open('2026-12-31T23:50:00+01:00');
  await book(other, DEC);
  await go(other, '#/finanzen/monat');
  await other.click('.nav-arrow >> nth=0');
  await other.waitForTimeout(80);
  check('Vor Mitternacht: November gewählt', (await heads(other))[0] === 'November 2026');
  await other.click('#fab');
  await other.waitForSelector('#amount');
  await other.fill('#amount', '12,34');
  await back(other, '2027-01-01T08:00:00+01:00');
  check('Offenes Formular: Eingabe bleibt stehen', (await other.inputValue('#amount')) === '12,34');
  await other.click('.sheet .round-btn >> nth=0');
  await other.click('dialog[open] .btn.danger');
  await other.waitForSelector('.sheet', { state: 'detached' });
  check('Selbst gewählter November bleibt', (await heads(other))[0] === 'November 2026', (await heads(other)).join(' | '));
  await other.click('#fab');
  await other.waitForSelector('#amount');
  check('Neue Buchung: Datum 1. Januar 2027', (await other.inputValue('.sheet input[type=date]')) === '2027-01-01');

  // --- Mit Dauerauftrag am 1. Januar: genau einmal gebucht ---
  const rent = await open('2026-12-31T23:50:00+01:00');
  await rent.evaluate(async () => { const r = await import('./js/recurring.js'); await r.saveRecurring({ type: 'expense', amountCents: 60000, categoryId: 'cat-wohnen', description: 'Miete', startDate: '2026-11-01', interval: 1, limit: null }); });
  const january = () => rent.evaluate(async () => (await import('./js/data.js')).state.bookings.filter((b) => b.date.startsWith('2027')).map((b) => `${b.date} ${b.description}`).join());
  await back(rent, '2027-01-01T00:05:00+01:00');
  check('Dauerauftrag: nach Mitternacht gebucht, Übersicht zeigt Januar', (await january()) === '2027-01-01 Miete' && (await heads(rent))[0] === 'Januar 2027' && (await value(rent, 'month-expense'))[0] === '−600,00 €', await january());
  await back(rent, '2027-01-01T09:00:00+01:00');
  await rent.reload();
  await rent.waitForSelector('.page-title');
  await rent.waitForTimeout(250);
  check('Dauerauftrag: auch nach erneutem Öffnen nur einmal', (await january()) === '2027-01-01 Miete', await january());

  check('Keine Fehler', errors.length === 0, errors.join(' | '));
  await browser.close();
  console.log(`\n${results.filter(Boolean).length}/${results.length} bestanden`);
  process.exit(results.every(Boolean) ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
