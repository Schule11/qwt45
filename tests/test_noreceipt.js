// Version 1.5.0: kein "Beleg hinzufügen" mehr, alte Belege bleiben erhalten; Gruß unten in den Einstellungen.
const { chromium, devices } = require('playwright');
const path = require('path');

const { APP, BASE, ROOT, OUT, CALM } = require('./lib');
const results = [];
const check = (name, ok, info = '') => { results.push(!!ok); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${info ? ' – ' + info : ''}`); };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'], ...CALM, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.clock.setFixedTime(new Date('2026-12-15T10:00:00+01:00'));
  await page.goto(APP);
  await page.waitForSelector('.page-title');

  // Buchung mit Beleg wie aus einer früheren Version
  await page.evaluate(async () => {
    const d = await import('./js/data.js');
    const db = await import('./js/db.js');
    await d.updateLocal({ installHintDismissed: true, lastBackupAt: new Date(Date.now() + 864e5).toISOString() }, { silent: true });
    await db.write(['receipts'], (s) => s.receipts.put({ id: 'r-alt', type: 'image/jpeg', width: 1, height: 1, data: new Uint8Array([1, 2, 3]).buffer, createdAt: '2026-11-01T10:00:00.000Z' }));
    await d.saveBooking({ type: 'expense', amountCents: 4590, categoryId: 'cat-lebensmittel', description: 'Mit altem Beleg', date: '2026-12-02' });
    const b = d.state.bookings[0];
    await d.saveBooking({ id: b.id, receiptId: 'r-alt' });
    await d.saveBooking({ type: 'expense', amountCents: 1200, categoryId: 'cat-freizeit', description: 'Kino', date: '2026-12-05' });
  });

  // Formular: kein Beleg mehr
  await page.goto(APP + '#/finanzen/buchungen');
  await page.waitForSelector('.rows .row');
  check('Buchungsliste ohne Beleg-Zeichen', (await page.$$('.rows .row .row-sub .icon')).length === 0);
  await page.click('#fab');
  await page.waitForSelector('#cat-picker-btn');
  const formText = await page.textContent('.sheet');
  check('Neue Buchung: kein „Beleg hinzufügen“', !/Beleg/.test(formText) && (await page.$$('.sheet input[type=file]')).length === 0);
  await page.screenshot({ path: path.join(OUT, 'nr-formular.png') });
  // Neue Buchung speichern geht weiterhin
  await page.fill('#amount', '12,34');
  await page.click('#cat-picker-btn');
  await page.click('.picker-option[data-id="cat-essen-gehen"]');
  await page.click('.sheet .round-btn.confirm');
  await page.waitForSelector('.sheet', { state: 'detached' });
  const saved = await page.evaluate(async () => (await import('./js/data.js')).state.bookings.find((b) => b.amountCents === 1234));
  check('Neue Buchung gespeichert', saved && saved.receiptId === null && saved.categoryId === 'cat-essen-gehen', JSON.stringify(saved));

  // Alte Buchung mit Beleg bearbeiten: Beleg bleibt erhalten
  await page.click('.row:has-text("Mit altem Beleg")');
  await page.waitForSelector('#amount');
  check('Bearbeiten: kein Beleg-Bereich', !/Beleg/.test(await page.textContent('.sheet')));
  await page.fill('#amount', '45,99');
  await page.click('.sheet .round-btn.confirm');
  await page.waitForSelector('.sheet', { state: 'detached' });
  const kept = await page.evaluate(async () => {
    const d = await import('./js/data.js');
    const db = await import('./js/db.js');
    const b = d.state.bookings.find((x) => x.description === 'Mit altem Beleg');
    return { b, receipt: await db.get('receipts', 'r-alt') };
  });
  check('Alter Beleg bleibt beim Bearbeiten erhalten', kept.b.amountCents === 4599 && kept.b.receiptId === 'r-alt' && kept.receipt?.id === 'r-alt', JSON.stringify(kept.b));

  // Backup enthält den alten Beleg weiterhin
  const bk = await page.evaluate(async () => {
    const b = await import('./js/backup.js');
    const { file, counts } = await b.createBackupFile();
    const parsed = await b.readBackupFile(file);
    return { counts, receipts: parsed.receipts.map((r) => r.id) };
  });
  check('Backup enthält alten Beleg', bk.counts.receipts === 1 && bk.receipts.includes('r-alt'), JSON.stringify(bk));

  // Exporte ohne Spalte "Beleg"
  const ex = await page.evaluate(async () => {
    const e = await import('./js/exports.js');
    const csv = await e.bookingsCsv(2026).text();
    const pdf = e.reportPdf(2026);
    return { head: csv.split(/\r?\n/)[0], pdfSize: (await pdf).size };
  });
  check('CSV ohne Spalte „Beleg“', !ex.head.includes('Beleg') && ex.head.includes('Ausgabe (EUR)'), ex.head);
  check('PDF wird erstellt', ex.pdfSize > 1000, String(ex.pdfSize));

  // Löschen räumt den alten Beleg mit auf
  const del = await page.evaluate(async () => {
    const d = await import('./js/data.js');
    const db = await import('./js/db.js');
    const b = d.state.bookings.find((x) => x.description === 'Mit altem Beleg');
    await d.deleteBooking(b.id);
    return { receipt: await db.get('receipts', 'r-alt') };
  });
  check('Buchung löschen entfernt auch den alten Beleg', !del.receipt);

  // Einstellungen: Gruß unter "App", mittig
  for (const theme of ['light', 'dark']) {
    await page.evaluate((t) => { localStorage.setItem('haushaltsbuch.theme', t); location.hash = '#/einstellungen'; }, theme);
    await page.reload();
    await page.waitForSelector('.credit');
    const info = await page.evaluate(() => {
      const c = document.querySelector('.credit');
      const prev = c.previousElementSibling;
      const prevTitle = prev?.querySelector('.ov-title')?.textContent;
      const r = c.getBoundingClientRect();
      const pr = prev.getBoundingClientRect();
      return {
        text: c.textContent, align: getComputedStyle(c).textAlign, last: !c.nextElementSibling,
        prevIsCard: prev.classList.contains('card'), prevTitle,
        centered: Math.abs((r.left + r.right) / 2 - (pr.left + pr.right) / 2) < 2,
      };
    });
    if (theme === 'light') {
      check('Gruß lautet „Pichouuu❤️“', info.text === 'Pichouuu❤️', info.text);
      check('Gruß steht direkt unter dem Bereich „App“, ganz am Ende', info.prevIsCard && info.prevTitle === 'App' && info.last, JSON.stringify(info));
      check('Gruß ist mittig', info.align === 'center' && info.centered);
    }
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT, `nr-einstellungen-${theme}.png`) });
  }

  check('keine Fehler in der Konsole', errors.length === 0, errors.join(' | '));
  await browser.close();
  const ok = results.every(Boolean);
  console.log(ok ? 'alle Prüfungen bestanden' : `${results.filter((x) => !x).length} fehlgeschlagen`);
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
