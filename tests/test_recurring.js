// Ende-zu-Ende-Test: Daueraufträge (mit festem Datum und Zeitsprung) und Datenbank-Update von Version 1.
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');

const { APP, BASE, ROOT, OUT, CALM } = require('./lib');
const SHOTS = OUT;
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const check = (name, ok, info = '') => { results.push([name, !!ok]); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${info ? ' – ' + info : ''}`); };
const clean = (s) => (s || '').replace(/ /g, ' ').replace(/\s+/g, ' ').trim();

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'], ...CALM, acceptDownloads: true, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.clock.setFixedTime(new Date('2026-11-23T10:00:00+01:00'));

  // --- Datenbank wie in Version 1.0.x (ohne Daueraufträge) anlegen ---
  await page.goto(`${BASE}/`);
  await page.evaluate(() => new Promise((res, rej) => {
    const req = indexedDB.open('haushaltsbuch', 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const s of ['bookings', 'categories', 'receipts', 'tombstones', 'hours']) db.createObjectStore(s, { keyPath: 'id' });
      db.createObjectStore('meta', { keyPath: 'key' });
    };
    req.onsuccess = () => {
      const tx = req.result.transaction(['bookings', 'meta'], 'readwrite');
      tx.objectStore('bookings').put({ id: 'b-alt', type: 'income', date: '2026-10-05', amountCents: 5000, categoryId: 'cat-sonstiges-einnahmen', description: 'Alte Buchung', receiptId: null, createdAt: '2026-10-05T10:00:00.000Z', updatedAt: '2026-10-05T10:00:00.000Z' });
      tx.objectStore('meta').put({ key: 'dataVersion', value: 1 });
      tx.oncomplete = () => { req.result.close(); res(); };
    };
    req.onerror = () => rej(req.error);
  }));

  await page.goto(APP + '#/finanzen/buchungen');
  await page.waitForSelector('#rec-open');
  const st = () => page.evaluate(async () => {
    const d = await import('./js/data.js');
    return { bookings: d.state.bookings.map((b) => ({ id: b.id, date: b.date, amount: b.amountCents, desc: b.description, rec: b.recurringId || null })), recurring: d.state.recurring };
  });
  let s = await st();
  check('DB-Update: alte Buchung erhalten', s.bookings.some((b) => b.id === 'b-alt'));
  check('DB-Update: Version 2 mit Daueraufträgen', await page.evaluate(() => new Promise((res) => {
    const r = indexedDB.open('haushaltsbuch');
    r.onsuccess = () => { res(r.result.version === 2 && r.result.objectStoreNames.contains('recurring')); r.result.close(); };
  })));
  check('Knopf "Daueraufträge" oben', (await page.getAttribute('#rec-open', 'aria-label')) === 'Daueraufträge');

  async function newRecurring({ type = 'expense', amount, category, desc, date, interval = 1, count = null, past = null, fromList = false }) {
    if (fromList) await page.click('#rec-add');
    else {
      await page.click('#fab');
      await page.waitForSelector('#repeat');
      await page.check('#repeat');
    }
    await page.waitForSelector('.repeat-wrap:not([hidden])');
    if (type === 'income') await page.click('.sheet .segmented button.income');
    else await page.click('.sheet .segmented button.expense');
    await page.fill('#amount', amount);
    await page.click('#cat-picker-btn');
    await page.click(`#cat-picker-panel .picker-option:has-text("${category}")`);
    await page.fill('#desc', desc);
    await page.fill('#date', date);
    await page.click(`.repeat-wrap .chip[data-value="${interval}"]`);
    if (count) { await page.click('.repeat-wrap .chip[data-value="count"]'); await page.fill('#repeat-count', String(count)); }
    const summary = clean(await page.textContent('.repeat-summary'));
    await page.click('.sheet .round-btn.confirm');
    if (past) {
      await page.waitForSelector('dialog[open]');
      const text = clean(await page.textContent('dialog'));
      await page.click(`dialog button:has-text("${past === 'all' ? 'nachtragen' : 'erst ab heute'}")`);
      await page.waitForSelector('.sheet form', { state: 'detached' });
      return { summary, dialog: text };
    }
    await page.waitForSelector('.sheet form', { state: 'detached' });
    return { summary };
  }

  // 1. Miete seit September, vergangene nachtragen
  const r1 = await newRecurring({ amount: '950', category: 'Miete & Wohnen', desc: 'Miete', date: '2026-09-01', past: 'all' });
  check('Zusammenfassung im Formular', r1.summary === 'Monatlich am 1. · unbegrenzt', r1.summary);
  check('Frage nach 3 vergangenen Zahlungen', r1.dialog.includes('3 Zahlungen'), r1.dialog);
  s = await st();
  check('3 Mieten nachgetragen', s.bookings.filter((b) => b.desc === 'Miete').map((b) => b.date).sort().join() === '2026-09-01,2026-10-01,2026-11-01');
  check('Feste IDs aus Dauerauftrag', s.bookings.filter((b) => b.desc === 'Miete').every((b) => b.id.startsWith('b-rec-') && b.rec));
  check('Symbol in der Buchungszeile', !!(await page.$('#view .row:has-text("Miete") .rec-mark')));

  // 2. Gehalt am 25., nur 2 Zahlungen, beginnt in der Zukunft (über die Liste)
  await page.click('#rec-open');
  await page.waitForSelector('#rec-add');
  const r2 = await newRecurring({ type: 'income', amount: '2850', category: 'Gehalt', desc: 'Gehalt', date: '2026-11-25', count: 2, fromList: true });
  check('Zusammenfassung begrenzt', r2.summary === 'Monatlich am 25. · 2 Zahlungen, letzte am 25.12.2026', r2.summary);
  // 3. Jahresversicherung seit Januar, vergangene NICHT nachtragen
  await newRecurring({ amount: '480', category: 'Versicherungen', desc: 'Haftpflicht', date: '2026-01-15', interval: 12, past: 'skip', fromList: true });
  // 4. Abo am 31. (Monatsende)
  await newRecurring({ amount: '9,99', category: 'Abos & Mitgliedschaften', desc: 'Streaming', date: '2026-10-31', past: 'all', fromList: true });
  s = await st();
  check('Gehalt noch nicht gebucht', !s.bookings.some((b) => b.desc === 'Gehalt'));
  check('Versicherung übersprungen', !s.bookings.some((b) => b.desc === 'Haftpflicht'));
  check('Abo Oktober gebucht', s.bookings.some((b) => b.desc === 'Streaming' && b.date === '2026-10-31'));
  const listText = clean(await page.textContent('.sheet .sheet-body'));
  check('Liste: Gehalt mit Rest', listText.includes('Nächste Zahlung 25.11.2026 · noch 2 Zahlungen'), listText);
  check('Liste: Versicherung jährlich', listText.includes('Jährlich am 15. Januar') && listText.includes('Nächste Zahlung 15.01.2027'));
  check('Liste: Abo Monatsende', listText.includes('Monatlich am 31. (bzw. Monatsende)') && listText.includes('Nächste Zahlung 30.11.2026'));
  await page.screenshot({ path: path.join(SHOTS, '20-dauerauftraege.png') });
  await page.click('.sheet .sheet-bar .round-btn');

  // 5. Zeitsprung: 2. Dezember → fällige Zahlungen beim Öffnen buchen
  await page.clock.setFixedTime(new Date('2026-12-02T08:00:00+01:00'));
  await page.reload();
  await page.waitForSelector('#rec-open');
  await page.waitForSelector('.toast.show');
  const toastText = clean(await page.textContent('.toast'));
  check('Hinweis nach dem Öffnen', toastText.includes('3 Zahlungen aus Daueraufträgen gebucht'), toastText);
  s = await st();
  check('Miete Dezember', s.bookings.some((b) => b.desc === 'Miete' && b.date === '2026-12-01'));
  check('Gehalt 25.11.', s.bookings.some((b) => b.desc === 'Gehalt' && b.date === '2026-11-25'));
  check('Abo 30.11. (Monatsende)', s.bookings.some((b) => b.desc === 'Streaming' && b.date === '2026-11-30'));
  // nochmal öffnen: nichts doppelt
  await page.reload();
  await page.waitForSelector('#rec-open');
  await page.waitForTimeout(400);
  const s2 = await st();
  check('Nichts doppelt beim erneuten Öffnen', s2.bookings.length === s.bookings.length);

  // 6. Dauerauftrag ändern (Mieterhöhung ab nächster Zahlung)
  await page.click('#rec-open');
  await page.click('.rec-row:has-text("Miete")');
  await page.waitForSelector('#amount');
  check('Bearbeiten: Titel', (await page.textContent('#sheet-title')) === 'Dauerauftrag bearbeiten');
  check('Bearbeiten: nächste Zahlung', (await page.inputValue('#date')) === '2027-01-01');
  // Datum vor der letzten Zahlung → Fehler
  await page.fill('#date', '2026-12-01');
  await page.click('.sheet .round-btn.confirm');
  check('Datum vor letzter Zahlung abgelehnt', clean(await page.textContent('.form-error')).includes('nach der zuletzt gebuchten'));
  await page.fill('#date', '2027-01-01');
  await page.fill('#amount', '990');
  await page.click('.sheet .round-btn.confirm');
  await page.waitForSelector('.sheet form', { state: 'detached' });
  s = await st();
  check('Alte Mieten unverändert', s.bookings.filter((b) => b.desc === 'Miete').every((b) => b.amount === 95000));
  check('Dauerauftrag mit neuem Betrag', s.recurring.find((r) => r.description === 'Miete').amountCents === 99000);
  // 7. Abo beenden
  await page.click('.rec-row:has-text("Streaming")');
  await page.click('.sheet button:has-text("Dauerauftrag beenden")');
  await page.click('dialog .btn.danger');
  await page.waitForSelector('.sheet form', { state: 'detached' });
  check('Abo beendet', clean(await page.textContent('.sheet .sheet-body')).includes('Beendet · letzte Zahlung 30.11.2026'));
  await page.click('.sheet .sheet-bar .round-btn');

  // 8. Gebuchte Zahlung löschen → wird nicht neu angelegt
  await page.click('#view .row:has-text("Miete") >> nth=0'); // neueste: Dezember
  await page.waitForSelector('.rec-link');
  check('Buchung zeigt ihren Dauerauftrag', clean(await page.textContent('.rec-link')).includes('Miete'));
  await page.click('.sheet button:has-text("Buchung löschen")');
  await page.click('dialog .btn.danger');
  await page.waitForSelector('.sheet form', { state: 'detached' });
  await page.reload();
  await page.waitForSelector('#rec-open');
  await page.waitForTimeout(400);
  s = await st();
  check('Gelöschte Zahlung bleibt gelöscht', !s.bookings.some((b) => b.desc === 'Miete' && b.date === '2026-12-01'));

  // 9. Zeitsprung Januar: Miete mit neuem Betrag, Abo nicht mehr, Gehalt Dezember (2/2)
  await page.clock.setFixedTime(new Date('2027-01-16T09:00:00+01:00'));
  await page.reload();
  await page.waitForSelector('#rec-open');
  await page.waitForTimeout(500);
  s = await st();
  check('Miete Januar mit 990 €', s.bookings.some((b) => b.desc === 'Miete' && b.date === '2027-01-01' && b.amount === 99000));
  check('Abo nach Ende nicht gebucht', !s.bookings.some((b) => b.desc === 'Streaming' && b.date >= '2026-12-01'));
  check('Gehalt: genau 2 Zahlungen', s.bookings.filter((b) => b.desc === 'Gehalt').length === 2);
  check('Versicherung Januar 2027', s.bookings.some((b) => b.desc === 'Haftpflicht' && b.date === '2027-01-15'));

  // 10. Backup mit Daueraufträgen → zweites Gerät
  await page.click('.settings-btn');
  const [dl] = await Promise.all([
    page.waitForEvent('download'),
    (async () => { await page.click('button:has-text("Backup erstellen")'); await page.click('dialog button:has-text("Herunterladen")'); })(),
  ]);
  const backupPath = path.join(SHOTS, 'rec-backup.json');
  await dl.saveAs(backupPath);
  const backup = JSON.parse(fs.readFileSync(backupPath, 'utf8'));
  check('Backup Format 4 mit Daueraufträgen', backup.format === 4 && backup.recurring.length === 4);
  const ctx2 = await browser.newContext({ ...devices['iPhone 13'], ...CALM, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
  const page2 = await ctx2.newPage();
  page2.on('pageerror', (e) => errors.push(String(e)));
  await page2.clock.setFixedTime(new Date('2027-01-16T09:00:00+01:00'));
  await page2.goto(APP + '#/einstellungen');
  await page2.waitForSelector('.page-title');
  await page2.setInputFiles('input[type=file][accept*="json"]', backupPath);
  await page2.click('dialog button:has-text("Zusammenführen")');
  await page2.waitForSelector('dialog h2:has-text("Backup eingespielt")');
  await page2.click('dialog button');
  const s3 = await page2.evaluate(async () => { const d = await import('./js/data.js'); return { b: d.state.bookings.length, r: d.state.recurring.length }; });
  check('Zweites Gerät: gleich viele Buchungen, nichts doppelt', s3.b === s.bookings.length, `${s3.b} vs ${s.bookings.length}`);
  check('Zweites Gerät: Daueraufträge da', s3.r === 4);

  // 11. Dauerauftrag löschen – Buchungen bleiben
  await page.click('#tabs a[data-route="finanzen"]');
  await page.click('.view-switch button[data-mode="buchungen"]');
  await page.click('#rec-open');
  await page.click('.rec-row:has-text("Miete")');
  await page.click('.sheet button:has-text("Dauerauftrag löschen")');
  const delText = clean(await page.textContent('dialog'));
  await page.click('dialog .btn.danger');
  await page.waitForSelector('.sheet form', { state: 'detached' });
  s = await st();
  check('Löschen nennt bleibende Zahlungen', delText.includes('bereits gebuchten Zahlungen bleiben erhalten'), delText);
  check('Mieten bleiben nach dem Löschen', s.bookings.filter((b) => b.desc === 'Miete').length === 4 && !s.recurring.some((r) => r.description === 'Miete'));

  check('keine Fehler in der Konsole', errors.length === 0, errors.join(' | '));
  await browser.close();
  const failed = results.filter(([, ok]) => !ok).length;
  console.log(failed ? `${failed} fehlgeschlagen` : 'alle Prüfungen bestanden');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
