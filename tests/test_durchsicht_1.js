// Ende-zu-Ende-Test der Verbesserungen aus der Durchsicht (Version 1.16.0):
// 1/5 Stunden: Jahr des letzten Monats, ‹ › · 2 Änderungen seit dem Backup · 3 Texte · 4 Saldo-Farben
// 9 Formular-Reihenfolge · 13 ganze Euro im Jahr · 14 kurzes Datum · 16 ohne „unbegrenzt“ · 20 Suche in einem Kasten
const { chromium, devices } = require('playwright');
const path = require('path');
const fs = require('fs');

const { APP, BASE, ROOT, OUT, CALM } = require('./lib');
const SHOTS = OUT;
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const check = (name, ok, info = '') => { results.push([name, !!ok]); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${info ? ' – ' + info : ''}`); };
const clean = (s) => (s || '').replace(/[  ]/g, ' ').replace(/\s+/g, ' ').trim();

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'], ...CALM, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e.stack || e)));
  await page.clock.setFixedTime(new Date('2026-12-15T10:00:00+01:00'));
  await page.goto(APP);
  await page.waitForSelector('.page-title');

  // Daten: Buchungen Dez/Nov 2026 und Dez 2025, Überstunden 2025-11 bis 2026-11, ein begrenzter Dauerauftrag
  await page.evaluate(async () => {
    const d = await import('./js/data.js');
    const r = await import('./js/recurring.js');
    await d.updateLocal({ installHintDismissed: true }, { silent: true });
    const add = (type, cents, cat, desc, date) => d.saveBooking({ type, amountCents: cents, categoryId: `cat-${cat}`, description: desc, date });
    await add('income', 285000, 'gehalt', 'Gehalt', '2026-11-28');
    await add('expense', 4999, 'lebensmittel', 'Rewe', '2026-11-12');
    await add('expense', 1599, 'lebensmittel', 'Rewe', '2026-12-02');
    await add('expense', 2500, 'lebensmittel', 'Rewe', '2026-12-09');
    await add('expense', 1234567, 'mobilitaet', 'Auto', '2026-04-06');
    await add('expense', 3000, 'kleidung', 'Schal', '2025-12-20');
    for (let m = 1; m <= 12; m += 1) await add('expense', 95000, 'wohnen', 'Miete', `2026-${String(m).padStart(2, '0')}-01`);
    for (const ym of ['2025-11', '2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11']) {
      await d.saveHours(ym, { workedSec: 165 * 3600, paidSec: 160 * 3600 });
    }
    await r.saveRecurring({ type: 'expense', amountCents: 1399, categoryId: 'cat-abos', description: 'Streaming', startDate: '2027-01-03', interval: 1, limit: 3 });
    await r.saveRecurring({ type: 'expense', amountCents: 2999, categoryId: 'cat-telefon', description: 'Handy', startDate: '2027-01-15', interval: 1, limit: null });
  });
  const go = async (hash, title) => {
    await page.evaluate((h) => { location.hash = h; }, hash);
    if (title) await page.waitForFunction((t) => document.querySelector('.page-title')?.textContent === t, title);
    await page.waitForTimeout(200);
  };

  // ---------- 4. Saldo-Farben ----------
  await go('#/uebersicht', 'Übersicht');
  const income = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--income').trim());
  // Farbe passt zum Vorzeichen (+ grün, − rot)
  const ov = await page.evaluate(() => ['month', 'year'].map((k) => {
    const e = document.querySelector(`[data-k="${k}-balance"]`);
    return [e.textContent.trim()[0], e.className];
  }));
  const signOk = ([sign, cls]) => (sign === '+' && cls.includes('pos')) || (sign === '−' && cls.includes('neg'));
  check('Übersicht: Saldo Monat und Jahr grün/rot nach Vorzeichen', ov.every(signOk), JSON.stringify(ov));
  await go('#/finanzen/buchungen', 'Finanzen');
  await page.waitForSelector('section[data-month="2026-11"]');
  const nov = await page.$eval('section[data-month="2026-11"] .month-saldo', (e) => e.className);
  const novColor = await page.$eval('section[data-month="2026-11"] .month-saldo', (e) => getComputedStyle(e).color);
  const incomeColor = await page.evaluate(() => { const x = document.createElement('span'); x.className = 'pos'; document.body.append(x); const c = getComputedStyle(x).color; x.remove(); return c; });
  check('Buchungen: positiver Monatssaldo hat die Einnahmen-Farbe', novColor === incomeColor, `${novColor} / ${incomeColor}`);
  const dec = await page.$eval('section[data-month="2026-12"] .month-saldo', (e) => e.className);
  check('Buchungen: positiver Monatssaldo grün', nov.includes('pos') && !nov.includes('muted'), nov);
  check('Buchungen: negativer Monatssaldo rot', dec.includes('neg'), dec);

  // ---------- 14. Kurzes Datum ----------
  const sub = clean(await page.textContent('section[data-month="2026-12"] .row .row-sub'));
  check('Buchung: kurzes Datum mit Wochentag', /^Mi\., 09\.12\. · Lebensmittel$/.test(sub), sub);

  // ---------- 20. Suche in einem Kasten ----------
  await page.fill('.field-search', 'rewe');
  await page.waitForTimeout(200);
  const res = await page.evaluate(() => {
    const card = document.querySelector('#search-results');
    return {
      cards: document.querySelectorAll('#view section.card').length,
      title: card?.querySelector('.ov-title')?.textContent,
      sum: card?.querySelector('[data-k="results-sum"]')?.textContent,
      seps: [...card.querySelectorAll('.month-sep')].map((s) => [s.dataset.month, s.querySelector('.num')?.textContent || null]),
      rows: card.querySelectorAll('.row').length,
      lineAfterSep: getComputedStyle(card.querySelector('.month-sep + .row')).backgroundImage,
    };
  });
  check('Suche: ein Kasten', res.cards === 1, String(res.cards));
  check('Suche: Überschrift mit Anzahl und Summe', res.title === '3 Buchungen' && clean(res.sum) === '−90,98 €', `${res.title} ${clean(res.sum)}`);
  check('Suche: Monate als Zwischenzeilen, Summe nur bei mehreren Treffern',
    JSON.stringify(res.seps.map(([m, s]) => [m, s && clean(s)])) === '[["2026-12","−40,99 €"],["2026-11",null]]', JSON.stringify(res.seps));
  check('Suche: alle Treffer', res.rows === 3, String(res.rows));
  check('Suche: kein Strich direkt unter der Zwischenzeile', res.lineAfterSep === 'none', res.lineAfterSep);
  await page.screenshot({ path: path.join(SHOTS, '116-suche.png') });
  await page.fill('.field-search', '');
  await page.waitForTimeout(150);
  check('Suche geleert: wieder Monatskästen', (await page.$$('#view section[data-month]')).length >= 2 && !(await page.$('#search-results')));

  // ---------- 13. Ganze Euro im Jahr ----------
  await go('#/finanzen/jahr', 'Finanzen');
  await page.waitForSelector('.expense-card .report-amt');
  const amts = await page.$$eval('.expense-card .report-amt', (els) => els.map((e) => e.textContent.replace(/ /g, ' ')));
  check('Jahr: Kategorien in ganzen Euro', amts.every((t) => /^−[\d.]+ €$/.test(t)) && amts.includes('−12.346 €'), amts.join(' | '));
  const nameLines = await page.$$eval('.expense-card .report-name', (els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
  check('Jahr: Kategorienamen einzeilig', nameLines.every((hgt) => hgt < 30), nameLines.join(','));
  const avg = await page.$eval('[data-k="report-avg"]', (e) => e.className);
  check('Jahr: Ø farbig wie der Saldo', /\b(pos|neg)\b/.test(avg), avg);
  await go('#/finanzen/monat', 'Finanzen');
  await page.waitForSelector('.expense-card .report-amt');
  const mAmt = await page.$eval('.expense-card .report-amt', (e) => e.textContent);
  // Seit 1.17.2 auch im Monat in ganzen Euro (wie im Jahr und in der Ring-Mitte)
  check('Monat: Kategorien in ganzen Euro', /^−[\d.]+\u00a0?\s?€$/.test(mAmt.replace(/\u00a0/g, ' ')) && !/,\d\d/.test(mAmt), mAmt);

  // ---------- 16. Daueraufträge ohne „unbegrenzt“ ----------
  await go('#/finanzen/buchungen', 'Finanzen');
  await page.click('#rec-open');
  await page.waitForSelector('#rec-active .row');
  await page.waitForTimeout(300);
  const recTexts = await page.$$eval('#rec-active .row', (els) => els.map((e) => e.textContent.replace(/ /g, ' ')));
  check('Daueraufträge: kein „unbegrenzt“', recTexts.every((t) => !t.includes('unbegrenzt')), recTexts.join(' | '));
  check('Daueraufträge: begrenzter zeigt „noch 3 Zahlungen“', recTexts.some((t) => t.includes('Streaming') && t.includes('noch 3 Zahlungen')));
  await page.click('.sheet .sheet-bar .round-btn:first-child');
  await page.waitForSelector('.sheet', { state: 'detached' });

  // ---------- 9. Reihenfolge im Formular ----------
  await page.evaluate(() => document.getElementById('fab').click());
  await page.waitForSelector('#amount');
  const order = await page.evaluate(() => {
    const ids = ['amount', 'cat-picker', 'desc', 'date', 'repeat'];
    const els = ids.map((id) => document.getElementById(id));
    return els.every((e, i) => i === 0 || (els[i - 1].compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING));
  });
  check('Formular: Betrag, Kategorie, Beschreibung, Datum, dann Dauerauftrag', order);
  await page.click('label[for="repeat"]');
  await page.waitForTimeout(200);
  const recOrder = await page.evaluate(() => {
    const date = document.getElementById('date');
    const summary = document.querySelector('.repeat-summary');
    return !!(date.compareDocumentPosition(summary) & Node.DOCUMENT_POSITION_FOLLOWING)
      && document.querySelector('label[for="date"]').textContent === 'Erste Zahlung am';
  });
  check('Dauerauftrag: Datum steht vor der Zusammenfassung', recOrder);
  await page.click('.sheet .sheet-bar .round-btn:first-child');
  await page.waitForTimeout(200);
  if (await page.$('dialog[open] .btn.danger')) await page.click('dialog[open] .btn.danger');
  await page.waitForSelector('.sheet', { state: 'detached' });

  // ---------- 3. Texte ----------
  await go('#/stunden', 'Stunden');
  const explain = await page.$$eval('.explain p', (els) => els.map((e) => e.textContent).join('|'));
  check('Text: Erklärung kurz, mit Formel und Übertrag', explain.includes('Überstunden = gearbeitet − ausbezahlt|Stand = Übertrag + Überstunden − AZK|') && explain.includes('in den Einstellungen als Übertrag') && explain.length < 420, `${explain.length} Zeichen`);
  await go('#/einstellungen', 'Einstellungen');
  await page.click('#nav-cat-expense');
  await page.waitForSelector('.sheet .cat-row');
  // Seit 1.17 steht der Hinweis im Modus „Sortieren“ (dort, wo man die Reihenfolge ändert)
  await page.click('#cat-sort');
  check('Text: zuletzt benutzte „ganz oben“', (await page.textContent('.sheet')).includes('die zuletzt benutzten stehen dort ganz oben'));
  await page.click('#cat-sort');
  // Kategorie „Kleidung“ (1 Buchung) löschen → „1 Buchung verschoben“
  await page.click('.sheet .cat-main:has-text("Kleidung")');
  await page.waitForSelector('#cat-name');
  await page.click('.sheet button:has-text("Kategorie löschen")');
  await page.waitForSelector('dialog[open]');
  await page.click('dialog[open] .btn.danger');
  await page.waitForSelector('.toast');
  const toastText = clean(await page.textContent('.toast'));
  check('Text: „1 Buchung verschoben“ (Einzahl)', toastText === 'Gelöscht – 1 Buchung verschoben', toastText);
  while (await page.$('.sheet')) {
    const sheets = await page.$$('.sheet');
    await (await sheets[sheets.length - 1].$('.sheet-bar .round-btn:first-child')).click();
    await page.waitForTimeout(300);
  }

  // ---------- 2. Änderungen seit dem Backup ----------
  await go('#/einstellungen', 'Einstellungen');
  check('Ohne Backup: keine Zeile „Seitdem“', !(await page.$('#backup-changes')));
  // Backup „jetzt“ gemacht, dann: 1 neu, 1 geändert, 1 gelöscht
  await page.evaluate(async () => {
    const d = await import('./js/data.js');
    await d.updateLocal({ lastBackupAt: new Date().toISOString(), bookingsAtLastBackup: d.state.bookings.length, hoursAtLastBackup: d.state.hours.length }, { silent: true });
  });
  await page.clock.setFixedTime(new Date('2026-12-15T10:05:00+01:00'));
  await go('#/uebersicht', 'Übersicht');
  await go('#/einstellungen', 'Einstellungen');
  const changesText = () => page.$eval('#backup-changes', (e) => [...e.children].map((c) => c.textContent.replace(/\u00a0/g, ' ')).join(' | '));
  check('Nach dem Backup: „keine Änderungen“', (await changesText()) === 'Seitdem | keine Änderungen', await changesText());
  await page.evaluate(async () => {
    const d = await import('./js/data.js');
    const old = d.state.bookings.filter((b) => b.description === 'Rewe');
    await d.saveBooking({ type: 'expense', amountCents: 500, categoryId: 'cat-lebensmittel', description: 'Bäcker', date: '2026-12-15' });
    await d.saveBooking({ ...old[0], amountCents: 1700 });
    await d.deleteBooking(old[1].id);
  });
  await page.waitForTimeout(200);
  const ch = await changesText();
  check('Zählt neu, geändert und gelöscht', ch === 'Seitdem | 1 neu, 1 geändert, 1 gelöscht', ch);
  // Dauerauftrag bucht von selbst: nur die Buchung zählt, nicht der Auftrag selbst
  await page.evaluate(async () => {
    const d = await import('./js/data.js');
    await d.updateLocal({ lastBackupAt: new Date().toISOString(), bookingsAtLastBackup: d.state.bookings.length }, { silent: true });
  });
  await page.clock.setFixedTime(new Date('2027-01-04T09:00:00+01:00'));
  const auto = await page.evaluate(async () => {
    const r = await import('./js/recurring.js');
    const n = await import('./js/notices.js');
    const created = await r.runRecurring({ silent: true });
    return { created: created.length, changes: n.changesSinceBackup() };
  });
  check('Automatisch gebucht: 1 neu, Auftrag zählt nicht extra',
    auto.created === 1 && auto.changes.added === 1 && auto.changes.changed === 0 && auto.changes.removed === 0, JSON.stringify(auto));
  // Dauerauftrag löschen → zählt als gelöscht; Kategorie umbenennen → geändert
  const more = await page.evaluate(async () => {
    const d = await import('./js/data.js');
    const r = await import('./js/recurring.js');
    const n = await import('./js/notices.js');
    const rec = d.state.recurring.find((x) => x.description === 'Handy');
    await r.deleteRecurring(rec.id);
    await d.saveCategory({ ...d.categoryById('cat-abos'), name: 'Abos' });
    return n.changesSinceBackup();
  });
  check('Gelöschter Dauerauftrag und geänderte Kategorie zählen', more.removed === 1 && more.changed === 1 && more.added === 1, JSON.stringify(more));
  // Backup-Erinnerung bemerkt das (auch wenn sich nur Daueraufträge/Kategorien geändert haben)
  const due = await page.evaluate(async () => {
    const d = await import('./js/data.js');
    const n = await import('./js/notices.js');
    const last = new Date(Date.now() - 40 * 864e5).toISOString();
    await d.updateLocal({ lastBackupAt: last, bookingsAtLastBackup: d.state.bookings.length, hoursAtLastBackup: d.state.hours.length, backupSnoozeUntil: null }, { silent: true });
    const r = await import('./js/recurring.js');
    const rec = d.state.recurring.find((x) => x.description === 'Streaming');
    // alle Einträge „vor“ dem Backup ansiedeln, dann nur einen Dauerauftrag ändern
    for (const list of [d.state.bookings, d.state.hours, d.state.categories]) for (const x of list) { x.createdAt = last; x.updatedAt = last; }
    for (const x of d.state.recurring) { x.createdAt = last; x.updatedAt = last; }
    await r.endRecurring(rec.id);
    d.state.settings.updatedAt = last;
    d.state.tombstones = [];
    return { due: !!n.backupDue(), changes: n.changesSinceBackup() };
  });
  check('Backup-Erinnerung: geänderter Dauerauftrag reicht', due.due && due.changes.changed === 1 && due.changes.added === 0, JSON.stringify(due));

  // ---------- 1/5. Stunden im Januar: Vorjahr, blättern mit ‹ › ----------
  await page.reload();
  await page.waitForSelector('.page-title');
  await go('#/stunden', 'Stunden');
  await page.waitForSelector('#hours-year-card .period-label');
  const jan = await page.evaluate(() => ({
    year: document.querySelector('#hours-year-card .period-label').dataset.value,
    select: !!document.querySelector('#hours-year-card select'),
    label: [...document.querySelectorAll('#hours-year-card .stat-label')].pop().textContent,
    rows: document.querySelectorAll('#hours-list .hours-row').length,
    chart: !!document.querySelector('#view .chart'),
    next: document.querySelector('#hours-year-card .nav-arrow[aria-label="Nächstes Jahr"]').disabled,
  }));
  check('Januar: zeigt 2026 (Jahr des letzten Monats)', jan.year === '2026' && jan.rows === 11 && jan.chart, JSON.stringify(jan));
  check('Januar: „Stand bisher“ fürs Vorjahr', jan.label === 'Stand bisher', jan.label);
  check('Jahr: Pfeile statt Klappliste', !jan.select && jan.next === false, JSON.stringify(jan));
  await page.screenshot({ path: path.join(SHOTS, '116-stunden-januar.png') });
  await page.click('#hours-year-card .nav-arrow[aria-label="Nächstes Jahr"]');
  await page.waitForFunction(() => document.querySelector('#hours-year-card .period-label')?.dataset.value === '2027');
  check('› blättert ins leere neue Jahr', (await page.textContent('#view')).includes('Keine Monate in 2027')
    && await page.$eval('#hours-year-card .nav-arrow[aria-label="Nächstes Jahr"]', (b) => b.disabled));
  await page.click('#hours-year-card .nav-arrow[aria-label="Vorheriges Jahr"]');
  await page.click('#hours-year-card .nav-arrow[aria-label="Vorheriges Jahr"]');
  await page.waitForFunction(() => document.querySelector('#hours-year-card .period-label')?.dataset.value === '2025');
  const y25 = await page.evaluate(() => ({
    label: [...document.querySelectorAll('#hours-year-card .stat-label')].pop().textContent,
    prev: document.querySelector('#hours-year-card .nav-arrow[aria-label="Vorheriges Jahr"]').disabled,
  }));
  check('2025: „Stand Ende 2025“, erstes Jahr', y25.label === 'Stand Ende 2025' && y25.prev, JSON.stringify(y25));
  // Nach dem Neuladen und mit erfasstem Januar 2027: das neue Jahr
  await page.evaluate(async () => {
    const d = await import('./js/data.js');
    await d.saveHours('2027-01', { workedSec: 160 * 3600, paidSec: 160 * 3600 });
  });
  await page.reload();
  await page.waitForSelector('.page-title');
  await go('#/stunden', 'Stunden');
  await page.waitForSelector('#hours-year-card .period-label');
  check('Januar 2027 erfasst: zeigt 2027', (await page.$eval('#hours-year-card .period-label', (e) => e.dataset.value)) === '2027');

  // ---------- 14. „Zuletzt erfasst“: Jahr nur bei anderem Jahr ----------
  await go('#/uebersicht', 'Übersicht');
  const recentSubs = await page.$$eval('#ov-recent .row .row-sub', (els) => els.map((e) => e.textContent.replace(/ /g, ' ')));
  check('Zuletzt erfasst: Buchung aus 2026 mit Jahr (heute 2027)', recentSubs.some((t) => /\d{2}\.\d{2}\.2026/.test(t)), recentSubs.join(' | '));

  check('Keine Fehler in der Konsole', errors.length === 0, errors.join(' | '));
  await browser.close();
  const failed = results.filter(([, ok]) => !ok);
  console.log(`\n${results.length - failed.length}/${results.length} OK`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
