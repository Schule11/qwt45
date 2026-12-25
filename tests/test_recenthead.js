// Ende-zu-Ende-Test: „Zuletzt erfasst“ hat wie die anderen Kästen der Übersicht ein › im Kopf.
const { chromium, devices } = require('playwright');
const path = require('path');
const fs = require('fs');

const { APP, BASE, ROOT, OUT, CALM } = require('./lib');
const SHOTS = OUT;
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const check = (name, ok, info = '') => { results.push([name, !!ok]); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${info ? ' – ' + info : ''}`); };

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
  await page.evaluate(async () => {
    const d = await import('./js/data.js');
    await d.updateLocal({ installHintDismissed: true }, { silent: true });
    const cat = d.categoriesFor('expense')[0];
    for (const [i, c] of [[1, 1299], [2, 4550], [3, 899]]) {
      await d.saveBooking({ type: 'expense', amountCents: c, date: `2026-12-0${i}`, categoryId: cat.id, description: `Test ${i}`, ...(i === 3 ? { recurringId: 'rec-test' } : {}) }); // 3: aus einem Dauerauftrag
    }
  });
  await page.waitForSelector('#ov-recent .rows .row');

  // Alle Kästen der Übersicht haben jetzt ein › im Kopf
  const chevrons = await page.$$eval('#view .card > .ov-head, #view .tap-card > .ov-head', (els) =>
    els.map((e) => [e.closest('.card').id, !!e.querySelector('.chevron')]));
  check('Jeder Kasten der Übersicht hat ein ›', chevrons.length === 4 && chevrons.every(([, c]) => c), JSON.stringify(chevrons));

  // Pfeil sitzt gleich weit rechts wie beim Monatskasten
  const xs = await page.evaluate(() => ['#ov-month', '#ov-recent'].map((s) => Math.round(document.querySelector(`${s} .chevron`).getBoundingClientRect().right)));
  check('› bündig mit den anderen Kästen', Math.abs(xs[0] - xs[1]) <= 1, xs.join(' / '));
  const ys = await page.evaluate(() => ['#ov-month', '#ov-recent'].map((s) => {
    const card = document.querySelector(s).getBoundingClientRect();
    const ch = document.querySelector(`${s} .chevron`).getBoundingClientRect();
    return Math.round(ch.top - card.top);
  }));
  check('› gleich hoch im Kasten', Math.abs(ys[0] - ys[1]) <= 1, ys.join(' / '));

  const head = await page.$('#ov-recent > a.ov-head');
  check('Kopf ist ein Link', !!head && (await head.getAttribute('href')) === '#/finanzen/buchungen');
  check('Buchungszeilen bleiben antippbar (kein Knopf im Link)', (await page.$$('#ov-recent a.ov-head button')).length === 0
    && (await page.$$('#ov-recent .rows .row')).length === 3);
  await page.screenshot({ path: path.join(SHOTS, 'recent-head.png'), fullPage: true });

  // Seit 1.17.3: Symbol nur neben der Überschrift, die Buchungen darunter nur als Text
  const recentIcons = await page.evaluate(() => ({
    head: document.querySelectorAll('#ov-recent .ov-head .ov-icon svg').length,
    rows: document.querySelectorAll('#ov-recent .rows .row :is(svg, .cat-tile, .rec-mark)').length,
    textLeft: Math.round(document.querySelector('#ov-recent .row-title').getBoundingClientRect().left),
    statLeft: Math.round(document.querySelector('#ov-month .stat-label').getBoundingClientRect().left),
  }));
  check('Symbol neben „Zuletzt erfasst“ bleibt', recentIcons.head === 1, JSON.stringify(recentIcons));
  check('Buchungen darunter nur als Text', recentIcons.rows === 0, String(recentIcons.rows));
  check('Text bündig mit den anderen Kästen', Math.abs(recentIcons.textLeft - recentIcons.statLeft) <= 1, `${recentIcons.textLeft} / ${recentIcons.statLeft}`);

  // Tipp auf den Kopf → Finanzen › Buchungen
  await page.click('#ov-recent > a.ov-head');
  await page.waitForFunction(() => location.hash === '#/finanzen/buchungen');
  await page.waitForSelector('[data-month]');
  check('Tipp auf Kopf öffnet Buchungen', (await page.evaluate(() => location.hash)) === '#/finanzen/buchungen');
  const listIcons = await page.evaluate(() => ({
    rows: document.querySelectorAll('[data-month] .row').length,
    tiles: document.querySelectorAll('[data-month] .row .cat-tile svg').length,
    rec: document.querySelectorAll('[data-month] .row .rec-mark svg').length,
  }));
  check('Finanzen → Buchungen: Symbole bleiben', listIcons.rows === 3 && listIcons.tiles === 3 && listIcons.rec === 1, JSON.stringify(listIcons));

  // Tipp auf eine Zeile öffnet weiterhin die Buchung
  await page.click('#tabs a[data-route="uebersicht"]');
  await page.waitForSelector('#ov-recent .rows .row');
  await page.click('#ov-recent .rows .row >> nth=0');
  await page.waitForSelector('.sheet');
  check('Tipp auf Zeile öffnet die Buchung', !!(await page.$('.sheet')) && (await page.evaluate(() => location.hash)) !== '#/finanzen/buchungen');

  // Dunkel
  await page.click('.sheet .sheet-bar .round-btn:first-child');
  await page.waitForSelector('.sheet', { state: 'detached' });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.$eval('#ov-recent', (e) => e.scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: path.join(SHOTS, 'recent-head-dark.png') });

  check('Keine Fehler in der Konsole', errors.length === 0, errors.join(' | '));
  await browser.close();
  const failed = results.filter(([, ok]) => !ok);
  console.log(`\n${results.length - failed.length}/${results.length} OK`);
  process.exit(failed.length ? 1 : 0);
})();
