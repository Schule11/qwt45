// Reiter Jahr: „Ø pro Monat“ je Kategorie und für den Saldo; Hinweise „Achse in …“ entfernt.
const { chromium, devices } = require('playwright');

const { APP, BASE, ROOT, OUT, CALM } = require('./lib');
const results = [];
const check = (name, ok, info = '') => { results.push(!!ok); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${info ? ' – ' + info : ''}`); };
const clean = (s) => (s || '').replace(/[  ]/g, ' ').replace(/\s+/g, ' ').trim();

(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ ...devices['iPhone 13'], ...CALM, locale: 'de-DE', timezoneId: 'Europe/Berlin' })).newPage();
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
    // App seit September 2025
    for (const ym of ['2025-09', '2025-10', '2025-11', '2025-12']) {
      await add('income', 200000, 'cat-gehalt', `${ym}-01`);
      await add('expense', 30000, 'cat-lebensmittel', `${ym}-10`);
    }
    for (let m = 1; m <= 12; m += 1) {
      const mm = String(m).padStart(2, '0');
      await add('income', 214800, 'cat-gehalt', `2026-${mm}-01`);
      await add('expense', 23000, 'cat-lebensmittel', `2026-${mm}-10`);
    }
    await add('expense', 189000, 'cat-urlaub', '2026-07-15');
    await d.saveHours('2026-10', { workedSec: 170 * 3600, paidSec: 168 * 3600, azkSec: 0, note: '' });
  });

  // --- Über wie viele Monate gemittelt wird ---
  const months = await page.evaluate(async () => {
    const y = await import('./js/yearReport.js');
    return {
      y2025: y.averageMonths(2025, '2026-12-15'),
      y2026dec: y.averageMonths(2026, '2026-12-15'),
      y2026mar: y.averageMonths(2026, '2026-03-10'), // im März, aber schon Buchungen bis Dezember → bis zur letzten Buchung (12)
      y2025old: y.averageMonths(2025, '2025-10-01'), // laufendes Jahr 2025 im Oktober (Buchungen bis Dez.) → Sep–Dez
    };
  });
  check('2025 (App seit September): 4 Monate', months.y2025 === 4, String(months.y2025));
  check('2026 im Dezember: 12 Monate', months.y2026dec === 12, String(months.y2026dec));
  check('Laufendes Jahr: bis zur letzten Buchung, falls später als heute', months.y2026mar === 12 && months.y2025old === 4, `${months.y2026mar} / ${months.y2025old}`);

  // --- Jahr 2026 ---
  await page.evaluate(() => { location.hash = '#/finanzen/jahr'; });
  await page.reload();
  await page.waitForSelector('.expense-card');
  const avgRow = await page.$eval('.stat.avg', (e) => [e.querySelector('.stat-label').textContent, e.querySelector('.stat-value').textContent]);
  // Saldo 2026: 12 × 2.148 − 12 × 230 − 1.890 = 25.776 − 2.760 − 1.890 = 21.126 → / 12 = 1.760,50
  check('Jahreskasten: „Ø pro Monat (12 Monate)“ mit Saldo', avgRow[0] === 'Ø pro Monat (12 Monate)' && clean(avgRow[1]) === '+1.761 €', JSON.stringify(avgRow.map(clean)));
  const rows = await page.$$eval('.ring-card .report-row', (rs) => rs.map((r) => [r.querySelector('.report-name').textContent, r.querySelector('.report-avg')?.textContent]));
  const get = (name) => clean(rows.find((x) => x[0] === name)?.[1]);
  check('Lebensmittel: Ø 230 € mtl.', get('Lebensmittel') === 'Ø 230 € mtl.', get('Lebensmittel'));
  check('Urlaub (einmal 1.890 €): Ø 158 € mtl. (gerundet)', get('Urlaub & Reisen') === 'Ø 158 € mtl.', get('Urlaub & Reisen'));
  check('Gehalt: Ø 2.148 € mtl.', get('Gehalt') === 'Ø 2.148 € mtl.', get('Gehalt'));
  check('Alle Kategorien mit Ø', rows.every((x) => x[1]), JSON.stringify(rows));

  // --- Jahr 2025 (4 Monate) ---
  await page.click('.nav-arrow[aria-label="Vorheriges Jahr"]');
  await page.waitForFunction(() => document.querySelector('.period-label')?.dataset.value === '2025');
  const avg2025 = await page.$eval('.stat.avg .stat-label', (e) => e.textContent);
  const leb2025 = await page.$$eval('.ring-card .report-row', (rs) => rs.map((r) => [r.querySelector('.report-name').textContent, r.querySelector('.report-avg')?.textContent]));
  check('2025: „(4 Monate)“', avg2025 === 'Ø pro Monat (4 Monate)', avg2025);
  check('2025: Lebensmittel Ø 300 € (nicht durch 12)', clean(leb2025.find((x) => x[0] === 'Lebensmittel')?.[1]) === 'Ø 300 € mtl.', JSON.stringify(leb2025));

  // --- Monat: kein Ø ---
  await page.click('.view-switch button[data-mode="monat"]');
  // warten, bis wirklich die Monatsansicht steht (Kopf zeigt „JJJJ-MM“)
  await page.waitForFunction(() => /^\d{4}-\d{2}$/.test(document.querySelector('.period-label')?.dataset.value || ''));
  await page.waitForSelector('.expense-card');
  const monthInfo = await page.evaluate(() => ({ label: document.querySelector('.period-label').textContent, avg: document.querySelectorAll('.report-avg').length, head: !!document.querySelector('.stat.avg') }));
  check('Monat: kein Ø in den Kategorien und im Kopf', monthInfo.avg === 0 && !monthInfo.head, JSON.stringify(monthInfo));

  // --- Hinweise „Achse in …“ weg ---
  await page.click('.view-switch button[data-mode="jahr"]');
  await page.waitForSelector('.chart-svg');
  check('Jahr: kein „Achse in Euro“', !(await page.textContent('#view')).includes('Achse in'));
  await page.evaluate(() => { location.hash = '#/stunden'; });
  await page.waitForSelector('#hours-list');
  await page.waitForTimeout(250);
  check('Stunden: kein „Achse in Stunden“', !(await page.textContent('#view')).includes('Achse in') && !(await page.$('.chart-note')));

  check('keine Fehler in der Konsole', errors.length === 0, errors.join(' | '));
  await browser.close();
  const ok = results.every(Boolean);
  console.log(ok ? 'alle Prüfungen bestanden' : `${results.filter((x) => !x).length} fehlgeschlagen`);
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
