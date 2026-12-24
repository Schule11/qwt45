// Ende-zu-Ende-Test 1.18.0: Auf der Übersicht zählen die Beträge nach einer Buchung vom alten zum neuen Wert,
// neben „Saldo“ steht kurz die Differenz. Geprüft wird auch, wann sich nichts bewegen darf.
const { chromium, devices } = require('playwright');
const path = require('path');
const { APP, OUT } = require('./lib');

// Passend zu COUNT_MS und DIFF_MS in js/views/saldoMotion.js
const COUNTED = 3700;  // danach ist fertig gezählt
const GONE = 10700;    // danach ist auch die Differenz wieder weg
const results = [];
const check = (name, ok, info = '') => { results.push([name, !!ok]); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${info ? ' – ' + info : ''}`); };
const cents = (s) => Number(s.replace('−', '-').replace(/[^\d-]/g, ''));

(async () => {
  const browser = await chromium.launch();
  const errors = [];

  /** Neue, eigene Umgebung mit Beispieldaten; opts z. B. { reducedMotion, viewport } */
  async function open(opts = {}, seed = {}) {
    const ctx = await browser.newContext({ ...devices['iPhone 13'], locale: 'de-DE', timezoneId: 'Europe/Berlin', ...opts });
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(String(e.stack || e)));
    await page.clock.setFixedTime(new Date('2026-12-15T10:00:00+01:00'));
    await page.goto(APP);
    await page.waitForSelector('.page-title');
    await page.evaluate(async ({ income = 100000 }) => {
      const d = await import('./js/data.js');
      await d.updateLocal({ installHintDismissed: true, lastBackupAt: new Date().toISOString() }, { silent: true });
      const add = (type, c, cat, date, desc) => d.saveBooking({ type, amountCents: c, categoryId: `cat-${cat}`, date, description: desc });
      await add('income', income, 'gehalt', '2026-12-01', 'Gehalt');
      await add('expense', 40000, 'wohnen', '2026-12-02', 'Miete');
      await add('expense', 5000, 'lebensmittel', '2026-11-20', 'Einkauf Nov');
    }, seed);
    await page.waitForTimeout(100);
    return page;
  }
  /** Ab jetzt bei jedem Bild Beträge und Differenz mitschreiben */
  const record = (page) => page.evaluate(() => {
    window.__log = [];
    const id = window.__rec = (window.__rec || 0) + 1;
    const read = () => {
      if (window.__rec !== id) return;
      const row = { t: performance.now(), sheet: !!document.querySelector('.sheet') };
      for (const k of ['month', 'year']) {
        for (const x of ['income', 'expense', 'balance']) row[`${k}-${x}`] = document.querySelector(`[data-k="${k}-${x}"]`)?.textContent ?? null;
        const diff = document.querySelector(`#ov-${k} .saldo-diff`);
        row[`${k}-diff`] = diff ? diff.textContent.replace(/\u00a0/g, ' ') : null;
        row[`${k}-cls`] = diff ? diff.className : null;
      }
      window.__log.push(row);
      requestAnimationFrame(read);
    };
    requestAnimationFrame(read);
  });
  const log = async (page) => (await page.evaluate(() => window.__log)).filter((r) => !r.sheet && r['month-balance'] != null);
  const values = (l, k) => [...new Set(l.map((r) => cents(r[k])))];
  const diffs = (l, k) => [...new Set(l.map((r) => r[`${k}-diff`]).filter(Boolean))];
  const moved = (l) => ['month', 'year'].some((k) => diffs(l, k).length || values(l, `${k}-balance`).length > 1);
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
    await page.reload();
    await page.waitForSelector('#ov-month');
    await record(page);
    await page.waitForTimeout(400);
    check('App öffnen: nichts bewegt sich', !moved(await log(page)));

    await book(page, { amount: '34,50', cat: 'lebensmittel' });
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(OUT, 'saldo-ausgabe.png') });
    await page.waitForTimeout(GONE - 800);
    let l = await log(page);
    const bal = values(l, 'month-balance');
    check('Ausgabe: Saldo zählt vom alten zum neuen Wert', bal[0] === 60000 && bal.at(-1) === 56550 && bal.length > 8, `${bal.length} Zwischenstände, ${bal[0]} → ${bal.at(-1)}`);
    check('Ausgabe: zählt nur abwärts', bal.every((v, i) => !i || v < bal[i - 1]));
    check('Ausgabe: Zeile „Ausgaben“ zählt mit, „Einnahmen“ steht', values(l, 'month-expense').length > 8 && values(l, 'month-income').length === 1);
    check('Ausgabe: Zeilen und Saldo passen in jedem Bild zusammen', l.every((r) => Math.abs(cents(r['month-income']) + cents(r['month-expense']) - cents(r['month-balance'])) <= 1));
    check('Ausgabe: Jahr zählt ebenso', values(l, 'year-balance')[0] === 55000 && values(l, 'year-balance').at(-1) === 51550);
    check('Ausgabe: „▼ −34,50 €“ in Rot (Monat und Jahr)', ['month', 'year'].every((k) => diffs(l, k).join() === '▼ −34,50 €') && l.some((r) => /\bneg\b/.test(r['month-cls'] || '')), diffs(l, 'month').join());
    const span = (rows) => rows.at(-1).t - rows[0].t;
    const counting = l.filter((r) => ![60000, 56550].includes(cents(r['month-balance'])));
    const shown = l.filter((r) => r['month-diff']);
    check('Dauer: Zählen etwa 3,2 s, Differenz etwa 10 s', span(counting) > 2600 && span(counting) < 3600 && span(shown) > 9500 && span(shown) < 10600, `${Math.round(span(counting))} ms / ${Math.round(span(shown))} ms`);
    // Weiches Ende: im letzten Viertel der Zeit ist fast alles gezählt, die Zahl läuft nur noch langsam aus
    const at = (share) => counting.find((r) => r.t - counting[0].t >= span(counting) * share);
    const rest = (r) => (cents(r['month-balance']) - 56550) / 3450;
    check('Weicher Auslauf: letztes Viertel bewegt weniger als 10 %', rest(at(0.75)) > 0 && rest(at(0.75)) < 0.1 && rest(at(0.5)) > rest(at(0.75)), `Rest nach 50 %: ${Math.round(rest(at(0.5)) * 100)} %, nach 75 %: ${Math.round(rest(at(0.75)) * 100)} %`);
    check('Differenz ist danach wieder weg', l.at(-1)['month-diff'] === null && !(await page.$('.saldo-diff')));

    await book(page, { amount: '45', cat: 'gehalt', income: true });
    await page.waitForTimeout(COUNTED);
    l = await log(page);
    check('Einnahme: „▲ +45,00 €“ in Grün, Saldo steigt', diffs(l, 'month').join() === '▲ +45,00 €' && l.some((r) => /\bpos\b/.test(r['month-cls'] || '')) && values(l, 'month-balance').at(-1) === 61050, diffs(l, 'month').join());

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

  // 2. Aus Finanzen, früherer Monat, Löschen
  async function others() {
    const page = await open();
    await tab(page, 'finanzen');
    await page.waitForSelector('.view-switch');
    await book(page, { amount: '10', cat: 'lebensmittel' });
    await book(page, { amount: '5,50', cat: 'kleidung' });
    await record(page);
    await tab(page, 'uebersicht');
    await page.waitForSelector('#ov-month');
    await page.waitForTimeout(COUNTED);
    let l = await log(page);
    check('Zwei Buchungen unter Finanzen: beim Wechsel zusammen „▼ −15,50 €“', diffs(l, 'month').join() === '▼ −15,50 €' && values(l, 'month-balance').at(-1) === 58450, diffs(l, 'month').join());

    await book(page, { amount: '20', cat: 'lebensmittel', date: '2026-11-05' });
    await page.waitForTimeout(COUNTED);
    l = await log(page);
    check('Früherer Monat: nur das Jahr bewegt sich', diffs(l, 'month').length === 0 && values(l, 'month-balance').length === 1 && diffs(l, 'year').join() === '▼ −20,00 €', diffs(l, 'year').join());

    await tab(page, 'finanzen');
    await page.click('[data-month="2026-12"] .row:has-text("Miete")');
    await page.waitForSelector('#amount');
    await page.click('.sheet button:has-text("Buchung löschen")');
    await page.click('dialog[open] .btn.danger');
    await page.waitForSelector('.sheet', { state: 'detached' });
    await record(page);
    await tab(page, 'uebersicht');
    await page.waitForSelector('#ov-month');
    await page.waitForTimeout(COUNTED);
    l = await log(page);
    check('Ausgabe gelöscht: „▲ +400,00 €“', diffs(l, 'month').join() === '▲ +400,00 €' && values(l, 'month-balance').at(-1) === 98450, diffs(l, 'month').join());
  }

  // 3. Nach unten gescrollt (Buchung aus „Zuletzt erfasst“ ändern): zählt erst, wenn der Kasten zu sehen ist
  async function scrolled() {
    const page = await open({ viewport: { width: 390, height: 560 } });
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.click('#ov-recent .row:has-text("Miete")');
    await page.waitForSelector('#amount');
    await page.fill('#amount', '390');
    await page.click('.sheet .round-btn.confirm');
    await page.waitForSelector('.sheet', { state: 'detached' });
    await page.waitForTimeout(COUNTED);
    const hiddenDiff = await page.$$eval('#ov-month .saldo-diff', (e) => e.length);
    await record(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(COUNTED);
    const l = await log(page);
    check('Kasten nicht im Bild: zählt erst nach dem Hochscrollen', hiddenDiff === 0 && diffs(l, 'month').join() === '▲ +10,00 €' && values(l, 'month-balance')[0] === 60000 && values(l, 'month-balance').at(-1) === 61000, `${hiddenDiff} / ${diffs(l, 'month')}`);
  }

  // 4. „Bewegung reduzieren“ und automatisch gebuchte Daueraufträge
  async function calm() {
    const page = await open({ reducedMotion: 'reduce' });
    await book(page, { amount: '34,50', cat: 'lebensmittel' });
    await page.waitForTimeout(600);
    const l = await log(page);
    check('„Bewegung reduzieren“: kein Zählen, nur die Differenz', values(l, 'month-balance').every((v) => [60000, 56550].includes(v)) && values(l, 'month-balance').at(-1) === 56550 && diffs(l, 'month').join() === '▼ −34,50 €', values(l, 'month-balance').join(' → '));

    const page2 = await open();
    await page2.evaluate(async () => {
      const r = await import('./js/recurring.js');
      await r.saveRecurring({ type: 'expense', amountCents: 2000, categoryId: 'cat-abos', description: 'Abo', startDate: '2026-12-16', interval: 1, limit: null });
    });
    await record(page2);
    await page2.clock.setFixedTime(new Date('2026-12-16T10:00:00+01:00'));
    const booked = await page2.evaluate(async () => (await (await import('./js/recurring.js')).runRecurring()).length);
    await page2.waitForTimeout(500);
    const l2 = await log(page2);
    check('Dauerauftrag bucht von selbst: Betrag stimmt, nichts zählt', booked === 1 && values(l2, 'month-balance').at(-1) === 58000 && values(l2, 'month-balance').length <= 2 && !diffs(l2, 'month').length, values(l2, 'month-balance').join(' → '));
  }

  // 5. Große Beträge: nichts ragt über den Rand, auch auf dem kleinsten iPhone
  async function wide() {
    await Promise.all([390, 320].map(async (width) => {
      const page = await open({ viewport: { width, height: 844 } }, { income: 3436990 });
      await book(page, { amount: '2850,75', cat: 'gehalt', income: true });
      await page.waitForTimeout(400);
      const r = await page.evaluate(() => ['month', 'year'].map((k) => {
        const row = document.querySelector(`#ov-${k} .stat.total`);
        return { text: row.querySelector('.saldo-diff').textContent.replace(/\u00a0/g, ' '), over: row.scrollWidth - row.clientWidth, h: Math.round(row.getBoundingClientRect().height), label: !row.querySelector('.stat-label').hidden };
      }));
      await page.screenshot({ path: path.join(OUT, `saldo-gross-${width}.png`) });
      await page.waitForTimeout(GONE);
      const after = await page.$eval('#ov-month .stat.total', (e) => Math.round(e.getBoundingClientRect().height));
      check(`${width} px, große Beträge: „Saldo“ steht danach wieder da`, await page.$eval('#ov-month .stat.total .stat-label', (e) => !e.hidden && e.getBoundingClientRect().width > 20));
      check(`${width} px, große Beträge: Differenz passt, Zeile bleibt gleich hoch`, r.every((x) => x.over <= 0 && (width >= 390 ? x.text === '▲ +2.850,75 €' : x.text.startsWith('▲')) && Math.abs(x.h - after) <= 1), JSON.stringify([...r, after]));
    }));
  }

  await Promise.all([main(), others(), scrolled(), calm(), wide()]);
  check('Keine Fehler in der Konsole', errors.length === 0, errors.join(' | '));
  await browser.close();
  const failed = results.filter(([, ok]) => !ok);
  console.log(`\n${results.length - failed.length}/${results.length} OK`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
