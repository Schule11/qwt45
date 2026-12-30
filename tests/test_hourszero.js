// Farben der Stunden: Was als 0,00 Std. angezeigt wird, hat nie Plus- oder Minusfarbe – auch wenn intern wenige Sekunden
// fehlen (152:46 gearbeitet, 152,77 ausbezahlt = −12 Sekunden). Das PDF der Überstunden ist durchgehend schwarz.
const fs = require('fs');
const path = require('path');
const { chromium, devices } = require('playwright');

const { APP, OUT, CALM } = require('./lib');
const results = [];
const check = (name, ok, info = '') => { results.push(!!ok); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${info ? ' – ' + info : ''}`); };
const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();

(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ ...devices['iPhone 13'], ...CALM, colorScheme: 'dark', acceptDownloads: true, locale: 'de-DE', timezoneId: 'Europe/Berlin' })).newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e.stack || e)));
  await page.clock.setFixedTime(new Date('2026-12-15T10:00:00+01:00'));
  await page.goto(APP);
  await page.waitForSelector('.page-title');
  const save = (months) => page.evaluate(async (list) => {
    const d = await import('./js/data.js');
    await d.updateLocal({ installHintDismissed: true, lastBackupAt: new Date(Date.now() + 864e5).toISOString() }, { silent: true });
    for (const [month, workedSec, paid, azk = 0] of list) await d.saveHours(month, { workedSec, paidSec: Math.round(paid * 3600), azkSec: azk * 3600 });
  }, months);
  const show = async (hash) => { await page.goto(`${APP}#/${hash}`); await page.reload(); await page.waitForSelector('.page-title'); };
  const hm = (h, m) => h * 3600 + m * 60;
  // Vergleichsfarben aus der App: normaler Text, Plus, Minus
  const ink = await page.evaluate(() => Object.fromEntries([['text', '--text'], ['pos', '--income'], ['neg', '--expense']].map(([k, v]) => {
    const el = document.createElement('i'); el.style.color = `var(${v})`; document.body.append(el);
    const c = getComputedStyle(el).color; el.remove(); return [k, c];
  })));
  const colorOf = (sel) => page.$eval(sel, (el) => getComputedStyle(el).color);

  // --- Nur ein Monat mit −12 Sekunden: Auch der Stand ist angezeigt 0,00 ---
  await save([['2026-10', hm(152, 46), 152.77]]);
  await show('uebersicht');
  check('Übersicht: Stand 0,00 heißt „Überstunden“ und ist ohne Farbe', clean(await page.textContent('.hours-card')).includes('Überstunden') && !(await page.textContent('.hours-card')).includes('Minusstunden')
    && clean(await page.textContent('.hours-big')) === '0,00 Std.' && (await colorOf('.hours-big')) === ink.text);
  await show('stunden');
  const year = await page.$$eval('#hours-year-card .stat-value', (els) => els.map((e) => [e.textContent, getComputedStyle(e).color]));
  check('Jahr: Überstunden und Stand 0,00 ohne Farbe', year.slice(2).length === 2 && year.slice(2).every(([t, c]) => clean(t) === '0,00 Std.' && c === ink.text), JSON.stringify(year));

  // --- Alle Fälle nebeneinander ---
  await save([['2026-05', hm(8, 5), 8.08], ['2026-06', hm(160, 30), 160.5], ['2026-07', hm(169, 0), 160.5], ['2026-08', hm(155, 39), 155.65, 5], ['2026-09', hm(155, 15), 160]]);
  await show('stunden');
  const rows = Object.fromEntries((await page.$$eval('.hours-row', (els) => els.map((e) => [e.querySelector('.row-title').textContent, [e.querySelector('.amt').textContent, getComputedStyle(e.querySelector('.amt')).color]])))
    .map(([m, [t, c]]) => [m.split(' ')[0], [clean(t), Object.keys(ink).find((k) => ink[k] === c)].join(' ')]));
  check('Liste: 0,00 immer weiß (−12, +12 und 0 Sekunden)', ['Oktober', 'Mai', 'Juni', 'August'].every((m) => rows[m] === '0,00 Std. text'), JSON.stringify(rows));
  const azk = await page.$eval('#hours-year-card .stat:has-text("Vom AZK ausbezahlt") .stat-value', (e) => [e.textContent, getComputedStyle(e).color]);
  check('Jahr: „Vom AZK ausbezahlt“ ohne Farbe', clean(azk[0]) === '−5,00 Std.' && azk[1] === ink.text, azk.join(' '));
  check('Liste: Plus grün, Minus rot', rows.Juli === '+8,50 Std. pos' && rows.September === '−4,75 Std. neg');

  // --- Vorschau im Formular ---
  await page.click('.hours-row:has-text("Oktober")');
  await page.waitForSelector('.hours-preview strong');
  const first = await page.$eval('.hours-preview strong', (e) => [e.textContent, getComputedStyle(e).color]);
  check('Formular: Vorschau 0,00 ohne Farbe', clean(first[0]) === '0,00 Std.' && first[1] === ink.text, first.join(' '));
  await page.click('.sheet .round-btn >> nth=0');
  await page.waitForSelector('.sheet', { state: 'detached' });

  // --- PDF: keine Farbe, auch nicht bei Minus, AZK und negativem Stand ---
  await page.click('#hours-export');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('dialog[open] button:has-text("PDF-Übersicht")')]);
  const file = path.join(OUT, 'hourszero.pdf');
  await dl.saveAs(file);
  const texts = [...fs.readFileSync(file, 'latin1').matchAll(/Tf ([\d.]+) ([\d.]+) ([\d.]+) rg .*?\((.*)\) Tj/g)].map((m) => ({ rgb: m.slice(1, 4).map(Number), text: m[4] }));
  // Farbig heißt: deutlicher Abstand zwischen Rot, Grün und Blau (das Grau der Überschriften ist nur leicht warm)
  const coloured = texts.filter((t) => Math.max(...t.rgb) - Math.min(...t.rgb) > 0.1);
  const values = texts.filter((t) => /^[+-]?[\d.]+,\d\d( Std\.)?$/.test(t.text));
  check('PDF: keine farbigen Texte', texts.length > 40 && coloured.length === 0, `${texts.length} Texte, farbig: ${coloured.map((t) => t.text).join(' ')}`);
  check('PDF: alle Zahlen schwarz', values.length === 26 && values.every((t) => t.rgb.every((c) => c === 0)) && values.some((t) => t.text === '-4,75') && values.some((t) => t.text === '-5,00'), `${values.length} Zahlen`);

  check('Keine Fehler', errors.length === 0, errors.join(' | '));
  await browser.close();
  console.log(`\n${results.filter(Boolean).length}/${results.length} bestanden`);
  process.exit(results.every(Boolean) ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
