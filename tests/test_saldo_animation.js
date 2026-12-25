// Ende-zu-Ende-Test: Auf der Übersicht rollen nach einer Buchung nur die Ziffern des Saldos zum neuen Wert –
// je größer die Änderung, desto länger. Geprüft wird auch, wann sich nichts bewegen darf.
const { chromium, devices } = require('playwright');
const path = require('path');
const { APP, OUT } = require('./lib');

const DONE = 4400; // danach ist auch der größte Betrag fertig gerollt (höchstens 4 s)
const results = [];
const check = (name, ok, info = '') => { results.push([name, !!ok]); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${info ? ' – ' + info : ''}`); };
const cents = (s) => Number(s.replace('−', '-').replace(/[^\d-]/g, ''));

(async () => {
  const browser = await chromium.launch();
  const errors = [];

  /** Neue, eigene Umgebung mit Beispieldaten; opts z. B. { reducedMotion, viewport } */
  async function open(opts = {}, income = 100000) {
    const ctx = await browser.newContext({ ...devices['iPhone 13'], locale: 'de-DE', timezoneId: 'Europe/Berlin', ...opts });
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(String(e.stack || e)));
    await page.clock.setFixedTime(new Date('2026-12-15T10:00:00+01:00'));
    await page.goto(APP);
    await page.waitForSelector('.page-title');
    await page.evaluate(async (salary) => {
      const d = await import('./js/data.js');
      await d.updateLocal({ installHintDismissed: true, lastBackupAt: new Date().toISOString() }, { silent: true });
      const add = (type, c, cat, date, desc) => d.saveBooking({ type, amountCents: c, categoryId: `cat-${cat}`, date, description: desc });
      await add('income', salary, 'gehalt', '2026-12-01', 'Gehalt');
      await add('expense', 40000, 'wohnen', '2026-12-02', 'Miete');
      await add('expense', 5000, 'lebensmittel', '2026-11-20', 'Einkauf Nov');
    }, income);
    await page.waitForTimeout(100);
    return page;
  }
  /** Ab jetzt bei jedem Bild mitschreiben: Einnahmen/Ausgaben als Text, Saldo als Text oder Stellung jeder Rolle */
  const record = (page) => page.evaluate(() => {
    window.__log = [];
    const id = window.__rec = (window.__rec || 0) + 1;
    const saldo = (k) => {
      const el = document.querySelector(`[data-k="${k}-balance"]`);
      if (!el) return null;
      const box = el.getBoundingClientRect();
      const row = el.parentElement;
      const common = { cls: el.className, left: box.left, rowH: row.getBoundingClientRect().height, over: row.scrollWidth - row.clientWidth };
      if (!el.classList.contains('roll')) return { ...common, text: el.textContent };
      const y = (i) => Number(/-?[\d.e-]+(?=em)/.exec(i.style.transform)[0]);
      return { ...common, roll: true, label: el.getAttribute('aria-label'), sign: el.firstChild.textContent,
        cols: [...el.querySelectorAll('.col')].map((c) => ({ d: Number(c.children[0].textContent), y: y(c.children[0]), off: c.classList.contains('off') })) };
    };
    const read = () => {
      if (window.__rec !== id) return;
      const row = { t: performance.now(), sheet: !!document.querySelector('.sheet'), month: saldo('month'), year: saldo('year') };
      for (const k of ['month', 'year']) for (const x of ['income', 'expense']) row[`${k}-${x}`] = document.querySelector(`[data-k="${k}-${x}"]`)?.textContent ?? null;
      window.__log.push(row);
      requestAnimationFrame(read);
    };
    requestAnimationFrame(read);
  });
  // Ausgewertet wird ab dem geschlossenen Formular; before = letztes Bild davor (das Rollen kann sofort beginnen)
  const log = async (page) => {
    const all = (await page.evaluate(() => window.__log)).filter((r) => r.month);
    return Object.assign(all.filter((r) => !r.sheet), { before: all.filter((r) => r.sheet).at(-1) });
  };
  const values = (l, k) => [...new Set(l.map((r) => cents(r[k])))];
  /** Verlauf eines Kastens: Saldo als Text davor/danach (Cent), Bilder mit rollenden Ziffern, Dauer in ms */
  function motion(l, k = 'month') {
    const rolls = l.filter((r) => r[k].roll);
    const texts = l.filter((r) => !r[k].roll).map((r) => cents(r[k].text));
    const [from, to] = [l[0][k].roll ? cents(l.before[k].text) : texts[0], l.at(-1)[k].roll ? NaN : texts.at(-1)];
    return { from, to, up: Math.abs(to) >= Math.abs(from) ? 1 : -1, texts: [...new Set(texts)], rolls: rolls.map((r) => r[k]), times: rolls.map((r) => r.t),
      ms: rolls.length ? Math.round(rolls.at(-1).t - rolls[0].t) : 0, all: l.map((r) => r[k]) };
  }
  const moved = (l) => ['month', 'year'].some((k) => { const m = motion(l, k); return m.rolls.length || m.texts.length > 1; });
  /** Hat sich der Saldo sichtbar vom alten zum neuen Wert gerollt? */
  const rolled = (m, from, to) => m.from === from && m.to === to && m.texts.length <= 2 && m.rolls.length > 30;
  const info = (m) => `${m.from} → ${m.to}, ${m.rolls.length} Bilder, ${m.ms} ms`;
  /** Zeitpunkt (Anteil 0…1), ab dem jede Stelle ruhig steht – von links nach rechts; null = hat sich nie bewegt */
  const rest = (m) => m.rolls[0].cols.map((_, c) => {
    let last = null;
    const at = (i) => m.rolls[i].cols[c].d + m.up * Math.abs(m.rolls[i].cols[c].y) / 1.15;
    for (let i = 1; i < m.rolls.length; i += 1) { const d = Math.abs(at(i) - at(i - 1)) % 10; if (Math.min(d, 10 - d) > 0.01) last = i; }
    return last == null ? null : (m.times[last] - m.times[0]) / m.ms;
  });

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
    let m = motion(l);
    check('Ausgabe: Ziffern rollen vom alten zum neuen Saldo', rolled(m, 60000, 56550), info(m));
    check('Ausgabe: Jahr rollt ebenso', rolled(motion(l, 'year'), 55000, 51550), info(motion(l, 'year')));
    check('Ausgabe: Ziffern rollen nach unten', m.rolls.every((r) => r.cols.every((c) => c.y >= 0)) && m.rolls.some((r) => r.cols.some((c) => c.y > 0.3)));
    check('Einnahmen und Ausgaben rollen nicht, sondern zeigen gleich den neuen Betrag', ['month', 'year'].every((k) => values(l, `${k}-income`).length === 1 && values(l, `${k}-expense`).length === 1) && values(l, 'month-expense')[0] === -43450, `${values(l, 'month-income')} / ${values(l, 'month-expense')}`);
    check('34,50 € rollen etwa 2,5 s', m.ms > 2300 && m.ms < 2750, `${m.ms} ms`);
    const stop = rest(m);
    check('Ziffern kommen von links nach rechts zur Ruhe', stop.every((x) => x != null) && stop.every((x, i) => !i || x > stop[i - 1]) && stop[0] < 0.6 && stop.at(-1) > 0.8, stop.map((x) => Math.round(x * 100)).join(' / ') + ' %');
    check('Zeile bleibt gleich hoch, Zahl verrutscht am Ende nicht', Math.max(...m.all.map((r) => r.rowH)) - Math.min(...m.all.map((r) => r.rowH)) < 0.6 && Math.abs(m.rolls.at(-1).left - m.all.at(-1).left) < 0.6,
      `Höhe ${[...new Set(m.all.map((r) => r.rowH.toFixed(1)))]}, links ${m.rolls.at(-1).left.toFixed(1)} → ${m.all.at(-1).left.toFixed(1)}`);
    check('VoiceOver liest beim Rollen den neuen Saldo, danach normalen Text', m.rolls.every((r) => cents(r.label) === 56550) && (await page.$eval('[data-k="month-balance"]', (e) => !e.hasAttribute('role') && !e.hasAttribute('aria-label') && !e.children.length)));

    await book(page, { amount: '45', cat: 'gehalt', income: true });
    await page.waitForTimeout(DONE);
    l = await log(page);
    m = motion(l);
    check('Einnahme: Ziffern rollen nach oben', rolled(m, 56550, 61050) && m.rolls.every((r) => r.cols.every((c) => c.y <= 0)) && m.rolls.some((r) => r.cols.some((c) => c.y < -0.3)), info(m));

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

  // 2. Kleiner und großer Betrag: unterschiedlich lange; Stehenbleiben, Vorzeichen, mehr und weniger Stellen
  async function amounts() {
    const page = await open();
    const run = async (b) => { await book(page, b); await page.waitForTimeout(DONE); return motion(await log(page)); };
    const small = await run({ amount: '1', cat: 'lebensmittel' });
    const big = await run({ amount: '2850,75', cat: 'urlaub' });
    check('1 € rollt etwa 1 s, 2.850,75 € etwa 4 s', rolled(small, 60000, 59900) && rolled(big, 59900, -225175) && small.ms > 850 && small.ms < 1150 && big.ms > 3750 && big.ms < 4200, `${small.ms} ms / ${big.ms} ms`);
    check('Saldo wechselt ins Minus: Vorzeichen und Farbe passen in jedem Bild', big.rolls.every((r) => (r.sign === '+' && r.cls.includes('pos')) || (r.sign === '−' && r.cls.includes('neg')) || !/[+−]/.test(r.sign)) && big.rolls.at(-1).sign === '−');
    check('Neue Stelle vorn wird erst eingeblendet', big.rolls[0].cols[0].off && !big.rolls.at(-1).cols[0].off);
    const cent = await run({ amount: '0,03', cat: 'lebensmittel' });
    check('3 Cent: nur die letzte Stelle rollt, der Rest steht', rolled(cent, -225175, -225178) && rest(cent).slice(0, -1).every((x) => x == null) && rest(cent).at(-1) != null, info(cent));
    const zero = await run({ amount: '2251,78', cat: 'gehalt', income: true });
    check('Saldo genau 0 €: Text ohne Vorzeichen, Zeile gleich hoch', rolled(zero, -225178, 0) && zero.all.at(-1).text.replace(/\u00a0/g, ' ') === '0,00 €' && Math.max(...zero.all.map((r) => r.rowH)) - Math.min(...zero.all.map((r) => r.rowH)) < 0.6, info(zero));
  }

  // Sehr große Beträge auf dem kleinsten iPhone: nichts ragt über den Rand, auch nicht beim Rollen
  async function wide() {
    const page = await open({ viewport: { width: 320, height: 844 } }, 3436990);
    await book(page, { amount: '2850,75', cat: 'gehalt', income: true });
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(OUT, 'saldo-rollt-320.png') });
    await page.waitForTimeout(DONE - 700);
    const m = motion(await log(page));
    check('320 px, über 30.000 €: passt in jedem Bild in die Zeile', rolled(m, 3396990, 3682065) && m.all.every((r) => r.over <= 0), info(m));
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
    let m = motion(await log(page));
    check('Zwei Buchungen unter Finanzen: rollen beim Wechsel zusammen', rolled(m, 60000, 58450), info(m));

    await book(page, { amount: '20', cat: 'lebensmittel', date: '2026-11-05' });
    await page.waitForTimeout(DONE);
    const l = await log(page);
    check('Früherer Monat: nur das Jahr rollt', !motion(l).rolls.length && motion(l).texts.length === 1 && rolled(motion(l, 'year'), 53450, 51450), info(motion(l, 'year')));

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
    m = motion(await log(page));
    check('Ausgabe gelöscht: Saldo rollt aufwärts', rolled(m, 58450, 98450) && m.rolls.every((r) => r.cols.every((c) => c.y <= 0)), info(m));
  }

  // 4. Nach unten gescrollt (Buchung aus „Zuletzt erfasst“ ändern): rollt erst, wenn der Saldo zu sehen ist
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
    await page.waitForTimeout(150);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(DONE);
    const m = motion(await log(page));
    check('Kasten nicht im Bild: rollt erst nach dem Hochscrollen', rolled(m, 60000, 61000), info(m));
  }

  // 5. „Bewegung reduzieren“ und automatisch gebuchte Daueraufträge
  async function calm() {
    const page = await open({ reducedMotion: 'reduce' });
    await book(page, { amount: '34,50', cat: 'lebensmittel' });
    await page.waitForTimeout(600);
    const m = motion(await log(page));
    check('„Bewegung reduzieren“: gleich der neue Saldo', !m.rolls.length && m.texts.every((x) => [60000, 56550].includes(x)) && m.to === 56550, m.texts.join(' → '));

    const page2 = await open();
    await page2.evaluate(async () => {
      const r = await import('./js/recurring.js');
      await r.saveRecurring({ type: 'expense', amountCents: 2000, categoryId: 'cat-abos', description: 'Abo', startDate: '2026-12-16', interval: 1, limit: null });
    });
    await record(page2);
    await page2.clock.setFixedTime(new Date('2026-12-16T10:00:00+01:00'));
    const booked = await page2.evaluate(async () => (await (await import('./js/recurring.js')).runRecurring()).length);
    await page2.waitForTimeout(500);
    const m2 = motion(await log(page2));
    check('Dauerauftrag bucht von selbst: Betrag stimmt, nichts rollt', booked === 1 && !m2.rolls.length && m2.to === 58000, m2.texts.join(' → '));
  }

  await Promise.all([main(), amounts(), others(), scrolled(), calm(), wide()]);
  check('Keine Fehler in der Konsole', errors.length === 0, errors.join(' | '));
  await browser.close();
  const failed = results.filter(([, ok]) => !ok);
  console.log(`\n${results.length - failed.length}/${results.length} OK`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
