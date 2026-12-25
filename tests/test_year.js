// Reiter Jahr: lange Kategorienlisten gekürzt („Alle … anzeigen“), Säule antippen öffnet den Monat.
const { chromium, devices } = require('playwright');
const path = require('path');

const { APP, BASE, ROOT, OUT, CALM } = require('./lib');
const results = [];
const check = (name, ok, info = '') => { results.push(!!ok); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${info ? ' – ' + info : ''}`); };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'], ...CALM, viewport: { width: 390, height: 844 }, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e.stack || e)));
  await page.clock.setFixedTime(new Date('2026-12-15T10:00:00+01:00'));
  await page.goto(APP);
  await page.waitForSelector('.page-title');
  await page.evaluate(async () => {
    const d = await import('./js/data.js');
    await d.updateLocal({ installHintDismissed: true, lastBackupAt: new Date(Date.now() + 864e5).toISOString() }, { silent: true });
    const add = (type, amount, cat, date) => d.saveBooking({ type, amountCents: amount, categoryId: cat, description: '', date });
    // 2026: 9 Ausgaben-Kategorien, 2 Einnahmen-Kategorien, jeden Monat Buchungen
    const cats = ['cat-wohnen', 'cat-lebensmittel', 'cat-nebenkosten', 'cat-mobilitaet', 'cat-telefon', 'cat-abos', 'cat-essen-gehen', 'cat-kleidung', 'cat-freizeit'];
    for (let m = 1; m <= 12; m += 1) {
      const mm = String(m).padStart(2, '0');
      await add('income', 285000, 'cat-gehalt', `2026-${mm}-01`);
      for (const [i, c] of cats.entries()) await add('expense', 90000 - i * 9000, c, `2026-${mm}-${String(i + 2).padStart(2, '0')}`);
    }
    await add('income', 4200, 'cat-erstattungen', '2026-04-20');
    // 2025: nur September bis Dezember, 6 Ausgaben-Kategorien
    for (let m = 9; m <= 12; m += 1) {
      for (const [i, c] of cats.slice(0, 6).entries()) await add('expense', 5000 + i * 100, c, `2025-${String(m).padStart(2, '0')}-${String(i + 2).padStart(2, '0')}`);
    }
  });

  const rowsIn = (sel) => page.$$eval(`${sel} .report-row`, (rs) => rs.length);
  await page.goto(APP + '#/finanzen/jahr');
  await page.reload();
  await page.waitForSelector('.expense-card');

  // --- Idee 3: Kategorien gekürzt ---
  check('Ausgaben: nur die größten 5', (await rowsIn('.expense-card')) === 5);
  const firstFive = await page.$$eval('.expense-card .report-name', (n) => n.map((x) => x.textContent));
  check('… in der richtigen Reihenfolge (größte zuerst)', firstFive[0] === 'Miete & Wohnen' && firstFive.length === 5, firstFive.join(', '));
  const btn = () => page.$eval('.expense-card .more-btn', (b) => [b.textContent, b.getAttribute('aria-expanded')]);
  check('Knopf „Alle 9 Kategorien anzeigen“', JSON.stringify(await btn()) === '["Alle 9 Kategorien anzeigen","false"]', JSON.stringify(await btn()));
  await page.screenshot({ path: path.join(OUT, 'yr2-kurz.png'), fullPage: true });
  await page.click('.expense-card .more-btn');
  check('Aufgeklappt: alle 9', (await rowsIn('.expense-card')) === 9 && JSON.stringify(await btn()) === '["Weniger anzeigen","true"]');
  check('Einnahmen (2 Kategorien): kein Knopf', !(await page.$('.income-card .more-btn')) && (await rowsIn('.income-card')) === 2);
  // Zustand bleibt beim Wechsel in den Monat und zurück
  await page.click('.view-switch button[data-mode="monat"]');
  await page.waitForSelector('.expense-card');
  check('Monat: Liste ebenfalls aufgeklappt (gemerkt)', (await rowsIn('.expense-card')) === 9);
  await page.click('.expense-card .more-btn');
  check('Monat: wieder zugeklappt', (await rowsIn('.expense-card')) === 5);
  await page.click('.view-switch button[data-mode="jahr"]');
  await page.waitForSelector('.expense-card');
  check('Jahr: zugeklappt (gemerkt)', (await rowsIn('.expense-card')) === 5);

  // 2025: 6 Kategorien → alle zeigen, kein Knopf
  check('Keine Auswahlliste mehr beim Jahr', !(await page.$('.period-nav select')) && !(await page.$('.period-nav .icon:not(.nav-arrow .icon)')));
  await page.click('.nav-arrow[aria-label="Vorheriges Jahr"]');
  await page.waitForFunction(() => document.querySelector('.period-label')?.dataset.value === '2025');
  check('6 Kategorien: alle sichtbar, kein Knopf', (await rowsIn('.expense-card')) === 6 && !(await page.$('.expense-card .more-btn')));

  // --- Idee 4: Säule antippen ---
  // Januar 2025 ohne Buchungen → öffnet nichts
  await page.click('.chart-hit[data-month="0"]');
  await page.waitForTimeout(200);
  check('Leerer Monat öffnet nichts', (await page.evaluate(() => location.hash)) === '#/finanzen/jahr');
  check('Leere Spalte nicht als „öffnet“ markiert', !(await page.$eval('.chart-hit[data-month="0"]', (e) => e.classList.contains('opens'))));
  // Oktober 2025 → Monat Oktober 2025
  await page.click('.chart-hit[data-month="9"]');
  await page.waitForSelector('.view-switch button[data-mode="monat"][aria-pressed="true"]');
  check('Keine Auswahlliste mehr beim Monat', !(await page.$('.period-nav select')) && (await page.textContent('.period-label')) === 'Oktober 2025', await page.textContent('.period-label'));
  check('Säule Oktober öffnet Oktober 2025', (await page.evaluate(() => location.hash)) === '#/finanzen/monat'
    && (await page.$eval('.period-label', (e) => e.dataset.value)) === '2025-10', await page.$eval('.period-label', (e) => e.dataset.value));
  // Tastatur: Enter auf der Spalte Juli 2026
  await page.click('.view-switch button[data-mode="jahr"]');
  await page.waitForSelector('.chart-hit');
  await page.click('.nav-arrow[aria-label="Nächstes Jahr"]');
  await page.waitForFunction(() => document.querySelector('.period-label')?.dataset.value === '2026');
  await page.focus('.chart-hit[data-month="6"]');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.view-switch button[data-mode="monat"][aria-pressed="true"]');
  check('Enter auf Juli 2026 öffnet Juli', (await page.$eval('.period-label', (e) => e.dataset.value)) === '2026-07');
  await page.click('.view-switch button[data-mode="jahr"]');
  await page.waitForSelector('.chart-svg');
  check('Kein Achsen-Hinweis mehr unter „Einnahmen & Ausgaben“', !(await page.$('#view .chart-note')) && !(await page.textContent('#view')).includes('Achse in Euro'));
  const rings = await page.$$eval('.ring-card', (cs) => cs.map((c) => [c.querySelector('.ov-title').textContent, c.querySelector('.ring-label').textContent, !!c.querySelector('.ring-svg')]));
  check('Zwei Ringe: Ausgaben und Einnahmen', JSON.stringify(rings) === JSON.stringify([['Wohin ging das Geld?', 'Ausgaben', true], ['Woher kam das Geld?', 'Einnahmen', true]]), JSON.stringify(rings));
  const incSegs = await page.$$eval('.income-card .ring-seg', (ss) => ss.map((x) => x.dataset.slot));
  const incTiles = await page.$$eval('.income-card .cat-tile', (ts) => ts.map((t) => t.dataset.slot));
  check('Einnahmen-Ring: Teile und Kacheln mit gleichen Farbplätzen', incSegs.length === 2 && JSON.stringify([...incSegs].sort()) === JSON.stringify([...incTiles].sort()), `${incSegs} / ${incTiles}`);
  check('Keine Anteilsbalken mehr', !(await page.$('.share')));

  check('keine Fehler in der Konsole', errors.length === 0, errors.join(' | '));
  await browser.close();
  const ok = results.every(Boolean);
  console.log(ok ? 'alle Prüfungen bestanden' : `${results.filter((x) => !x).length} fehlgeschlagen`);
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
