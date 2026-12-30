// Ende-zu-Ende-Test: Überstunden.
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');

const { APP, BASE, ROOT, OUT, CALM } = require('./lib');
const SHOTS = OUT;
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const check = (name, ok, info = '') => { results.push([name, !!ok]); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${info ? ' – ' + info : ''}`); };
const clean = (s) => (s || '').replace(/ /g, ' ').trim();

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'], ...CALM, acceptDownloads: true, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));

  const now = await page.evaluate(() => new Date().toISOString());
  const [Y, M] = [Number(now.slice(0, 4)), Number(now.slice(5, 7))]; // Test läuft im November 2026
  const ym = (y, m) => `${y}-${String(m).padStart(2, '0')}`;
  const cur = ym(Y, M);
  const prev = M === 1 ? ym(Y - 1, 12) : ym(Y, M - 1);

  await page.goto(APP);
  await page.waitForSelector('.page-title');
  const balance = async () => clean(await page.textContent('[data-k="hours-balance"]'));
  check('Übersicht: Karte Überstunden leer', (await balance()) === '0,00 Std.' && (await page.textContent('.hours-card')).includes('Noch kein Monat'), await balance());

  // Tab Stunden
  await page.click('#tabs a[data-route="stunden"]');
  await page.waitForSelector('#hours-add');
  check('Stunden: Erklärung bei leerem Stand', (await page.textContent('#view')).includes('So funktioniert'));
  check('+-Knopf heißt "Monat erfassen"', (await page.getAttribute('#fab', 'aria-label')) === 'Monat erfassen');
  await page.screenshot({ path: path.join(SHOTS, '10-stunden-leer.png') });

  async function fillMonth({ month, worked, paid }) {
    await page.waitForSelector('#hours-worked');
    if (month) {
      await page.selectOption('#hours-year', month.slice(0, 4));
      await page.selectOption('#hours-month', month.slice(5));
    }
    if (worked != null) {
      const [wh, wm = ''] = worked.split(':');
      await page.fill('#hours-worked', wh);
      await page.fill('#hours-worked-min', wm);
    }
    if (paid != null) await page.fill('#hours-paid', paid);
  }
  const saveSheet = async () => { await page.click('.sheet .round-btn.confirm'); await page.waitForSelector('.sheet', { state: 'detached' }); };

  // 1. Erster Monat über den +-Knopf: Vorschlag = Vormonat
  await page.click('#fab');
  await page.waitForSelector('#hours-worked');
  const suggested = `${await page.inputValue('#hours-year')}-${await page.inputValue('#hours-month')}`;
  check('Vorschlag: Vormonat', suggested === prev, suggested);
  check('Fokus auf "gearbeitet"', await page.evaluate(() => document.activeElement?.id === 'hours-worked'));
  // Fehler ohne Eingabe
  await page.click('.sheet .round-btn.confirm');
  check('Fehler ohne Stunden', (await page.textContent('.form-error')).includes('gearbeiteten Stunden'));
  await fillMonth({ worked: '172:30', paid: '160' });
  check('Gearbeitet als Kommazahl daneben', clean(await page.textContent('.worked-eq')) === '= 172,50 Std.', clean(await page.textContent('.worked-eq')));
  check('Vorschau', clean(await page.textContent('.hours-preview')).includes('+12,50 Std.') && !clean(await page.textContent('.hours-preview')).includes('null'), clean(await page.textContent('.hours-preview')));
  await page.screenshot({ path: path.join(SHOTS, '11-stunden-formular.png') });
  await saveSheet();
  check('Stand nach 1. Monat', (await balance()) === '+12,50 Std.', await balance());

  // 2. Nächster Monat: aktueller Monat, alle Felder leer
  await page.click('#fab');
  await page.waitForSelector('#hours-worked');
  const s2 = `${await page.inputValue('#hours-year')}-${await page.inputValue('#hours-month')}`;
  check('Vorschlag: laufender Monat', s2 === cur, s2);
  const empty = await page.$$eval('.sheet input', (els) => els.map((e) => `${e.id}=${e.value}`).join());
  check('Alle Felder leer, nichts vom Vormonat übernommen', empty === 'hours-worked=,hours-worked-min=,hours-paid=,hours-azk=', empty);
  // Formular ohne Hinweistexte und Notiz; beim Tippen erscheint die Kommazahl rechts neben der Beschriftung – nichts springt
  const layout = () => page.evaluate(() => ({ hints: document.querySelectorAll('.sheet .hint').length, top: Math.round(document.getElementById('hours-paid').getBoundingClientRect().top),
    labels: [...document.querySelectorAll('.sheet .lbl')].map((e) => e.textContent).join('|') }));
  const before = await layout();
  const kv = async () => clean(await page.$$eval('.hours-preview .kv', (els) => els.map((e) => [...e.children].map((c) => c.textContent).join(' ')).join('|')));
  const [box0, height0] = [await kv(), await page.$eval('.hours-preview', (e) => e.offsetHeight)];
  await fillMonth({ worked: '150', paid: '160' });
  const after = await layout();
  const height1 = await page.$eval('.hours-preview', (e) => e.offsetHeight);
  check('Vorschau: Zeilen von Anfang an, Kasten bleibt gleich hoch', box0 === 'Überstunden –|Stand danach –' && (await kv()).includes('−10,00 Std.|Stand danach') && height0 === height1, `${box0} → ${await kv()}, ${height0} → ${height1}`);
  check('Formular aufgeräumt', before.hints === 0 && before.labels === 'Monat|Gearbeitet|Ausbezahlt|Vom AZK ausbezahlt', JSON.stringify(before));
  check('Beim Tippen springt nichts', before.top === after.top && clean(await page.textContent('.worked-eq')) === '= 150,00 Std.', `${before.top} → ${after.top}`);
  await saveSheet();
  check('Stand mit Minus-Monat', (await balance()) === '+2,50 Std.', await balance());

  // 3. Monat mit Lücke: zwei Monate vor dem Vormonat
  const gapMonth = ym(Y, M - 3); // August, September fehlt dann
  const missing = ym(Y, M - 2);
  await page.click('#hours-add');
  await fillMonth({ month: gapMonth, worked: '165', paid: '160' });
  await saveSheet();
  check('Stand mit drittem Monat', (await balance()) === '+7,50 Std.', await balance());
  check('Hinweis auf fehlenden Monat', clean(await page.textContent('#hours-missing')).includes('fehlt noch'), clean(await page.textContent('#hours-missing')));
  check('Fehlender Monat in der Liste', (await page.$$('.hours-row.missing')).length === 1);
  await page.screenshot({ path: path.join(SHOTS, '12-stunden.png'), fullPage: true });

  // Übersicht zeigt Stand und Lücke
  await page.click('#tabs a[data-route="uebersicht"]');
  await page.waitForSelector('#ov-month'); // .hours-card gibt es auch auf der Stundenseite
  check('Übersicht: Stand', (await balance()) === '+7,50 Std.');
  check('Übersicht: Lücke', !!(await page.$('#hours-missing')));
  check('+-Knopf heißt wieder "Neue Buchung"', (await page.getAttribute('#fab', 'aria-label')) === 'Neue Buchung');
  await page.screenshot({ path: path.join(SHOTS, '13-uebersicht-stunden.png') });
  // Lücke antippen → Formular für genau diesen Monat
  await page.click('#hours-missing');
  await page.waitForSelector('#hours-worked');
  check('Lücke öffnet richtigen Monat', `${await page.inputValue('#hours-year')}-${await page.inputValue('#hours-month')}` === missing);
  await fillMonth({ worked: '160', paid: '160' });
  await saveSheet();
  check('Lücke geschlossen', !(await page.$('#hours-missing')));

  // Monat wählen, den es schon gibt → wird geladen (bearbeiten)
  await page.click('.hours-card');
  await page.waitForSelector('#hours-add');
  await page.click('#hours-add');
  await fillMonth({ month: prev });
  check('Vorhandener Monat wird geladen', (await page.inputValue('#hours-worked')) === '172' && (await page.inputValue('#hours-worked-min')) === '30'
    && (await page.textContent('#sheet-title')).includes('bearbeiten'));
  await page.click('.sheet .sheet-bar .round-btn:first-child'); // nichts geändert → keine Rückfrage
  await page.waitForSelector('.sheet', { state: 'detached' });

  // Bearbeiten über die Liste: Monat fest, Wert ändern
  await page.click(`.hours-row:not(.missing) >> nth=1`); // zweitneuester = Vormonat
  await page.waitForSelector('#hours-worked');
  check('Bearbeiten: Monat nur in der Überschrift', !(await page.$('#hours-month')) && (await page.textContent('#sheet-title')).includes('bearbeiten'));
  check('Bearbeiten: ohne Hinweistexte', (await page.$$('.sheet .hint')).length === 0);
  check('Bearbeiten: Werte geladen', (await page.inputValue('#hours-paid')) === '160,00');
  await page.fill('#hours-worked', '170');
  await page.fill('#hours-worked-min', '');
  await saveSheet();
  check('Stand nach Änderung', (await balance()) === '+5,00 Std.', await balance());

  // Löschen (laufender Monat)
  await page.click('.hours-row:not(.missing) >> nth=0');
  await page.waitForSelector('#hours-worked');
  await page.click('.sheet button:has-text("Monat löschen")');
  await page.click('dialog .btn.danger');
  await page.waitForSelector('.sheet', { state: 'detached' });
  check('Stand nach Löschen', (await balance()) === '+15,00 Std.', await balance());

  // Einstellungen: Übertrag und Anzeige
  await page.click('.settings-btn');
  await page.click('#nav-hours');
  await page.fill('#set-hours-start', '-2,5');
  await page.press('#set-hours-start', 'Enter');
  await page.waitForTimeout(300);
  check('Übertrag gespeichert', (await page.inputValue('#set-hours-start')) === '-2,50', await page.inputValue('#set-hours-start'));
  await page.click('.sheet .sheet-bar .round-btn');
  check('Einstellungen zeigen Übertrag', clean(await page.textContent('#nav-hours')).includes('−2,50 Std.'), clean(await page.textContent('#nav-hours')));
  await page.click('#tabs a[data-route="stunden"]');
  await page.waitForSelector('[data-k="hours-balance"]');
  check('Stand mit Übertrag', (await balance()) === '+12,50 Std.', await balance());
  // Eingabe mit Doppelpunkt
  await page.click('#fab');
  await fillMonth({ month: cur, worked: '161:15', paid: '160' });
  check('Vorschau 161:15 → +1,25', clean(await page.textContent('.hours-preview')).includes('+1,25 Std.'), clean(await page.textContent('.hours-preview')));
  await saveSheet();
  check('Stand nach Std.:Min.-Eingabe', (await balance()) === '+13,75 Std.', await balance());
  // Das Diagramm wird erst gezeichnet, wenn seine Breite feststeht
  check('Diagramm', !!(await page.waitForSelector('.chart-svg .bar-plus', { state: 'attached', timeout: 3000 }).catch(() => null)));
  // Ausgeglichene Monate: schmaler violetter Strich. Mit Beispielmonaten: 0 und 12 Sekunden (angezeigt 0,00 Std.) = Strich,
  // ±0,05 Std. = Säule in Mindesthöhe, nicht erfasst = leer
  const even = await page.evaluate(async () => {
    const { hoursChart } = await import('./js/views/charts.js');
    const { formatHours } = await import('./js/hours.js');
    const row = (month, diff, azk = 0) => ({ month, diff, azk, balance: diff - azk, rec: { workedSec: 576000 + diff, paidSec: 576000 } });
    const rows = [row('2026-01', 0), row('2026-02', 12), row('2026-03', 180), row('2026-04', -180), row('2026-05', 57600), row('2026-06', -36000, 3600)];
    const el = hoursChart(rows, { year: 2026, fmt: (x, signed) => formatHours(x, { signed }) });
    document.getElementById('view').append(el);
    while (!el.querySelector('.chart-hit')) await new Promise((r) => { setTimeout(r, 20); });
    // Form einer Säule: abgerundet am freien Ende, eckig an der Nulllinie? (Punkte knapp innerhalb der Ecken)
    const shape = (cls) => {
      const b = [...el.querySelectorAll(cls)].pop(); const { x, y, width, height } = b.getBBox();
      const inside = (dy) => [x + 0.4, x + width - 0.4].map((px) => b.isPointInFill(new DOMPoint(px, y + dy))).join();
      return `${inside(0.4)}|${inside(height - 0.4)}`;
    };
    const at = (cls) => [...el.querySelectorAll(cls)].map((b) => `${b.style.getPropertyValue('--m').trim()}:${Math.round(b.getBBox().height * 10) / 10}`).join(' ');
    const out = { even: at('.bar-even'), plus: at('.bar-plus').split(' ')[0], minus: at('.bar-minus'), bars: el.querySelectorAll('[class^="bar-"]').length };
    el.querySelector('.chart-hit').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    out.plusShape = shape('.bar-plus');
    out.minusShape = shape('.bar-minus');
    // Werte-Kasten: je Monat Zeilen als „Bezeichnung Zahl“, rechte Kanten der Zahlen, Höhe
    const box = (i) => {
      el.querySelectorAll('.chart-hit')[i].dispatchEvent(new MouseEvent('click', { bubbles: true }));
      const rows = [...el.querySelectorAll('.chart-tip-row')];
      return { title: el.querySelector('.chart-tip-title').textContent, rows: rows.map((x) => [...x.children].map((y) => y.textContent).join(' ')),
        edges: new Set(rows.map((x) => Math.round(x.lastChild.getBoundingClientRect().right * 2))).size, one: rows.every((x) => x.children.length === 2),
        tint: rows.map((x) => (x.querySelector('.neg') ? '-' : x.querySelector('.pos') ? '+' : '0')).join(''), height: el.querySelector('.chart-tip').offsetHeight };
    };
    out.may = box(4); out.june = box(5); out.july = box(6);
    out.stripe = getComputedStyle(el.querySelector('.bar-even')).fill;
    out.legend = [...el.querySelectorAll('.chart-legend-item')].map((x) => x.textContent).join(' ');
    el.remove();
    return out;
  });
  check('Diagramm: ausgeglichene Monate mit schmalem violetten Strich, auch bei angezeigten 0,00 Std.', even.even === '0:3 1:3' && even.stripe === 'rgb(91, 69, 230)', JSON.stringify(even));
  check('Diagramm: kleine Abweichungen bleiben sichtbar, nicht erfasste Monate leer', even.plus === '2:3' && even.minus.startsWith('3:3 ') && even.bars === 6);
  check('Diagramm: Plus oben und Minus unten gleich abgerundet, an der Nulllinie eckig', even.plusShape === 'false,false|true,true' && even.minusShape === 'true,true|false,false', `${even.plusShape} / ${even.minusShape}`);
  check('Diagramm: Legende „Plus Minus ausgeglichen“', even.legend === 'Plus Minus ausgeglichen', even.legend);
  check('Werte: Aufbau wie die Rechnung', clean(even.may.rows.join('|')) === 'Gearbeitet 176,00 Std.|Ausbezahlt 160,00 Std.|Überstunden +16,00 Std.|Vom AZK ausbezahlt –|Stand danach +16,00 Std.' && even.may.tint === '00+00', even.may.rows.join('|'));
  check('Werte: Überstunden in Rot (Plus: grün), AZK und Stand ohne Farbe', clean(even.june.rows.slice(2).join('|')) === 'Überstunden −10,00 Std.|Vom AZK ausbezahlt −1,00 Std.|Stand danach −11,00 Std.' && even.june.tint === '00-00', even.june.rows.join('|'));
  check('Werte: nicht erfasster Monat', even.july.title === 'Juli 2026nicht erfasst' && even.july.rows.every((x) => x.endsWith(' –')), even.july.title);
  const boxes = [even.may, even.june, even.july];
  check('Werte: Zahlen rechtsbündig, ohne farbige Quadrate, Kasten immer gleich hoch', boxes.every((b) => b.edges === 1 && b.one && b.height === boxes[0].height), boxes.map((b) => `${b.edges}/${b.height}`).join(' '));
  await page.screenshot({ path: path.join(SHOTS, '14-stunden-hm.png'), fullPage: true });

  // Export
  // Export wie unter Finanzen: „Exportieren“ im Kasten „Aktueller Stand“, dann PDF oder CSV wählen
  for (const label of ['PDF-Übersicht', 'Monate als CSV']) {
    await page.click('#hours-export');
    await page.waitForSelector('dialog[open]');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click(`dialog[open] button:has-text("${label}")`)]);
    const file = path.join(SHOTS, dl.suggestedFilename());
    await dl.saveAs(file);
    if (label === 'Monate als CSV') {
      const csv = fs.readFileSync(file, 'utf8');
      console.log(csv.trim());
      check('CSV Überstunden', csv.includes('Übertrag;;;;;-2,50') && csv.includes('161,25;160,00;1,25;0,00;13,75'));
    } else {
      check('PDF Überstunden', fs.readFileSync(file).slice(0, 4).toString() === '%PDF', dl.suggestedFilename());
    }
  }

  // Backup → zweites Gerät
  await page.click('.settings-btn');
  const [dl] = await Promise.all([
    page.waitForEvent('download'),
    (async () => { await page.click('button:has-text("Backup erstellen")'); await page.click('dialog button:has-text("Herunterladen")'); })(),
  ]);
  const backupPath = path.join(SHOTS, 'stunden-backup.json');
  await dl.saveAs(backupPath);
  const backup = JSON.parse(fs.readFileSync(backupPath, 'utf8'));
  check('Backup enthält Monate und Übertrag (Sekunden)', backup.hours.length === 4 && backup.settings.hoursStartSec === -9000 && !('hoursFormat' in backup.settings)
    && backup.hours.every((x) => Number.isInteger(x.workedSec) && !('workedMinutes' in x)));

  const ctx2 = await browser.newContext({ ...devices['iPhone 13'], ...CALM, acceptDownloads: true, locale: 'de-DE' });
  const page2 = await ctx2.newPage();
  page2.on('pageerror', (e) => errors.push(String(e)));
  await page2.goto(APP + '#/einstellungen');
  await page2.waitForSelector('.page-title');
  await page2.setInputFiles('input[type=file][accept*="json"]', backupPath);
  await page2.click('dialog button:has-text("Zusammenführen")');
  await page2.waitForSelector('dialog h2:has-text("Backup eingespielt")');
  check('Import meldet Monate', (await page2.textContent('dialog')).includes('4 Monate neu oder aktualisiert'), clean(await page2.textContent('dialog .dlg-text')));
  await page2.click('dialog button');
  await page2.click('#tabs a[data-route="stunden"]');
  await page2.waitForSelector('[data-k="hours-balance"]');
  check('Zweites Gerät: gleicher Stand', clean(await page2.textContent('[data-k="hours-balance"]')) === '+13,75 Std.');

  // Auf Gerät 2 einen Monat ändern, zurück auf Gerät 1 zusammenführen → Neueres gewinnt
  await page2.click(`.hours-row:not(.missing) >> nth=0`);
  await page2.waitForSelector('#hours-worked');
  await page2.fill('#hours-worked', '170');
  await page2.fill('#hours-worked-min', '');
  await page2.click('.sheet .round-btn.confirm');
  await page2.waitForSelector('.sheet', { state: 'detached' });
  await page2.click('.settings-btn');
  const [dl2] = await Promise.all([
    page2.waitForEvent('download'),
    (async () => { await page2.click('button:has-text("Backup erstellen")'); await page2.click('dialog button:has-text("Herunterladen")'); })(),
  ]);
  const backup2 = path.join(SHOTS, 'stunden-backup-2.json');
  await dl2.saveAs(backup2);
  await page.setInputFiles('input[type=file][accept*="json"]', backup2);
  await page.click('dialog button:has-text("Zusammenführen")');
  await page.waitForSelector('dialog h2:has-text("Backup eingespielt")');
  check('Zusammenführen: 1 Monat aktualisiert', (await page.textContent('dialog')).includes('1 Monat neu oder aktualisiert'), clean(await page.textContent('dialog .dlg-text')));
  await page.click('dialog button');
  await page.click('#tabs a[data-route="stunden"]');
  await page.waitForSelector('[data-k="hours-balance"]');
  check('Gerät 1 übernimmt Änderung', (await balance()) === '+22,50 Std.', await balance());

  // Dunkel
  await page.click('.settings-btn');
  await page.click('button:has-text("Dunkel")');
  await page.click('#tabs a[data-route="stunden"]');
  await page.screenshot({ path: path.join(SHOTS, '15-stunden-dunkel.png'), fullPage: true });

  check('keine Fehler in der Konsole', errors.length === 0, errors.join(' | '));
  await browser.close();
  const failed = results.filter(([, ok]) => !ok).length;
  console.log(failed ? `${failed} fehlgeschlagen` : 'alle Prüfungen bestanden');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
