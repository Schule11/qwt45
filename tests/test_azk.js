// Ende-zu-Ende-Test: Überstunden mit Auszahlung vom Arbeitszeitkonto (AZK).
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');

const { APP, BASE, ROOT, OUT, CALM } = require('./lib');
const SHOTS = OUT;
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const check = (name, ok, info = '') => { results.push([name, !!ok]); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${info ? ' – ' + info : ''}`); };
const clean = (s) => (s || '').replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
const flat = (s) => clean(s).replace(/ /g, ''); // Texte ohne Leerzeichen vergleichen

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'], ...CALM, acceptDownloads: true, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.clock.setFixedTime(new Date('2026-11-23T10:00:00+01:00'));
  await page.goto(APP + '#/stunden');
  await page.waitForSelector('#hours-add');
  const balance = async () => clean(await page.textContent('[data-k="hours-balance"]'));

  async function month({ ym, worked, paid, azk = null }) {
    await page.click('#hours-add');
    await page.waitForSelector('#hours-worked');
    await page.selectOption('#hours-year', ym.slice(0, 4));
    await page.selectOption('#hours-month', ym.slice(5));
    const [wh, wm = ''] = worked.split(':');
    await page.fill('#hours-worked', wh);
    await page.fill('#hours-worked-min', wm);
    await page.fill('#hours-paid', paid);
    if (azk != null) await page.fill('#hours-azk', azk);
  }
  const save = async () => { await page.click('.sheet .round-btn.confirm'); await page.waitForSelector('.sheet form', { state: 'detached' }); };

  // Oktober: 172,5 gearbeitet, 160 ausbezahlt, 10 vom AZK → Überstunden +12,5, Stand +2,5
  await month({ ym: '2026-10', worked: '172:30', paid: '160', azk: '10' });
  const prev = clean(await page.textContent('.hours-preview'));
  check('Vorschau: Überstunden', flat(prev).includes(flat('Überstunden Oktober +12,50 Std.')), prev);
  check('Vorschau: AZK', flat(prev).includes(flat('Vom AZK ausbezahlt −10,00 Std.')), prev);
  check('Vorschau: Stand', flat(prev).includes(flat('Stand Ende Oktober 2026 +2,50 Std.')), prev);
  await page.screenshot({ path: path.join(SHOTS, '30-azk-formular.png') });
  await save();
  check('Stand nach Oktober', (await balance()) === '+2,50 Std.', await balance());

  // September ohne AZK (Feld leer)
  await month({ ym: '2026-09', worked: '165', paid: '160' });
  check('Vorschau ohne AZK', !clean(await page.textContent('.hours-preview')).includes('AZK'));
  await save();
  check('Stand mit September davor', (await balance()) === '+7,50 Std.', await balance());

  // Monatszeile Oktober
  const octRow = clean(await page.textContent('.hours-row:has-text("Oktober")'));
  check('Zeile Oktober: Überstunden, AZK, Stand', octRow.includes('+12,50 Std.') && octRow.includes('AZK −10,00 Std.') && octRow.includes('Stand +7,50 Std.'), octRow);
  const sepRow = clean(await page.textContent('.hours-row:has-text("September")'));
  check('Zeile September ohne AZK', !sepRow.includes('AZK') && sepRow.includes('Stand +5,00 Std.'), sepRow);

  // Jahreskasten
  const year = clean(await page.textContent('#hours-year-card'));
  check('Jahr: Überstunden', flat(year).includes(flat('Überstunden im Jahr +17,50 Std.')), year);
  check('Jahr: AZK', flat(year).includes(flat('Vom AZK ausbezahlt −10,00 Std.')), year);
  check('Jahr: Stand', flat(year).includes(flat('Stand bisher +7,50 Std.')), year);
  await page.screenshot({ path: path.join(SHOTS, '31-azk-stunden.png'), fullPage: true });

  // Bearbeiten: AZK geladen, ändern auf 12,5 → Stand +5
  await page.click('.hours-row:has-text("Oktober")');
  await page.waitForSelector('#hours-azk');
  check('AZK beim Bearbeiten geladen', (await page.inputValue('#hours-azk')) === '10,00');
  await page.fill('#hours-azk', 'abc');
  check('Ungültiger AZK: Hinweis in der Vorschau', clean(await page.textContent('.hours-preview')).includes('Bitte beim AZK eine Kommazahl'));
  await page.click('.sheet .round-btn.confirm');
  check('Ungültiger AZK: Fehler beim Speichern', clean(await page.textContent('.form-error')).includes('AZK'));
  await page.fill('#hours-azk', '12,5');
  await save();
  check('Stand nach AZK-Änderung', (await balance()) === '+5,00 Std.', await balance());

  // Älterer Eintrag ohne AZK-Feld (wie vor dem Update) zählt als 0
  await page.evaluate(() => new Promise((res) => {
    const r = indexedDB.open('haushaltsbuch');
    r.onsuccess = () => {
      const tx = r.result.transaction('hours', 'readwrite');
      tx.objectStore('hours').put({ id: 'h-2026-08', month: '2026-08', workedSec: 168 * 3600, paidSec: 160 * 3600, note: '', createdAt: '2026-09-01T08:00:00.000Z', updatedAt: '2026-09-01T08:00:00.000Z' });
      tx.oncomplete = () => { r.result.close(); res(); };
    };
  }));
  await page.reload();
  await page.waitForSelector('[data-k="hours-balance"]');
  check('Alter Eintrag ohne AZK zählt als 0', (await balance()) === '+13,00 Std.', await balance());
  await page.click('.hours-row:has-text("August")');
  await page.waitForSelector('#hours-azk');
  check('Alter Eintrag: AZK-Feld leer', (await page.inputValue('#hours-azk')) === '');
  await page.click('.sheet .sheet-bar .round-btn:first-child');
  await page.waitForSelector('.sheet form', { state: 'detached' });

  // Übersicht zeigt denselben Stand
  await page.click('#tabs a[data-route="uebersicht"]');
  await page.waitForSelector('[data-k="hours-balance"]');
  check('Übersicht: gleicher Stand', (await balance()) === '+13,00 Std.', await balance());

  // CSV
  await page.click('#tabs a[data-route="stunden"]');
  await page.waitForSelector('#hours-export');
  await page.click('#hours-export');
  await page.waitForSelector('dialog[open]');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('dialog[open] button:has-text("Monate als CSV")')]);
  const csvPath = path.join(SHOTS, 'azk.csv');
  await dl.saveAs(csvPath);
  const csv = fs.readFileSync(csvPath, 'utf8');
  check('CSV: AZK-Spalte', csv.includes('Vom AZK ausbezahlt (Std.)') && csv.includes('Oktober 2026;172,50;160,00;12,50;12,50;13,00\r\n'), csv.split('\r\n').slice(0, 5).join(' | '));
  // PDF
  await page.click('#hours-export');
  await page.waitForSelector('dialog[open]');
  const [dl2] = await Promise.all([page.waitForEvent('download'), page.click('dialog[open] button:has-text("PDF-Übersicht")')]);
  const pdfPath = path.join(SHOTS, 'azk.pdf');
  await dl2.saveAs(pdfPath);
  check('PDF erzeugt', fs.readFileSync(pdfPath).slice(0, 4).toString() === '%PDF');

  // Backup: Format 3 mit AZK; auf zweitem Gerät gleicher Stand; altes Backup (Format 2) ohne AZK lesbar
  await page.click('.settings-btn');
  const [dl3] = await Promise.all([
    page.waitForEvent('download'),
    (async () => { await page.click('button:has-text("Backup erstellen")'); await page.click('dialog button:has-text("Herunterladen")'); })(),
  ]);
  const bPath = path.join(SHOTS, 'azk-backup.json');
  await dl3.saveAs(bPath);
  const backup = JSON.parse(fs.readFileSync(bPath, 'utf8'));
  check('Backup Format 4 mit AZK in Sekunden', backup.format === 4 && backup.hours.find((x) => x.month === '2026-10').azkSec === 12.5 * 3600);
  // Echtes altes Backup (Format 3): Stunden in Minuten, ohne AZK, Übertrag in Minuten
  const { hoursStartSec, ...oldSettings } = backup.settings;
  const oldBackup = {
    ...backup,
    format: 3,
    settings: { ...oldSettings, hoursStartMinutes: 0, hoursFormat: 'decimal' },
    hours: backup.hours.map(({ workedSec, paidSec, azkSec, ...rest }) => ({ ...rest, workedMinutes: workedSec / 60, paidMinutes: paidSec / 60 })),
  };
  const oldPath = path.join(SHOTS, 'azk-backup-alt.json');
  fs.writeFileSync(oldPath, JSON.stringify(oldBackup));

  for (const [file, expect, label] of [[bPath, '+13,00 Std.', 'neues Backup'], [oldPath, '+25,50 Std.', 'altes Backup ohne AZK']]) {
    const c = await browser.newContext({ ...devices['iPhone 13'], ...CALM, locale: 'de-DE' });
    const p = await c.newPage();
    p.on('pageerror', (e) => errors.push(String(e)));
    await p.goto(APP + '#/einstellungen');
    await p.waitForSelector('.page-title');
    await p.setInputFiles('input[type=file][accept*="json"]', file);
    await p.click('dialog button:has-text("Zusammenführen")');
    await p.waitForSelector('dialog h2:has-text("Backup eingespielt")');
    await p.click('dialog button');
    await p.click('#tabs a[data-route="stunden"]');
    await p.waitForSelector('[data-k="hours-balance"]');
    const got = clean(await p.textContent('[data-k="hours-balance"]'));
    check(`Zweites Gerät, ${label}`, got === expect, got);
    await c.close();
  }

  check('keine Fehler in der Konsole', errors.length === 0, errors.join(' | '));
  await browser.close();
  const failed = results.filter(([, ok]) => !ok).length;
  console.log(failed ? `${failed} fehlgeschlagen` : 'alle Prüfungen bestanden');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
