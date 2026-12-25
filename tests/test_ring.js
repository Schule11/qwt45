// Ende-zu-Ende-Test 1.17.1: Ring folgt der Reihenfolge der Liste; Summe in der Mitte in ganzen Euro, rot/grün.
// Schwieriger Fall mit erfundenen Zahlen: Die Farbplätze (über alle Monate) passen nicht zur Rangfolge im Monat,
// dazu graue Kategorien mitten in der Liste.
const { chromium, devices } = require('playwright');
const path = require('path');
const fs = require('fs');

const { APP, BASE, ROOT, OUT, CALM } = require('./lib');
const SHOTS = OUT;
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const check = (name, ok, info = '') => { results.push([name, !!ok]); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${info ? ' – ' + info : ''}`); };
const nb = (s) => (s || '').replace(/[  ]/g, ' ').trim();

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'], ...CALM, locale: 'de-DE', timezoneId: 'Europe/Berlin', colorScheme: 'dark' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e.stack || e)));
  await page.clock.setFixedTime(new Date('2026-12-15T10:00:00+01:00'));
  await page.goto(APP);
  await page.waitForSelector('.page-title');
  await page.evaluate(async () => {
    const d = await import('./js/data.js');
    await d.updateLocal({ installHintDismissed: true }, { silent: true });
    const add = (type, cents, cat, date) => d.saveBooking({ type, amountCents: cents, categoryId: `cat-${cat}`, description: '', date });
    // Vormonate: bestimmen die Farbplätze (Miete 1, Auto 2, Lebensmittel 3, Versicherungen 4, Essen 5, Geschenke 6)
    for (let m = 1; m <= 11; m += 1) {
      const day = `2026-${String(m).padStart(2, '0')}-05`;
      for (const [cat, cents] of [['wohnen', 60000], ['mobilitaet', 30000], ['lebensmittel', 20000], ['versicherungen', 15000], ['essen-gehen', 9000], ['geschenke-ausgaben', 5000]]) {
        await add('expense', cents, cat, day);
      }
    }
    // Dezember: andere Rangfolge, kleinere Kategorien (Freizeit, Kleidung, Haushalt) mitten drin
    for (const [cat, cents] of [['wohnen', 60000], ['versicherungen', 20000], ['geschenke-ausgaben', 16000], ['freizeit', 10000],
      ['lebensmittel', 8000], ['mobilitaet', 5000], ['kleidung', 4000], ['haushalt', 3000], ['sonstiges-ausgaben', 2000]]) {
      await add('expense', cents, cat, '2026-12-03');
    }
    for (const [cat, cents] of [['gehalt', 150000], ['nebeneinkuenfte', 40000], ['erstattungen', 20000], ['sonstiges-einnahmen', 10000]]) {
      await add('income', cents, cat, '2026-12-01');
    }
  });

  const ringVsList = (card) => page.evaluate((sel) => {
    const c = document.querySelector(sel);
    const more = c.querySelector('.more-btn[aria-expanded="false"]');
    if (more) more.click();
    return {
      ring: [...c.querySelectorAll('.ring-hit')].map((x) => x.getAttribute('aria-label').split(':')[0]),
      ringColors: [...c.querySelectorAll('.ring-seg')].map((x) => x.dataset.color),
      list: [...c.querySelectorAll('.report-row .report-name')].map((x) => x.textContent),
      listColors: [...c.querySelectorAll('.report-row .cat-tile')].map((x) => x.dataset.color),
    };
  }, card);

  for (const mode of ['monat', 'jahr']) {
    await page.evaluate((m) => { location.hash = `#/finanzen/${m}`; }, mode);
    await page.waitForSelector('.expense-card .ring-seg');
    await page.waitForTimeout(300);
    const exp = await ringVsList('.expense-card');
    check(`${mode}: Ausgaben-Ring in der Reihenfolge der Liste`, JSON.stringify(exp.ring) === JSON.stringify(exp.list), `${exp.ring.join(' › ')}  |  ${exp.list.join(' › ')}`);
    check(`${mode}: Farben im Ring wie die Symbole der Liste`, JSON.stringify(exp.ringColors) === JSON.stringify(exp.listColors) && new Set(exp.ringColors).size === exp.ring.length, `${exp.ringColors} / ${exp.listColors}`);
    const inc = await ringVsList('.income-card');
    check(`${mode}: Einnahmen-Ring in der Reihenfolge der Liste`, JSON.stringify(inc.ring) === JSON.stringify(inc.list), inc.ring.join(' › '));
    const center = await page.evaluate(() => [...document.querySelectorAll('.ring-card')].map((c) => {
      const v = c.querySelector('.ring-value');
      return { text: v.textContent, cls: v.className, color: getComputedStyle(v).color };
    }));
    const colors = await page.evaluate(() => {
      const probe = (cls) => { const x = document.createElement('span'); x.className = cls; document.body.append(x); const col = getComputedStyle(x).color; x.remove(); return col; };
      return { neg: probe('neg'), pos: probe('pos') };
    });
    if (mode === 'monat') {
      check('monat: Mitte Ausgaben „−1.280 €“ in Rot', nb(center[0].text) === '−1.280 €' && center[0].color === colors.neg, JSON.stringify(center[0]));
      check('monat: Mitte Einnahmen „+2.200 €“ in Grün', nb(center[1].text) === '+2.200 €' && center[1].color === colors.pos, JSON.stringify(center[1]));
      await page.screenshot({ path: path.join(SHOTS, '1171-monat.png'), fullPage: true });
      // Teil antippen: Kategorie in ganzen Euro, gleiche Farbe
      // Klick direkt auf das Ringteil (die Mitte seines Rahmens liegt im Ring-Innern)
      await page.evaluate(() => document.querySelector('.expense-card .ring-hit').dispatchEvent(new MouseEvent('click', { bubbles: true })));
      await page.waitForTimeout(150);
      const sel = await page.evaluate(() => ({
        value: document.querySelector('.expense-card .ring-value').textContent,
        label: document.querySelector('.expense-card .ring-label').textContent,
      }));
      check('monat: Tipp auf den größten Teil zeigt „−600 €“ und Miete', nb(sel.value) === '−600 €' && nb(sel.label) === 'Miete & Wohnen · 47 %', JSON.stringify(sel));
      // Auch kleinere Kategorien sind eigene Teile an der richtigen Stelle, jede in ihrer Farbe
      const pos = exp.list.indexOf('Freizeit & Hobby');
      check('monat: „Freizeit & Hobby“ eigener Teil an Platz 4, in Hellgrün', pos === 3 && exp.ring[3] === 'Freizeit & Hobby' && exp.ringColors[3] === 'limette', `${pos} ${exp.ring[3]} ${exp.ringColors[3]}`);
    } else {
      check('jahr: Mitte in ganzen Euro, rot/grün', /^−[\d.]+ €$/.test(nb(center[0].text)) && /^\+[\d.]+ €$/.test(nb(center[1].text))
        && center[0].color === colors.neg && center[1].color === colors.pos, JSON.stringify(center));
    }
  }

  check('Keine Fehler in der Konsole', errors.length === 0, errors.join(' | '));
  await browser.close();
  const failed = results.filter(([, ok]) => !ok);
  console.log(`\n${results.length - failed.length}/${results.length} OK`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
