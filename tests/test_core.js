// Ende-zu-Ende-Test der Kernfunktionen (Buchungen, Auswertung, Kategorien, Backup).
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');

const { APP, BASE, ROOT, OUT, CALM } = require('./lib');
const SHOTS = OUT;
fs.mkdirSync(SHOTS, { recursive: true });

const results = [];
const check = (name, ok, info = '') => { results.push([name, !!ok]); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${info ? ' – ' + info : ''}`); };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'], ...CALM, acceptDownloads: true, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));

  await page.goto(APP);
  await page.waitForSelector('.page-title');
  await page.screenshot({ path: path.join(SHOTS, '01-uebersicht-leer.png') });


  // Reiter "Finanzen" und darin eine Ansicht wählen (buchungen | monat | jahr)
  async function finanzen(mode) {
    await page.click('#tabs a[data-route="finanzen"]');
    await page.waitForSelector('.period-switch');
    const sel = '.period-switch button[data-mode="' + mode + '"]';
    if ((await page.getAttribute(sel, 'aria-pressed')) !== 'true') await page.click(sel);
    await page.waitForSelector(sel + '[aria-pressed="true"]');
  }
  // Filter-Fenster öffnen, etwas einstellen, schließen
  async function setFilter(fn) {
    await page.click('#filter-open');
    await page.waitForSelector('#filter-apply');
    await fn();
    await page.click('#filter-apply');
    await page.waitForSelector('#filter-apply', { state: 'detached' });
  }

  // --- Ausgabe erfassen ---
  async function addBooking({ type, amount, category, desc, date }) {
    await page.click('#fab');
    await page.waitForSelector('.sheet form');
    if (type) await page.click(`.sheet .segmented button.${type}`);
    await page.fill('#amount', amount);
    await page.click('#cat-picker-btn');
    await page.click(`#cat-picker-panel .picker-option:has-text("${category}")`);
    if (desc) await page.fill('#desc', desc);
    if (date) await page.fill('#date', date);
    await page.click('.sheet .round-btn.confirm');
    await page.waitForSelector('.sheet', { state: 'detached' });
  }
  const today = await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
  const year = Number(today.slice(0, 4));

  // Standard ist "Ausgabe"
  await page.click('#fab');
  await page.waitForSelector('.sheet form');
  check('Formular startet mit Ausgabe', await page.$eval('.sheet .segmented button.expense', (b) => b.getAttribute('aria-pressed')) === 'true');
  check('Betragsfeld hat Fokus', await page.evaluate(() => document.activeElement?.id === 'amount'));
  await page.screenshot({ path: path.join(SHOTS, '02-formular.png') });
  // Speichern ohne Kategorie → Fehler
  await page.fill('#amount', '12,30');
  await page.click('.sheet .round-btn.confirm');
  check('Fehler ohne Kategorie', (await page.textContent('.form-error')).includes('Kategorie'));
  await page.click('.sheet .sheet-bar .round-btn:first-child');
  await page.click('dialog .btn.danger'); // verwerfen
  await page.waitForSelector('.sheet', { state: 'detached' });

  await addBooking({ amount: '45,50', category: 'Lebensmittel', desc: 'Wocheneinkauf' });
  await addBooking({ type: 'income', amount: '2.500', category: 'Gehalt', desc: 'Gehalt' });
  await addBooking({ type: 'expense', amount: '850', category: 'Miete & Wohnen', desc: 'Miete' });
  // Buchung im Vorjahr und im Januar
  await addBooking({ type: 'expense', amount: '100', category: 'Kleidung', desc: 'Jacke', date: `${year - 1}-12-15` });
  await addBooking({ type: 'income', amount: '2400', category: 'Gehalt', date: `${year - 1}-12-28` });

  const kpi = await page.$$eval('#ov-month [data-k], #ov-year [data-k]', (els) => Object.fromEntries(els.map((e) => [e.dataset.k, e.textContent.replace(/\u00a0/g, ' ')])));
  check('Übersicht Monat Ausgaben', kpi['month-expense'] === '−895,50 €', kpi['month-expense']);
  check('Übersicht Monat Einnahmen', kpi['month-income'] === '+2.500,00 €', kpi['month-income']);
  check('Übersicht Monat Saldo', kpi['month-balance'] === '+1.604,50 €', kpi['month-balance']);
  await page.screenshot({ path: path.join(SHOTS, '03-uebersicht.png') });

  // --- Buchungen ---
  await finanzen('buchungen');
  await page.waitForSelector('.list-card[data-month]');
  const rows = await page.$$eval('#view .row', (els) => els.length);
  check('Buchungsliste: alle Jahre (5 Buchungen)', rows === 5, String(rows));
  check('Kein Filter aktiv: keine Schilder, kein Zähler', !(await page.$('.filter-pill')) && (await page.textContent('.filter-badge')) === '');
  await setFilter(async () => {
    await page.selectOption('#filter-year', String(year));
    check('Filter-Knopf zählt Treffer', (await page.textContent('#filter-apply')) === '3 Buchungen anzeigen', await page.textContent('#filter-apply'));
  });
  check('Jahresfilter: 3 Buchungen', (await page.$$eval('#view .row', (els) => els.length)) === 3);
  check('Schild für das Jahr', (await page.textContent('.filter-pill[data-key="year"] .filter-pill-name')) === String(year));
  await setFilter(async () => { await page.click('.type-filter button[data-type="expense"]'); });
  check('Zähler am Filter-Knopf', (await page.textContent('.filter-badge')) === '2');
  // Mit Filter: alle Treffer in einem Kasten, oben Anzahl und Summe
  check('Filter: ein Kasten mit Anzahl', (await page.$$('#view section.card')).length === 1 && (await page.textContent('#search-results .ov-title')) === '2 Buchungen', await page.textContent('#search-results .ov-title'));
  check('Filter Ausgaben: Summe', (await page.textContent('[data-k="results-sum"]')).includes('−895,50'), await page.textContent('[data-k="results-sum"]'));
  await page.screenshot({ path: path.join(SHOTS, '04-buchungen.png') });
  // Bearbeiten
  await page.click('#view .row:has-text("Wocheneinkauf")');
  await page.waitForSelector('.sheet form');
  check('Bearbeiten: Titel', (await page.textContent('#sheet-title')) === 'Ausgabe bearbeiten');
  await page.fill('#amount', '50');
  await page.click('.sheet .round-btn.confirm');
  await page.waitForSelector('.sheet', { state: 'detached' });
  check('Bearbeiten gespeichert', (await page.textContent('[data-k="results-sum"]')).includes('−900,00'), await page.textContent('[data-k="results-sum"]'));

  // --- Auswertung: Monat ---
  await finanzen('monat');
  const monthStats = await page.$$eval('.stat-value', (els) => els.map((e) => e.textContent.replace(/\u00a0/g, ' ')));
  check('Auswertung Monat', JSON.stringify(monthStats) === JSON.stringify(['+2.500,00 €', '−900,00 €', '+1.600,00 €']), JSON.stringify(monthStats));
  check('Ausgaben-Ring gezeichnet (2 Teile)', (await page.$$('.expense-card .ring-seg')).length === 2, String((await page.$$('.expense-card .ring-seg')).length));
  check('Einnahmen-Ring gezeichnet (1 Teil)', (await page.$$('.income-card .ring-seg')).length === 1, String((await page.$$('.income-card .ring-seg')).length));
  // Seit 1.17.1: Summe in ganzen Euro, rot mit Minus (wie die Ausgaben überall)
  check('Ring-Mitte: Summe Ausgaben', (await page.textContent('.ring-value')).replace(/\u00a0/g, ' ') === '−900 €', await page.textContent('.ring-value'));
  await page.click('.ring-wrap', { position: { x: 112, y: 14 } }); // oben auf dem Ring (erster Teil)
  check('Ring antippen zeigt Kategorie', (await page.textContent('.ring-label')).includes('%'), await page.textContent('.ring-label'));
  check('Farbige Symbol-Kacheln in der Liste', (await page.$$('.expense-card .cat-tile[data-color]')).length === 2);
  // Blättern: zurück in den Vormonat und wieder vor
  const monthBefore = await page.$eval('.period-label', (e) => e.dataset.value);
  await page.click('.nav-arrow >> nth=0');
  await page.waitForFunction((m) => document.querySelector('.period-label')?.dataset.value !== m, monthBefore);
  check('‹ blättert in den Vormonat', (await page.$eval('.period-label', (e) => e.dataset.value)) < monthBefore);
  await page.click('.nav-arrow >> nth=1');
  await page.waitForFunction((m) => document.querySelector('.period-label')?.dataset.value === m, monthBefore);
  check('› blättert zurück', (await page.$eval('.period-label', (e) => e.dataset.value)) === monthBefore);
  check('› am letzten Monat gesperrt', await page.$$eval('.nav-arrow', (bs) => bs[1].disabled));
  const firstCat = await page.textContent('.report-row .report-name');
  check('Größte Ausgabe zuerst', firstCat === 'Miete & Wohnen', firstCat);
  await page.screenshot({ path: path.join(SHOTS, '05-auswertung-monat.png'), fullPage: true });
  // Kategorie antippen → Buchungen dieses Monats und dieser Kategorie
  await page.click('.report-row:has-text("Lebensmittel")');
  await page.waitForSelector('.filter-pill');
  check('Monatsfilter-Schild', !!(await page.$('.filter-pill[data-key="month"]')) && !!(await page.$('.filter-pill[data-key="category"]')));
  check('Gefiltert auf Kategorie', (await page.$$eval('#view .row', (els) => els.length)) === 1);
  await page.click('.filter-pill[data-key="month"] .pill-clear');
  check('Monatsfilter entfernt', !(await page.$('.filter-pill[data-key="month"]')) && !!(await page.$('.filter-pill[data-key="category"]')));

  // --- Auswertung: Jahr ---
  await finanzen('jahr');
  await page.waitForSelector('.chart-svg');
  check('Diagramm je Monat gezeichnet', (await page.$$('.chart-svg .bar-income')).length === 12);
  check('Kein Umschalter „Saldo im Verlauf“ mehr', !(await page.$('.chart-switch')) && !(await page.textContent('#view')).includes('Saldo im Verlauf'));
  check('Monatsliste', (await page.$$('.month-row')).length === 1);
  const monthRow = await page.$eval('.month-row', (r) => ({ sub: !!r.querySelector('.row-sub'), cls: r.querySelector('.amt').className, color: getComputedStyle(r.querySelector('.amt')).color, inc: getComputedStyle(document.documentElement).getPropertyValue('--income').trim() }));
  check('Monat: nur Saldo, grün bei Plus', !monthRow.sub && monthRow.cls.includes('pos'), JSON.stringify(monthRow));
  await page.screenshot({ path: path.join(SHOTS, '06-auswertung-jahr.png'), fullPage: true });
  // Export: PDF und CSV
  for (const label of ['PDF-Jahresübersicht', 'Buchungen als CSV', 'Summen als CSV']) {
    await page.click('.export-btn');
    await page.waitForSelector('dialog[open]');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click(`dialog button:has-text("${label}")`)]);
    await page.waitForSelector('dialog', { state: 'detached' });
    const file = path.join(SHOTS, dl.suggestedFilename());
    await dl.saveAs(file);
    const head = fs.readFileSync(file).slice(0, 8).toString('latin1');
    check(`Export ${label}`, label.startsWith('PDF') ? head.startsWith('%PDF') : fs.readFileSync(file, 'utf8').includes('Lebensmittel'), dl.suggestedFilename());
  }
  // Monat in der Tabelle antippen → Monatsansicht
  await page.click('.month-row');
  await page.waitForSelector('.period-label');
  await page.waitForSelector('.period-switch button[data-mode="monat"][aria-pressed="true"]');
  check('Monat aus Tabelle geöffnet', (await page.$eval('.period-switch button[aria-pressed="true"]', (b) => b.textContent)) === 'Monat');
  check('Nur drei Reiter', (await page.$$('#tabs a')).length === 3);
  check('Reiter Finanzen aktiv', (await page.getAttribute('#tabs a[data-route="finanzen"]', 'aria-current')) === 'page');
  // Alte Adresse wird noch verstanden
  await page.evaluate(() => { location.hash = '#/auswertung'; });
  await page.waitForSelector('.period-switch button[data-mode="monat"][aria-pressed="true"]');
  check('Alte Adresse #/auswertung führt zu Finanzen/Monat', true);

  // --- Kategorie anlegen ---
  await page.click('.settings-btn');
  await page.click('#nav-cat-expense');
  await page.click('.sheet button:has-text("+ Neue Kategorie")');
  await page.fill('#cat-name', 'Haustier');
  await page.click('.sheet:last-of-type .round-btn.confirm');
  await page.waitForTimeout(200);
  check('Kategorie angelegt', (await page.textContent('.sheet .rows')).includes('Haustier'));
  await page.click('.sheet .sheet-bar .round-btn');
  await page.screenshot({ path: path.join(SHOTS, '07-einstellungen.png'), fullPage: true });

  // --- Backup ---
  const [dl] = await Promise.all([
    page.waitForEvent('download'),
    (async () => { await page.click('button:has-text("Backup erstellen")'); await page.click('dialog button:has-text("Herunterladen")'); })(),
  ]);
  const backupPath = path.join(SHOTS, dl.suggestedFilename());
  await dl.saveAs(backupPath);
  const backup = JSON.parse(fs.readFileSync(backupPath, 'utf8'));
  check('Backup-Datei', backup.app === 'haushaltsbuch' && backup.format === 4 && backup.bookings.length === 5, dl.suggestedFilename());

  // Hundeschule-Backup wird abgelehnt
  const hsPath = path.join(SHOTS, 'hundeschule-backup.json');
  fs.writeFileSync(hsPath, JSON.stringify({ app: 'hundeschule', format: 3, bookings: [] }));
  await page.setInputFiles('input[type=file][accept*="json"]', hsPath);
  await page.waitForSelector('dialog');
  check('Hundeschule-Backup abgelehnt', (await page.textContent('dialog')).includes('Hundeschule-App'));
  await page.click('dialog button');

  // In neuem, leeren Gerät einspielen (Ersetzen) → gleiche Daten
  const ctx2 = await browser.newContext({ ...devices['iPhone 13'], ...CALM, locale: 'de-DE' });
  const page2 = await ctx2.newPage();
  page2.on('pageerror', (e) => errors.push(String(e)));
  await page2.goto(APP + '#/einstellungen');
  await page2.waitForSelector('.page-title');
  await page2.setInputFiles('input[type=file][accept*="json"]', backupPath);
  await page2.click('dialog button:has-text("Zusammenführen")');
  await page2.waitForSelector('dialog h2:has-text("Backup eingespielt")');
  check('Backup eingespielt', (await page2.textContent('dialog')).includes('5 neu'), await page2.textContent('dialog .dlg-text'));
  await page2.click('dialog button');
  const n2 = await page2.evaluate(async () => (await import('./js/data.js')).state.bookings.length);
  check('Daten auf zweitem Gerät', n2 === 5);
  check('Kategorie im Backup', await page2.evaluate(async () => (await import('./js/data.js')).state.categories.some((c) => c.name === 'Haustier')));

  // Löschen
  await finanzen('buchungen');
  await setFilter(async () => { await page.click('#filter-reset'); });
  check('Filter zurückgesetzt', !(await page.$('.filter-pill')));
  await page.click('#view .row:has-text("Miete")');
  await page.click('.sheet button:has-text("Buchung löschen")');
  await page.click('dialog .btn.danger');
  await page.waitForSelector('.sheet', { state: 'detached' });
  check('Buchung gelöscht', (await page.$$eval('#view .row', (els) => els.length)) === 4, String(await page.$$eval('#view .row', (els) => els.length)));

  // Dunkel
  await page.click('.settings-btn');
  await page.click('button:has-text("Dunkel")');
  await page.click('#tabs a[data-route="uebersicht"]');
  await page.screenshot({ path: path.join(SHOTS, '08-uebersicht-dunkel.png') });

  check('keine Fehler in der Konsole', errors.length === 0, errors.join(' | '));
  await browser.close();
  const failed = results.filter(([, ok]) => !ok).length;
  console.log(failed ? `${failed} fehlgeschlagen` : 'alle Prüfungen bestanden');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
