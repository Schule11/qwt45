// Trennlinien zwischen Einträgen: Abstand der Linie zum linken/rechten Rand des Kastens auf allen Seiten.
const { chromium, devices } = require('playwright');

const { APP, useDesign, CALM } = require('./lib');
const strict = process.argv[2] === 'check';

(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ ...devices['iPhone 13'], ...CALM, locale: 'de-DE', timezoneId: 'Europe/Berlin' })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.stack || e)));
  await page.clock.setFixedTime(new Date('2026-12-15T10:00:00+01:00'));
  await useDesign(page);
  await page.goto(APP);
  await page.waitForSelector('.page-title');
  await page.evaluate(async () => {
    const d = await import('./js/data.js');
    const r = await import('./js/recurring.js');
    await d.updateLocal({ installHintDismissed: true, lastBackupAt: new Date(Date.now() + 864e5).toISOString() }, { silent: true });
    const add = (type, amount, cat, date) => d.saveBooking({ type, amountCents: amount, categoryId: cat, description: '', date });
    for (let m = 1; m <= 12; m += 1) {
      const mm = String(m).padStart(2, '0');
      await add('income', 214800, 'cat-gehalt', `2026-${mm}-01`);
      await add('income', 30000, 'cat-nebeneinkuenfte', `2026-${mm}-02`);
      for (const [i, c] of ['cat-wohnen', 'cat-lebensmittel', 'cat-nebenkosten', 'cat-mobilitaet', 'cat-telefon', 'cat-abos', 'cat-essen-gehen'].entries()) {
        await add('expense', 60000 - i * 7000, c, `2026-${mm}-${String(i + 3).padStart(2, '0')}`);
      }
    }
    for (let m = 1; m <= 10; m += 1) await d.saveHours(`2026-${String(m).padStart(2, '0')}`, { workedSec: 170 * 3600, paidSec: 168 * 3600, azkSec: 0, note: '' });
    await r.saveRecurring({ type: 'expense', amountCents: 1799, categoryId: 'cat-abos', description: 'Streaming', startDate: '2026-12-14', interval: 1, limit: null });
    await r.saveRecurring({ type: 'expense', amountCents: 2999, categoryId: 'cat-abos', description: 'Fitness', startDate: '2026-09-05', interval: 1, limit: 3 });
  });

  const measure = (scope) => page.evaluate((sc) => {
    const out = [];
    const root = document.querySelector(sc);
    const sel = '.row + .row, .report-row + .report-row, .cat-row + .cat-row, .picker-option + .picker-option, .more-btn, .stat.total';
    for (const el of root.querySelectorAll(sel)) {
      if (!el.offsetParent) continue;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      let left; let right;
      if (parseFloat(cs.borderTopWidth) > 0 && cs.borderTopStyle !== 'none') { left = r.left; right = r.right; }
      else if (cs.backgroundImage.includes('gradient')) {
        const w = parseFloat(new Function('el', 'return getComputedStyle(el).backgroundSize')(el)) || 0;
        // background-size ist berechnet z. B. "calc(100% - 36px) 1px" → Breite aus dem Rechteck ermitteln
        const m = cs.backgroundSize.match(/calc\(100% - ([\d.]+)px\)/);
        const lineW = m ? r.width - parseFloat(m[1]) : w;
        left = r.left + (r.width - lineW) / 2; right = left + lineW;
      } else continue;
      const box = el.closest('.card, .rows, .picker-panel').getBoundingClientRect();
      const kind = el.className.split(' ').find((c) => ['row', 'report-row', 'cat-row', 'picker-option', 'more-btn', 'stat'].includes(c));
      out.push({ kind, l: Math.round(left - box.left), r: Math.round(box.right - right) });
    }
    return out;
  }, scope);

  const all = [];
  const record = async (name, scope) => {
    const res = await measure(scope);
    const byKind = {};
    for (const x of res) (byKind[x.kind] ||= new Set()).add(`${x.l}/${x.r}`);
    console.log(`${name.padEnd(28)} ${Object.entries(byKind).map(([k, v]) => `${k}: ${[...v].join(' ')}`).join('  |  ')}`);
    for (const x of res) all.push({ name, ...x });
  };
  for (const [name, hash] of [['Übersicht', '#/uebersicht'], ['Buchungen', '#/finanzen/buchungen'], ['Monat', '#/finanzen/monat'],
    ['Jahr', '#/finanzen/jahr'], ['Stunden', '#/stunden'], ['Einstellungen', '#/einstellungen']]) {
    await page.evaluate((hh) => { location.hash = hh; }, hash);
    await page.reload();
    await page.waitForSelector('.page-head');
    await page.waitForTimeout(300);
    await record(name, '#view');
  }
  // Daueraufträge
  await page.evaluate(() => { location.hash = '#/finanzen/buchungen'; });
  await page.reload();
  await page.click('#rec-open');
  await page.waitForSelector('#rec-active');
  await record('Daueraufträge', '.sheet');
  // Kategorien-Liste (Einstellungen)
  await page.evaluate(() => { location.hash = '#/einstellungen'; });
  await page.reload();
  await page.click('#nav-cat-expense');
  await page.waitForSelector('.cat-row');
  await record('Kategorien Ausgaben', '.sheet');
  // Kategorie-Auswahl im Formular
  await page.evaluate(() => { location.hash = '#/uebersicht'; });
  await page.reload();
  await page.click('#fab');
  await page.waitForSelector('#cat-picker-btn');
  await page.click('#cat-picker-btn');
  await page.waitForSelector('.picker-option');
  await record('Formular: Kategorie-Liste', '.sheet');

  if (errors.length) console.log('Fehler:', errors.join(' | '));
  await browser.close();
  if (strict) {
    const bad = all.filter((x) => x.l < 15 || x.r < 15);
    for (const b of bad.slice(0, 10)) console.log('BIS ZUM RAND:', b.name, b.kind, `${b.l}/${b.r}`);
    console.log(bad.length ? `${bad.length} Linien bis zum Rand` : 'alle Prüfungen bestanden');
    process.exit(bad.length ? 1 : 0);
  }
})().catch((e) => { console.error(e); process.exit(1); });
