// Ende-zu-Ende-Test: Auf der Übersicht zählt nach einer Buchung nur der Saldo vom alten zum neuen Wert – je
// größer die Änderung, desto länger. Geprüft wird auch, wann sich nichts bewegen darf.
const { chromium, devices } = require('playwright');
const { APP } = require('./lib');

const DONE = 4400; // danach ist auch der größte Betrag fertig gezählt (höchstens 4 s)
const results = [];
const check = (name, ok, info = '') => { results.push([name, !!ok]); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${info ? ' – ' + info : ''}`); };
const cents = (s) => Number(s.replace('−', '-').replace(/[^\d-]/g, ''));

(async () => {
  const browser = await chromium.launch();
  const errors = [];

  /** Neue, eigene Umgebung mit Beispieldaten; opts z. B. { reducedMotion, viewport } */
  async function open(opts = {}) {
    const ctx = await browser.newContext({ ...devices['iPhone 13'], locale: 'de-DE', timezoneId: 'Europe/Berlin', ...opts });
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(String(e.stack || e)));
    await page.clock.setFixedTime(new Date('2026-12-15T10:00:00+01:00'));
    await page.goto(APP);
    await page.waitForSelector('.page-title');
    await page.evaluate(async () => {
      const d = await import('./js/data.js');
      await d.updateLocal({ installHintDismissed: true, lastBackupAt: new Date().toISOString() }, { silent: true });
      const add = (type, c, cat, date, desc) => d.saveBooking({ type, amountCents: c, categoryId: `cat-${cat}`, date, description: desc });
      await add('income', 100000, 'gehalt', '2026-12-01', 'Gehalt');
      await add('expense', 40000, 'wohnen', '2026-12-02', 'Miete');
      await add('expense', 5000, 'lebensmittel', '2026-11-20', 'Einkauf Nov');
    });
    await page.waitForTimeout(100);
    return page;
  }
  /** Ab jetzt bei jedem Bild die Beträge mitschreiben */
  const record = (page) => page.evaluate(() => {
    window.__log = [];
    const id = window.__rec = (window.__rec || 0) + 1;
    const read = () => {
      if (window.__rec !== id) return;
      const row = { t: performance.now(), sheet: !!document.querySelector('.sheet') };
      for (const k of ['month', 'year']) for (const x of ['income', 'expense', 'balance']) {
        const el = document.querySelector(`[data-k="${k}-${x}"]`);
        row[`${k}-${x}`] = el?.textContent ?? null;
        if (x === 'balance') row[`${k}-cls`] = el?.className;
      }
      window.__log.push(row);
      requestAnimationFrame(read);
    };
    requestAnimationFrame(read);
  });
  const log = async (page) => (await page.evaluate(() => window.__log)).filter((r) => !r.sheet && r['month-balance'] != null);
  const values = (l, k) => [...new Set(l.map((r) => cents(r[k])))];
  const moved = (l) => ['month', 'year'].some((k) => values(l, `${k}-balance`).length > 1);
  /** Dauer des Zählens: erstes bis letztes Bild mit einem Zwischenstand (ms) */
  const counting = (l, from, to, k = 'month') => l.filter((r) => ![from, to].includes(cents(r[`${k}-balance`])));
  const span = (rows) => (rows.length ? Math.round(rows.at(-1).t - rows[0].t) : 0);
  /** Buchung über das Formular eintragen; aufgezeichnet wird ab dem offenen Formular */
  async function book(page, { amount, cat, income = false, date = null }) {
    await page.click('#fab');
    await page.waitForSelector('#amount');
    await record(page);
    await page.click(`.segmented button.${income ? 'income' : 'expense'}`);
    await page.fill('#amount', amount);
    await page.click('#cat-picker-btn');
    await page.click(`.picker-option[data-id="cat-${cat}"]`);
    if (date) await page.fill('#date', date);
    await page.click('.sheet .round-btn.confirm');
    await page.waitForSelector('.sheet', { state: 'detached' });
  }
  const tab = (page, name) => page.click(`#tabs a[data-route="${name}"]`);

  // 1. Hauptfall: Ausgabe, danach Einnahme eintragen
  async function main() {
    const page = await open();
    const ms = await page.evaluate(async () => { const { countMs } = await import('./js/views/saldoMotion.js'); return [10, 100, 1000, -3500, 10000, -90700, 100000, 1000000].map(countMs); });
    check('Dauer nach Betrag: 0,10 € und 1 € 1 s, 10 € 2 s, 35 € 2,5 s, 100 € 3 s, 907 € fast 4 s, ab 1.000 € 4 s', JSON.stringify(ms) === '[1000,1000,2000,2544,3000,3958,4000,4000]', ms.join(' '));
    await page.reload();
    await page.waitForSelector('#ov-month');
    await record(page);
    await page.waitForTimeout(400);
    check('App öffnen: nichts bewegt sich', !moved(await log(page)));

    await book(page, { amount: '34,50', cat: 'lebensmittel' });
    await page.waitForTimeout(DONE);
    let l = await log(page);
    const bal = values(l, 'month-balance');
    check('Ausgabe: Saldo zählt vom alten zum neuen Wert', bal[0] === 60000 && bal.at(-1) === 56550 && bal.length > 30, `${bal.length} Zwischenstände, ${bal[0]} → ${bal.at(-1)}`);
    check('Ausgabe: zählt nur abwärts', bal.every((v, i) => !i || v < bal[i - 1]));
    check('Ausgabe: Jahr zählt ebenso', values(l, 'year-balance')[0] === 55000 && values(l, 'year-balance').at(-1) === 51550);
    check('Einnahmen und Ausgaben zählen nicht mit, sondern zeigen gleich den neuen Betrag', ['month', 'year'].every((k) => values(l, `${k}-income`).length === 1 && values(l, `${k}-expense`).length === 1) && values(l, 'month-expense')[0] === -43450, `${values(l, 'month-income')} / ${values(l, 'month-expense')}`);
    check('Keine Differenz neben „Saldo“', !(await page.$('.saldo-diff')) && (await page.$eval('#ov-month .stat.total', (e) => e.children.length)) === 2);
    const rows = counting(l, 60000, 56550);
    check('34,50 € zählen etwa 2,5 s', span(rows) > 2000 && span(rows) < 2700, `${span(rows)} ms`);
    // Weiches Ende: im letzten Viertel der Zeit ist fast alles gezählt, die Zahl läuft nur noch langsam aus
    const rest = (share) => (cents(rows.find((r) => r.t - rows[0].t >= span(rows) * share)['month-balance']) - 56550) / 3450;
    check('Weicher Auslauf: letztes Viertel bewegt weniger als 10 %', rest(0.75) > 0 && rest(0.75) < 0.1 && rest(0.5) > rest(0.75), `Rest nach 50 %: ${Math.round(rest(0.5) * 100)} %, nach 75 %: ${Math.round(rest(0.75) * 100)} %`);

    await book(page, { amount: '45', cat: 'gehalt', income: true });
    await page.waitForTimeout(DONE);
    l = await log(page);
    check('Einnahme: Saldo zählt aufwärts', values(l, 'month-balance').at(-1) === 61050 && values(l, 'month-balance').every((v, i, a) => !i || v > a[i - 1]));

    // Reiter wechseln und nur den Text ändern: keine Bewegung
    await tab(page, 'finanzen'); await page.waitForSelector('.view-switch');
    await record(page);
    await tab(page, 'uebersicht'); await page.waitForSelector('#ov-month'); await page.waitForTimeout(500);
    check('Reiter wechseln: nichts bewegt sich', !moved(await log(page)));
    await page.click('#ov-recent .row >> nth=0');
    await page.waitForSelector('#desc');
    await page.fill('#desc', 'Nur der Text');
    await record(page);
    await page.click('.sheet .round-btn.confirm');
    await page.waitForSelector('.sheet', { state: 'detached' });
    await page.waitForTimeout(500);
    check('Nur Beschreibung geändert: nichts bewegt sich', !moved(await log(page)));
  }

  // 2. Kleiner und großer Betrag: unterschiedlich lange; dabei wechselt der Saldo ins Minus und die Farbe
  async function amounts() {
    const page = await open();
    await book(page, { amount: '1', cat: 'lebensmittel' });
    await page.waitForTimeout(DONE);
    const small = span(counting(await log(page), 60000, 59900));
    await book(page, { amount: '2850,75', cat: 'urlaub' });
    await page.waitForTimeout(DONE);
    const l = await log(page);
    const big = span(counting(l, 59900, -225175));
    check('1 € zählt etwa 1 s, 2.850,75 € etwa 4 s', small > 700 && small < 1150 && big > 3500 && big < 4200, `${small} ms / ${big} ms`);
    check('Saldo wechselt ins Minus: Farbe passt in jedem Bild', values(l, 'month-balance').at(-1) === -225175
      && l.every((r) => { const v = cents(r['month-balance']); return !v || r['month-cls'].includes(v > 0 ? 'pos' : 'neg'); }));
  }

  // 3. Aus Finanzen, früherer Monat, Löschen
  async function others() {
    const page = await open();
    await tab(page, 'finanzen');
    await page.waitForSelector('.view-switch');
    await book(page, { amount: '10', cat: 'lebensmittel' });
    await book(page, { amount: '5,50', cat: 'kleidung' });
    await record(page);
    await tab(page, 'uebersicht');
    await page.waitForSelector('#ov-month');
    await page.waitForTimeout(DONE);
    let v = values(await log(page), 'month-balance');
    check('Zwei Buchungen unter Finanzen: zählen beim Wechsel zusammen', v[0] === 60000 && v.at(-1) === 58450 && v.length > 30, `${v[0]} → ${v.at(-1)}`);

    await book(page, { amount: '20', cat: 'lebensmittel', date: '2026-11-05' });
    await page.waitForTimeout(DONE);
    const l = await log(page);
    check('Früherer Monat: nur das Jahr zählt', values(l, 'month-balance').length === 1 && values(l, 'year-balance')[0] === 53450 && values(l, 'year-balance').at(-1) === 51450);

    await tab(page, 'finanzen');
    await page.click('[data-month="2026-12"] .row:has-text("Miete")');
    await page.waitForSelector('#amount');
    await page.click('.sheet button:has-text("Buchung löschen")');
    await page.click('dialog[open] .btn.danger');
    await page.waitForSelector('.sheet', { state: 'detached' });
    await record(page);
    await tab(page, 'uebersicht');
    await page.waitForSelector('#ov-month');
    await page.waitForTimeout(DONE);
    v = values(await log(page), 'month-balance');
    check('Ausgabe gelöscht: Saldo zählt aufwärts', v[0] === 58450 && v.at(-1) === 98450 && v.length > 30, `${v[0]} → ${v.at(-1)}`);
  }

  // 4. Nach unten gescrollt (Buchung aus „Zuletzt erfasst“ ändern): zählt erst, wenn der Saldo zu sehen ist
  async function scrolled() {
    const page = await open({ viewport: { width: 390, height: 560 } });
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.click('#ov-recent .row:has-text("Miete")');
    await page.waitForSelector('#amount');
    await page.fill('#amount', '390');
    await page.click('.sheet .round-btn.confirm');
    await page.waitForSelector('.sheet', { state: 'detached' });
    await page.waitForTimeout(DONE);
    await record(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(DONE);
    const v = values(await log(page), 'month-balance');
    check('Kasten nicht im Bild: zählt erst nach dem Hochscrollen', v[0] === 60000 && v.at(-1) === 61000 && v.length > 30, `${v[0]} → ${v.at(-1)}`);
  }

  // 5. „Bewegung reduzieren“ und automatisch gebuchte Daueraufträge
  async function calm() {
    const page = await open({ reducedMotion: 'reduce' });
    await book(page, { amount: '34,50', cat: 'lebensmittel' });
    await page.waitForTimeout(600);
    const v = values(await log(page), 'month-balance');
    check('„Bewegung reduzieren“: gleich der neue Saldo', v.every((x) => [60000, 56550].includes(x)) && v.at(-1) === 56550, v.join(' → '));

    const page2 = await open();
    await page2.evaluate(async () => {
      const r = await import('./js/recurring.js');
      await r.saveRecurring({ type: 'expense', amountCents: 2000, categoryId: 'cat-abos', description: 'Abo', startDate: '2026-12-16', interval: 1, limit: null });
    });
    await record(page2);
    await page2.clock.setFixedTime(new Date('2026-12-16T10:00:00+01:00'));
    const booked = await page2.evaluate(async () => (await (await import('./js/recurring.js')).runRecurring()).length);
    await page2.waitForTimeout(500);
    const v2 = values(await log(page2), 'month-balance');
    check('Dauerauftrag bucht von selbst: Betrag stimmt, nichts zählt', booked === 1 && v2.at(-1) === 58000 && v2.length <= 2, v2.join(' → '));
  }

  await Promise.all([main(), amounts(), others(), scrolled(), calm()]);
  check('Keine Fehler in der Konsole', errors.length === 0, errors.join(' | '));
  await browser.close();
  const failed = results.filter(([, ok]) => !ok);
  console.log(`\n${results.length - failed.length}/${results.length} OK`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
