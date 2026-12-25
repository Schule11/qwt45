// Ende-zu-Ende-Test der restlichen Punkte aus der Durchsicht (Version 1.17.0):
// 6 Export Stunden · 7 Titel · 8 ohne „(optional)“ · 10 zwei Nachkommastellen · 11 Übertrag mit Überschrift
// 12 Ringfarbe 6 · 15 Sortieren-Modus · 17 Monate kurz · 18 Stand-Text · 19 Einnahmen/Ausgaben · 21 kein Wertekasten
// 22 Erklärung einklappbar · 23 kurze Hinweise · 24 Vorschlag · 25 Auswahl ganz offen · 26 Daueraufträge in Einstellungen
// 27 Backup-Texte · 28 Speicher-Hinweis · 29 Aufräumen / VoiceOver
const { chromium, devices } = require('playwright');
const path = require('path');
const fs = require('fs');

const { APP, BASE, ROOT, OUT, CALM } = require('./lib');
const SHOTS = OUT;
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const check = (name, ok, info = '') => { results.push([name, !!ok]); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${info ? ' – ' + info : ''}`); };
const clean = (s) => (s || '').replace(/[  ]/g, ' ').replace(/\s+/g, ' ').trim();

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'], ...CALM, acceptDownloads: true, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e.stack || e)));
  await page.clock.setFixedTime(new Date('2026-12-15T10:00:00+01:00'));
  await page.goto(APP);
  await page.waitForSelector('.page-title');

  await page.evaluate(async () => {
    const d = await import('./js/data.js');
    const r = await import('./js/recurring.js');
    await d.updateLocal({ installHintDismissed: true }, { silent: true });
    const add = (cents, cat, desc, date, type = 'expense') => d.saveBooking({ type, amountCents: cents, categoryId: `cat-${cat}`, description: desc, date });
    // sieben Ausgaben-Kategorien → Platz 6 belegt (Versicherungen ist die sechstgrößte)
    const cats = [['wohnen', 95000], ['mobilitaet', 40000], ['lebensmittel', 30000], ['urlaub', 20000], ['essen-gehen', 10000], ['versicherungen', 5000], ['kleidung', 2000]];
    for (const [cat, cents] of cats) await add(cents, cat, cat, '2026-11-10');
    await add(285000, 'gehalt', 'Gehalt', '2026-11-28', 'income');
    await add(1999, 'lebensmittel', 'Rewe', '2026-12-02');
    await add(2599, 'lebensmittel', 'Rewe', '2026-12-09');
    await add(999, 'lebensmittel', 'Rewe', '2026-11-03');
    for (const ym of ['2026-07', '2026-08', '2026-10']) { // September fehlt (Lücke)
      await d.saveHours(ym, { workedSec: (165 * 60 + 30) * 60, paidSec: 160 * 3600, azkSec: ym === '2026-10' ? 10 * 3600 : 0 });
    }
    await d.updateSettings({ hoursStartSec: 12.5 * 3600 }, { silent: true });
    for (const [desc, cat, day] of [['Handy', 'telefon', 15], ['Strom', 'nebenkosten', 20], ['Netflix', 'abos', 3], ['Miete', 'wohnen', 1]]) {
      await r.saveRecurring({ type: 'expense', amountCents: 2000, categoryId: `cat-${cat}`, description: desc, startDate: `2027-01-${String(day).padStart(2, '0')}`, interval: 1, limit: null });
    }
  });
  const go = async (hash, title) => {
    await page.evaluate((h) => { location.hash = h; }, hash);
    if (title) await page.waitForFunction((t) => document.querySelector('.page-title')?.textContent === t, title);
    await page.waitForTimeout(200);
  };
  const backTop = async () => {
    const sheets = await page.$$('.sheet');
    await (await sheets[sheets.length - 1].$('.sheet-bar .round-btn:first-child')).click();
    await page.waitForTimeout(250);
    if (await page.$('dialog[open] .btn.danger')) await page.click('dialog[open] .btn.danger');
    await page.waitForTimeout(250);
  };

  // ---------- Stunden ----------
  await go('#/stunden', 'Stunden');
  check('7: Seitentitel „Stunden“ wie der Reiter', (await page.textContent('.page-title')) === 'Stunden');
  const stand = await page.$$eval('#ov-hours .hours-sub', (els) => els.map((e) => e.textContent.replace(/ /g, ' ')));
  check('18: Stand in zwei Zeilen ohne verwaistes Wort', stand[0] === 'Stand nach Oktober 2026' && stand[1] === '3 Monate erfasst · inkl. Übertrag +12,50 Std.', JSON.stringify(stand));
  const subLines = await page.$$eval('#ov-hours .hours-sub', (els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
  check('18: jede Zeile einzeilig', subLines.every((hgt) => hgt < 26), subLines.join(','));
  check('10: zwei Nachkommastellen', clean(await page.textContent('#hours-year-card')).includes('Ausbezahlt480,00 Std.'),
    clean(await page.textContent('#hours-year-card')));
  // 17: Monate kurz
  const legend = await page.textContent('#hours-legend');
  const rows = await page.$$eval('#hours-list .hours-row:not(.missing)', (els) => els.map((e) => ({
    sub: e.querySelector('.row-sub').textContent.replace(/ /g, ' '),
    subH: Math.round(e.querySelector('.row-sub').getBoundingClientRect().height),
  })));
  check('17: Erklärung einmal oben', legend === 'Gearbeitet − ausbezahlt = Überstunden', legend);
  check('17: Unterzeile „165,50 − 160,00“, einzeilig', rows.every((r) => r.sub === '165,50 − 160,00' && r.subH < 26), JSON.stringify(rows));
  // 6: Export wie unter Finanzen
  check('6: kein eigener Kasten „Export“', !(await page.$$eval('#view .ov-title', (els) => els.some((e) => e.textContent === 'Export'))));
  check('6: „Exportieren“ im Kasten „Aktueller Stand“', !!(await page.$('#ov-hours .card-foot #hours-export')));
  await page.click('#hours-export');
  await page.waitForSelector('dialog[open]');
  const dlg = await page.$$eval('dialog[open] button', (bs) => bs.map((b) => b.textContent));
  check('6: Auswahl PDF/CSV wie bei Finanzen', (await page.textContent('dialog[open] h2')) === 'Export Überstunden' && dlg.join('|') === 'PDF-Übersicht|Monate als CSV|Abbrechen', dlg.join('|'));
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('dialog[open] button:has-text("Monate als CSV")')]);
  const csvFile = path.join(SHOTS, 'ueberstunden-117.csv');
  await dl.saveAs(csvFile);
  const csv = fs.readFileSync(csvFile, 'utf8');
  check('6/10: CSV mit zwei Nachkommastellen', csv.includes('Oktober 2026;165,50;160,00;5,50;10,00;'), csv.split('\r\n').slice(0, 6).join(' | '));
  // 22: Erklärung eingeklappt
  const ex = await page.evaluate(() => ({
    hidden: document.getElementById('hours-explain').hidden,
    expanded: document.querySelector('.explain-toggle').getAttribute('aria-expanded'),
  }));
  check('22: „So rechnet die App“ eingeklappt', ex.hidden && ex.expanded === 'false', JSON.stringify(ex));
  await page.click('.explain-toggle');
  const ex2 = await page.evaluate(() => ({
    hidden: document.getElementById('hours-explain').hidden,
    sizes: [...new Set([...document.querySelectorAll('#hours-explain p')].map((p) => getComputedStyle(p).fontSize))],
    hints: document.querySelectorAll('#hours-explain .hint').length,
  }));
  check('22: aufgeklappt, eine Schriftgröße', !ex2.hidden && ex2.sizes.length === 1 && ex2.hints === 0, JSON.stringify(ex2));
  await page.click('.explain-toggle');
  // 24: Vorschlag = Monat nach dem letzten erfassten (nicht die Lücke)
  await page.click('#hours-add');
  await page.waitForSelector('#hours-worked');
  const sug = `${await page.inputValue('#hours-year')}-${await page.inputValue('#hours-month')}`;
  check('24: Vorschlag November (nach Oktober), nicht die Lücke September', sug === '2026-11', sug);
  // 8 + 23
  const labels = await page.$$eval('.sheet .lbl', (els) => els.map((e) => e.textContent));
  check('8: ohne „(optional)“', labels.includes('Vom AZK ausbezahlt') && labels.includes('Notiz') && !labels.some((l) => l.includes('optional')), labels.join(' | '));
  const sheetText = clean(await page.textContent('.sheet'));
  check('23: kurze Hinweise', sheetText.includes('Ohne die Auszahlung vom Arbeitszeitkonto – die kommt ins Feld darunter.')
    && sheetText.includes('Leer lassen, wenn nichts vom Arbeitszeitkonto ausbezahlt wurde.')
    && !sheetText.includes('eigener Posten') && !sheetText.includes('Als Kommazahl wie auf der Lohnabrechnung'));
  check('10: Ausbezahlt vorbelegt mit zwei Nachkommastellen', (await page.inputValue('#hours-paid')) === '160,00');
  await backTop();
  // Lücke weiterhin über den Hinweis
  await page.click('#hours-missing');
  await page.waitForSelector('#hours-worked');
  check('24: Hinweis öffnet die Lücke', `${await page.inputValue('#hours-year')}-${await page.inputValue('#hours-month')}` === '2026-09');
  await backTop();

  // ---------- Einstellungen ----------
  await go('#/einstellungen', 'Einstellungen');
  const catRows = await page.$$eval('#nav-cat-income .nav-label, #nav-cat-expense .nav-label', (els) => els.map((e) => e.textContent));
  check('19: Zeilen „Einnahmen“ und „Ausgaben“', catRows.join('|') === 'Einnahmen|Ausgaben', catRows.join('|'));
  const rec = clean(await page.textContent('#nav-recurring'));
  check('26: Daueraufträge in den Einstellungen', rec.includes('Alle Aufträge') && rec.includes('4 aktiv'), rec);
  const recTrunc = await page.$eval('#nav-recurring .nav-label', (e) => e.scrollWidth > e.clientWidth);
  check('26: Beschriftung nicht abgeschnitten', !recTrunc);
  await page.click('#nav-recurring');
  await page.waitForSelector('#rec-active');
  check('26: öffnet die Daueraufträge', (await page.$$('#rec-active .row')).length === 4);
  await backTop();
  // 28: Speicher-Hinweis
  const storage = await page.evaluate(async () => ({
    value: [...document.querySelectorAll('#app-card .kv')].pop().textContent,
    hintHidden: document.getElementById('storage-hint').hidden,
    persisted: navigator.storage?.persisted ? await navigator.storage.persisted() : null,
  }));
  check('28: Hinweis, wenn nicht dauerhaft', storage.persisted === true ? storage.hintHidden : !storage.hintHidden, JSON.stringify(storage));
  // 11: Übertrag mit Überschrift
  await page.click('#nav-hours');
  await page.waitForSelector('#set-hours-start');
  const ue = await page.evaluate(() => ({
    head: document.querySelector('#hours-start-card .ov-title')?.textContent,
    label: document.querySelector('label[for="set-hours-start"]').textContent,
    value: document.getElementById('set-hours-start').value,
  }));
  check('11: Kasten mit Überschrift „Übertrag“', ue.head === 'Übertrag' && ue.label === 'Stand vor dem ersten erfassten Monat' && ue.value === '12,50', JSON.stringify(ue));
  await backTop();
  // 15: Kategorien – volle Namen, Sortieren-Modus
  await page.click('#nav-cat-expense');
  await page.waitForSelector('.sheet .cat-row');
  const normal = await page.evaluate(() => ({
    moves: document.querySelectorAll('.sheet .cat-move').length,
    chev: document.querySelectorAll('.sheet .cat-main .chevron').length,
    rows: document.querySelectorAll('.sheet .cat-row').length,
    truncated: [...document.querySelectorAll('.sheet .cat-row .row-title')].filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent),
    btn: document.getElementById('cat-sort').textContent,
    titleH: Math.round(document.querySelector('.sheet .sheet-title').getBoundingClientRect().height),
  }));
  check('15: ohne Pfeile, mit ›, nichts abgeschnitten', normal.moves === 0 && normal.chev === normal.rows && normal.truncated.length === 0 && normal.btn === 'Sortieren', JSON.stringify(normal));
  check('15: Fenstertitel einzeilig', normal.titleH < 30, String(normal.titleH));
  const firstBefore = await page.$eval('.sheet .cat-row .row-title', (e) => e.textContent);
  await page.click('#cat-sort');
  const sorting = await page.evaluate(() => ({
    moves: document.querySelectorAll('.sheet .cat-move').length,
    svg: document.querySelectorAll('.sheet .cat-move .icon-btn svg').length,
    btn: document.getElementById('cat-sort').textContent,
  }));
  check('15: „Sortieren“ zeigt Pfeile (Symbole)', sorting.moves > 0 && sorting.svg === sorting.moves * 2 && sorting.btn === 'Fertig', JSON.stringify(sorting));
  await page.click(`.sheet .cat-row:first-child button[aria-label="${firstBefore} nach unten"]`);
  await page.waitForTimeout(300);
  const second = await page.$$eval('.sheet .cat-row .row-title', (els) => els.slice(0, 2).map((e) => e.textContent));
  check('15: Pfeil verschiebt', second[1] === firstBefore, second.join(', '));
  await page.click('#cat-sort');
  check('15: „Fertig“ beendet den Modus', (await page.$$('.sheet .cat-move')).length === 0);
  await page.screenshot({ path: path.join(SHOTS, '117-kategorien.png') });
  await backTop();

  // 27: Backup-Fenster nennt alles
  await page.click('button:has-text("Backup erstellen")');
  await page.waitForSelector('dialog[open]');
  const bk = clean(await page.textContent('dialog[open] .dlg-text'));
  check('27: Backup nennt Daueraufträge, Kategorien, Einstellungen', /\d+ Buchungen, \d+ Monate Überstunden, 4 Daueraufträge und \d+ Kategorien – dazu deine Einstellungen/.test(bk), bk);
  await page.click('dialog[open] button:has-text("Abbrechen")');
  await page.waitForTimeout(200);
  const contents = await page.evaluate(async () => {
    const b = await import('./js/backup.js');
    const { file } = await b.createBackupFile();
    const backup = await b.readBackupFile(new File([await file.text()], 'x.json'));
    return { recurring: backup.recurring.length, categories: backup.categories.length };
  });
  check('27: Backup enthält Daueraufträge und Kategorien', contents.recurring === 4 && contents.categories > 0, JSON.stringify(contents));

  // ---------- Formular: Kategorie-Auswahl ganz offen (25) ----------
  await go('#/uebersicht', 'Übersicht');
  await page.evaluate(() => document.getElementById('fab').click());
  await page.waitForSelector('#amount');
  await page.click('#cat-picker-btn');
  await page.waitForTimeout(600);
  const pick = await page.evaluate(() => {
    const list = document.querySelector('.picker-list');
    const cs = getComputedStyle(list);
    const opts = [...list.querySelectorAll('.picker-option')];
    const sep = list.querySelector('.after-recent');
    return {
      maxHeight: cs.maxHeight,
      overflow: cs.overflowY,
      fits: list.scrollHeight <= list.clientHeight + 1,
      sepIndex: opts.indexOf(sep),
      sepSize: sep ? getComputedStyle(sep).backgroundSize : null,
      pickerTop: Math.round(document.getElementById('cat-picker').getBoundingClientRect().top),
    };
  });
  check('25: keine eigene Scroll-Fläche', pick.maxHeight === 'none' && pick.overflow !== 'auto' && pick.fits, JSON.stringify(pick));
  check('25: Linie nach den zuletzt benutzten (3)', pick.sepIndex === 3 && /^100%/.test(pick.sepSize || ''), JSON.stringify(pick));
  check('25: Feld rückt unter die Titelleiste', pick.pickerTop > 40 && pick.pickerTop < 130, String(pick.pickerTop));
  await page.screenshot({ path: path.join(SHOTS, '117-auswahl.png') });
  await backTop();

  // ---------- Jahr: kein Wertekasten (21), Ringfarbe 6 (12) ----------
  await go('#/finanzen/jahr', 'Finanzen');
  await page.waitForSelector('.chart svg');
  const chart = await page.evaluate(() => ({
    tips: document.querySelectorAll('#view .chart-tip').length,
    hl: document.querySelector('.chart-hl').getAttribute('visibility'),
  }));
  check('21: kein Wertekasten, keine Dauer-Markierung', chart.tips === 0 && chart.hl === 'hidden', JSON.stringify(chart));
  // Platz 6 steht hinter „Alle … Kategorien anzeigen“
  const openAll = async () => { if (await page.$('.expense-card .more-btn[aria-expanded="false"]')) await page.click('.expense-card .more-btn'); };
  await openAll();
  const slot6 = async () => page.evaluate(() => {
    const t = document.querySelector('.expense-card .cat-tile[data-slot="6"]');
    const one = document.querySelector('.expense-card .cat-tile[data-slot="1"]');
    return { six: t && getComputedStyle(t).backgroundColor, one: one && getComputedStyle(one).backgroundColor, name: t?.closest('.report-row')?.querySelector('.report-name')?.textContent };
  });
  let s6 = await slot6();
  check('12: Platz 6 braun (hell)', s6.six === 'rgb(150, 87, 45)' && s6.name === 'Versicherungen', JSON.stringify(s6));
  await page.evaluate(() => { localStorage.setItem('haushaltsbuch.theme', 'dark'); });
  await page.reload();
  await page.waitForSelector('.page-title');
  await go('#/finanzen/jahr', 'Finanzen');
  await page.waitForSelector('.expense-card .report-row');
  await openAll();
  await page.waitForSelector('.expense-card .cat-tile[data-slot="6"]');
  s6 = await slot6();
  check('12: „Dunkel“ von Hand: Ringfarben für dunkel', s6.six === 'rgb(139, 74, 36)' && s6.one === 'rgb(57, 135, 229)', JSON.stringify(s6));
  await page.evaluate(() => { localStorage.removeItem('haushaltsbuch.theme'); });
  await page.reload();
  await page.waitForSelector('.page-title');

  // ---------- 29: Aufräumen, VoiceOver ----------
  const code = ['js/ui.js', 'js/views/form.js'].map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  check('29: keine Reste der Belegfoto-Ansicht', !code.includes('.viewer'));
  await go('#/finanzen/buchungen', 'Finanzen');
  await page.waitForSelector('.field-search');
  await page.fill('.field-search', 'rewe');
  await page.waitForTimeout(200);
  const live = await page.evaluate(() => ({
    status: document.querySelector('#view .sr-only[role="status"]')?.textContent,
    liveLists: [...document.querySelectorAll('#view [aria-live]')].filter((e) => e.querySelector('.row')).length,
  }));
  check('29: VoiceOver sagt nur die Trefferzahl', live.status === '3 Buchungen gefunden' && live.liveLists === 0, JSON.stringify(live));

  check('Keine Fehler in der Konsole', errors.length === 0, errors.join(' | '));
  await browser.close();
  const failed = results.filter(([, ok]) => !ok);
  console.log(`\n${results.length - failed.length}/${results.length} OK`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
