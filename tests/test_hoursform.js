// Monat erfassen im Detail und was danach im Reiter Stunden steht: Getipptes geht beim Monatswechsel nicht verloren,
// Rückfrage nur bei echten Eingaben, Hinweise direkt am Feld, richtiges Jahr nach dem Speichern, leeres Jahr mit
// Übertrag, Ausrichtung der Monatsliste, Jahressummen im PDF.
const fs = require('fs');
const path = require('path');
const { chromium, devices } = require('playwright');

const { APP, OUT, CALM } = require('./lib');
const results = [];
const check = (name, ok, info = '') => { results.push(!!ok); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${info ? ' – ' + info : ''}`); };
const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();
const hm = (h, m) => h * 3600 + m * 60;

(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ ...devices['iPhone 13'], ...CALM, acceptDownloads: true, locale: 'de-DE', timezoneId: 'Europe/Berlin' })).newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e.stack || e)));
  const save = (months) => page.evaluate(async (list) => {
    const d = await import('./js/data.js');
    await d.updateLocal({ installHintDismissed: true, lastBackupAt: new Date(Date.now() + 864e5).toISOString() }, { silent: true });
    for (const [month, workedSec, paid, azk = 0] of list) await d.saveHours(month, { workedSec, paidSec: Math.round(paid * 3600), azkSec: azk * 3600 });
  }, months);
  const show = async () => { await page.goto(`${APP}#/stunden`); await page.reload(); await page.waitForSelector('#hours-add'); };
  await page.clock.setFixedTime(new Date('2026-12-15T10:00:00+01:00'));
  await page.goto(APP);
  await page.waitForSelector('.page-title');
  await save([['2025-11', hm(165, 20), 160], ['2025-12', hm(171, 20), 160], ['2026-07', hm(169, 0), 160.5], ['2026-08', hm(155, 39), 155.65, 5], ['2026-09', hm(155, 15), 160], ['2026-10', hm(152, 46), 152.77]]);
  await show();

  const open = async () => { await page.click('#hours-add'); await page.waitForSelector('#hours-worked'); };
  const values = () => page.$$eval('.sheet input', (els) => els.map((e) => e.value).join('|'));
  const sides = () => page.$$eval('.lbl-side', (els) => els.map((e) => e.textContent.replace(/\s/g, ' ')).join('|'));
  /** ✕ tippen: true, wenn „Änderungen verwerfen?“ erscheint (wird bestätigt) */
  const cancel = async () => {
    await page.click('.sheet .sheet-bar .round-btn:first-child');
    await page.waitForFunction(() => document.querySelector('dialog[open]') || !document.querySelector('.sheet'));
    const asked = !!(await page.$('dialog[open]'));
    if (asked) await page.click('dialog[open] .btn.danger');
    await page.waitForSelector('.sheet', { state: 'detached' });
    return asked;
  };

  // --- Getipptes und Monatswechsel ---
  await open();
  check('Beispiele in den Feldern: nur Nullen', (await page.$$eval('.sheet input', (els) => els.map((e) => e.placeholder).join('|'))) === '0|00|0,00|0,00');
  check('Kommendes Jahr steht nicht zur Wahl', (await page.$$eval('#hours-year option', (els) => els.map((e) => e.value).join())) === '2026,2025,2024,2023');
  await page.fill('#hours-worked', '163');
  await page.fill('#hours-worked-min', '6');
  await page.fill('#hours-paid', '158,25');
  await page.selectOption('#hours-month', '10'); // gibt es schon
  check('Vorhandener Monat: seine Werte', (await values()) === '152|46|152,77|' && clean(await page.textContent('#sheet-title')) === 'Oktober 2026 bearbeiten', await values());
  await page.selectOption('#hours-month', '11');
  check('Zurück zum freien Monat: Getipptes ist wieder da', (await values()) === '163|6|158,25|', await values());
  await page.selectOption('#hours-month', '12');
  check('Anderer freier Monat: Getipptes bleibt', (await values()) === '163|6|158,25|');
  check('Abbrechen mit Eingaben: Rückfrage', await cancel());
  await open();
  await page.selectOption('#hours-month', '12');
  check('Nur Monat gewechselt: keine Rückfrage', !(await cancel()));
  await open();
  await page.fill('#hours-paid', '158,25');
  await page.selectOption('#hours-month', '10');
  check('Eingaben, dann vorhandener Monat: Rückfrage', await cancel());
  await page.click('.hours-row:has-text("Oktober")');
  await page.waitForSelector('#hours-worked');
  check('Bearbeiten ohne Änderung: keine Rückfrage', !(await cancel()));

  // --- Hinweise am Feld ---
  await open();
  const saveBtn = '.sheet .round-btn.confirm';
  const focus = () => page.evaluate(() => document.activeElement.id);
  await page.click(saveBtn);
  check('Gearbeitet leer: Hinweis am Feld, Feld ausgewählt', (await sides()) === 'fehlt noch||' && (await focus()) === 'hours-worked', await sides());
  await page.fill('#hours-worked', '163');
  check('Hinweis verschwindet beim Tippen', (await sides()) === '= 163,00 Std.||' && !(await page.isVisible('.form-error')), await sides());
  await page.click(saveBtn);
  check('Ausbezahlt leer: Hinweis am Feld, Feld ausgewählt', (await sides()) === '= 163,00 Std.|fehlt noch|' && (await focus()) === 'hours-paid', await sides());
  await page.fill('#hours-paid', '158,');
  check('Mitten in der Kommazahl: noch kein Hinweis', (await sides()) === '= 163,00 Std.||', await sides());
  await page.fill('#hours-paid', '158,255');
  await page.fill('#hours-azk', '2,5x');
  check('Falsche Kommazahlen: Hinweis sofort, Ergebnis „–“', (await sides()) === '= 163,00 Std.|z. B. 12,50|z. B. 12,50' && clean(await page.textContent('.hours-preview')) === 'Überstunden–Stand danach–', await sides());
  await page.fill('#hours-paid', '158,25');
  await page.click(saveBtn);
  check('AZK falsch: Feld ausgewählt', (await focus()) === 'hours-azk' && (await page.textContent('.form-error')).includes('AZK'));
  await page.fill('#hours-azk', '');
  await page.fill('#hours-worked-min', '75');
  await page.click(saveBtn);
  check('Minuten falsch: Feld ausgewählt', (await focus()) === 'hours-worked-min' && (await sides()).startsWith('Minuten: 0–59'), await sides());
  await cancel();

  // --- Nach dem Speichern: Jahr des Monats ---
  await page.click('#hours-year-card .nav-arrow >> nth=0');
  await page.waitForFunction(() => document.querySelector('#hours-year-card .period-label')?.textContent.includes('2025'));
  await open();
  await page.fill('#hours-worked', '163');
  await page.fill('#hours-worked-min', '6');
  await page.fill('#hours-paid', '158,25');
  await page.click(saveBtn);
  await page.waitForSelector('.sheet', { state: 'detached' });
  const list = () => page.$eval('.card:has(#hours-list)', (e) => `${e.querySelector('.ov-title').textContent}: ${[...e.querySelectorAll('.row-title')].map((x) => x.textContent).join()}`);
  check('2025 angezeigt, November 2026 gespeichert → 2026 mit November', (await list()) === 'Monate 2026: November,Oktober,September,August,Juli,Juni,Mai,April,März,Februar,Januar', await list());
  check('Lücken kurz benannt', clean(await page.textContent('#hours-missing')).includes('6 Monate fehlen noch') && (await page.textContent('.hours-row.missing .row-sub')) === 'nicht erfasst');

  // --- Ausrichtung: Monat und Überstunden, Rechnung und erste kleine Zeile je auf einer Linie ---
  const lines = await page.evaluate(() => {
    const base = (el) => { const m = document.createElement('span'); m.style.cssText = 'display:inline-block;width:0;height:0'; el.append(m); const y = m.getBoundingClientRect().bottom; m.remove(); return y; };
    return [...document.querySelectorAll('.hours-row:not(.missing)')].map((r) => [r.querySelector('.row-title').textContent, base(r.querySelector('.row-title')) - base(r.querySelector('.amt')), base(r.querySelector('.row-sub')) - base(r.querySelector('.hours-azk') || r.querySelector('.hours-balance'))]);
  });
  check('Liste: links und rechts auf einer Linie, auch mit AZK', lines.length === 5 && lines.every(([, a, b]) => Math.abs(a) < 0.5 && Math.abs(b) < 0.5), JSON.stringify(lines));
  const gap = await page.evaluate(() => document.querySelector('.chart-tip').getBoundingClientRect().top - document.querySelector('.card:has(.chart-tip) .chart-svg').getBoundingClientRect().bottom);
  check('Diagramm: 14 px bis zum Kasten', Math.abs(gap - 14) < 1, String(gap));
  check('Diagramm: echtes Minuszeichen an der Achse', await page.$$eval('.card:has(.chart-tip) .chart-tick', (els) => els.some((e) => e.textContent.startsWith('−')) && !els.some((e) => e.textContent.startsWith('-'))));

  // --- Neues Jahr ohne Monate ---
  await page.clock.setFixedTime(new Date('2027-01-15T10:00:00+01:00'));
  await show();
  await page.click('#hours-year-card .nav-arrow >> nth=1');
  await page.waitForFunction(() => document.querySelector('#hours-year-card .period-label')?.textContent.includes('2027'));
  const year = await page.$$eval('#hours-year-card .stat', (els) => els.map((e) => [...e.children].map((c) => c.textContent.replace(/\s/g, ' ')).join(' ')).join('|'));
  check('2027 noch leer: Übertrag erklärt den Stand', /Überstunden im Jahr 0,00 Std\.\|Übertrag aus 2026 (\+[\d,]+ Std\.)\|Stand bisher \1$/.test(year), year);

  // --- PDF: Summe je Jahr, auch bei vielen Monaten nichts in der Fußzeile ---
  const pdf = async (name) => {
    await page.click('#hours-export');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('dialog[open] button:has-text("PDF-Übersicht")')]);
    const file = path.join(OUT, name);
    await dl.saveAs(file);
    // Texte mit Position (x von links, y von unten)
    return [...fs.readFileSync(file, 'latin1').matchAll(/1 0 0 1 ([\d.]+) ([\d.]+) Tm \((.*?)\) Tj/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]), text: m[3] }));
  };
  const row = (texts, label) => { const i = texts.findIndex((t) => t.text === label); return i < 0 ? null : texts.slice(i, i + 5).map((t) => t.text.replace('\\226', '–')).join(' '); };
  const t1 = await pdf('hoursform-1.pdf');
  check('PDF: Summe 2025', row(t1, 'Summe 2025') === 'Summe 2025 336,67 320,00 +16,67 –', row(t1, 'Summe 2025'));
  check('PDF: Summe 2026 mit AZK', row(t1, 'Summe 2026') === 'Summe 2026 795,77 787,17 +8,60 -5,00', row(t1, 'Summe 2026'));
  const many = [];
  for (let i = 0; i < 80; i += 1) many.push([`${2018 + Math.floor((i + 9) / 12)}-${String(((i + 9) % 12) + 1).padStart(2, '0')}`, hm(165, 10), 160]);
  await save(many);
  await show();
  const t2 = await pdf('hoursform-2.pdf');
  const sums = t2.filter((t) => t.text.startsWith('Summe')).map((t) => t.text.slice(6));
  const low = t2.filter((t) => t.y < 58 && !/^(Haushaltsbuch|Seite)/.test(t.text));
  check('PDF mit vielen Monaten: jede Jahressumme einmal, Fußzeile frei', sums.join() === '2018,2019,2020,2021,2022,2023,2024,2025,2026' && low.length === 0, `${sums.join()} | zu tief: ${low.map((t) => t.text).join()}`);

  check('Keine Fehler', errors.length === 0, errors.join(' | '));
  await browser.close();
  console.log(`\n${results.filter(Boolean).length}/${results.length} bestanden`);
  process.exit(results.every(Boolean) ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
