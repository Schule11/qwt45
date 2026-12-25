// Kategorie-Symbole: Standard je Kategorie, Vorschlag nach Name, eigene Auswahl, Anzeige überall, Backup.
const { chromium, devices } = require('playwright');

const { APP, BASE, ROOT, OUT, CALM } = require('./lib');
const results = [];
const check = (name, ok, info = '') => { results.push(!!ok); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${info ? ' – ' + info : ''}`); };

(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ ...devices['iPhone 13'], ...CALM, locale: 'de-DE', timezoneId: 'Europe/Berlin' })).newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.clock.setFixedTime(new Date('2026-11-23T10:00:00+01:00'));
  await page.goto(APP);
  await page.waitForSelector('.page-title');

  // --- Vorschläge nach Namen und Rückfall ---
  const unit = await page.evaluate(async () => {
    const m = await import('./js/views/catIcons.js');
    const s = (n) => m.suggestIcon(n);
    const all = m.ICON_GROUPS.flatMap((g) => g.keys);
    return {
      gastro: s('Gastronomie'), gas: s('Gas'), kita: s('Kindergarten'), hund: s('Hundefutter'), tierarzt: s('Tierarzt'),
      zahn: s('Zahnarzt'), netflix: s('Netflix-Abo'), tanken: s('Tanken'), kindergeld: s('Kindergeld'), bahn: s('Deutschlandticket'),
      leer: s('   '), nichts: s('Xyz'),
      unknown: m.categoryIconKey({ name: 'Irgendwas', icon: 'gibtsnicht' }),
      byKey: m.categoryIconKey({ key: 'lebensmittel', name: 'Einkauf umbenannt' }),
      chosen: m.categoryIconKey({ key: 'lebensmittel', name: 'Lebensmittel', icon: 'bag' }),
      none: m.categoryIconKey(null),
      count: all.length, unique: new Set(all).size === all.length,
      allDefined: all.every((k) => m.isIconKey(k)) && Object.keys(m.ICONS).every((k) => all.includes(k)),
      defaultsOk: (await import('./js/defaults.js')).DEFAULT_CATEGORIES.every((c) => m.isIconKey(c.icon)),
    };
  });
  check('Vorschlag: Gastronomie → Besteck (nicht Flamme)', unit.gastro === 'cutlery', unit.gastro);
  check('Vorschlag: Gas → Flamme', unit.gas === 'flame');
  check('Vorschlag: Kindergarten → Kinderwagen', unit.kita === 'stroller', unit.kita);
  check('Vorschlag: Hundefutter / Tierarzt → Pfote', unit.hund === 'paw' && unit.tierarzt === 'paw', `${unit.hund}/${unit.tierarzt}`);
  check('Vorschlag: Zahnarzt → Zahn', unit.zahn === 'tooth', unit.zahn);
  check('Vorschlag: Netflix-Abo → Abspielen', unit.netflix === 'play');
  check('Vorschlag: Tanken → Zapfsäule, Kindergeld → Kinderwagen, Deutschlandticket → Bahn',
    unit.tanken === 'fuel' && unit.kindergeld === 'stroller' && unit.bahn === 'train', `${unit.tanken}/${unit.kindergeld}/${unit.bahn}`);
  check('Kein Vorschlag bei leerem/unbekanntem Namen', unit.leer === null && unit.nichts === null);
  check('Unbekanntes Symbol → Sonstiges', unit.unknown === 'more' && unit.none === 'more');
  check('Vorbelegte Kategorie: Symbol über key, gewähltes hat Vorrang', unit.byKey === 'cart' && unit.chosen === 'bag');
  check(`Alle ${unit.count} Symbole genau einmal in der Auswahl, alle vorbelegten gültig`, unit.unique && unit.allDefined && unit.defaultsOk && unit.count >= 60);

  // --- Daten: Kategorie aus älterer Version (ohne Symbol) und Buchungen ---
  await page.evaluate(async () => {
    const d = await import('./js/data.js');
    await d.updateLocal({ installHintDismissed: true, lastBackupAt: new Date(Date.now() + 864e5).toISOString() }, { silent: true });
    const pet = await d.saveCategory({ type: 'expense', name: 'Haustier' });
    await d.saveBooking({ type: 'expense', amountCents: 2890, categoryId: pet.id, description: 'Hundefutter', date: '2026-11-20' });
    await d.saveBooking({ type: 'expense', amountCents: 6234, categoryId: 'cat-lebensmittel', description: 'Wocheneinkauf', date: '2026-11-12' });
    await d.saveBooking({ type: 'income', amountCents: 285000, categoryId: 'cat-gehalt', description: '', date: '2026-11-01' });
    await d.saveBooking({ type: 'expense', amountCents: 1000, categoryId: 'cat-geloescht', description: 'Ohne', date: '2026-11-02' });
  });

  await page.goto(APP + '#/finanzen/buchungen');
  await page.waitForSelector('.row .cat-tile');
  const rowIcons = await page.$$eval('.rows .row', (rows) => Object.fromEntries(rows.map((r) => [r.querySelector('.row-title').textContent, r.querySelector('.cat-tile')?.dataset.icon])));
  check('Buchungsliste: Symbole je Kategorie', rowIcons.Hundefutter === 'paw' && rowIcons.Wocheneinkauf === 'cart' && rowIcons.Gehalt === 'briefcase' && rowIcons.Ohne === 'more', JSON.stringify(rowIcons));

  // --- Formular: Liste und gewählter Wert ---
  await page.click('#fab');
  await page.waitForSelector('#cat-picker-btn');
  check('Formular: kein Symbol ohne Auswahl', await page.$eval('#cat-picker .picker-lead', (e) => e.hidden));
  await page.click('#cat-picker-btn');
  const optIcons = await page.$$eval('.picker-option', (os) => os.map((o) => o.querySelector('.cat-tile')?.dataset.icon));
  check('Formular: jede Kategorie mit Symbol', optIcons.length > 10 && optIcons.every(Boolean), optIcons.join(','));
  await page.click('.picker-option[data-id="cat-wohnen"]');
  check('Formular: gewählte Kategorie zeigt ihr Symbol', (await page.$eval('#cat-picker .picker-lead .cat-tile', (e) => e.dataset.icon)) === 'house');
  await page.click('.sheet .sheet-bar .round-btn:first-child');
  await page.waitForTimeout(300);
  // Verwerfen-Dialog wegen Änderung bestätigen, falls er kommt
  const discard = await page.$('dialog.dlg button:has-text("Verwerfen")');
  if (discard) await discard.click();
  await page.waitForTimeout(200);

  // --- Neue Kategorie: Vorschlag folgt dem Namen, bis man selbst wählt ---
  await page.goto(APP + '#/einstellungen');
  await page.waitForSelector('#nav-cat-expense');
  await page.click('#nav-cat-expense');
  await page.waitForSelector('.cat-row .cat-tile');
  const listIcons = await page.$$eval('.cat-row', (rs) => rs.map((r) => r.querySelector('.cat-tile')?.dataset.icon));
  check('Kategorienliste: Symbole', listIcons.includes('cart') && listIcons.includes('paw') && listIcons.every(Boolean));
  await page.click('.sheet button:has-text("+ Neue Kategorie")');
  await page.waitForSelector('#cat-name');
  const pressed = () => page.$$eval('.icon-choice[aria-pressed="true"]', (b) => b.map((x) => x.dataset.icon));
  check('Neu: zuerst Sonstiges', (await page.$eval('.cat-preview .cat-tile', (e) => e.dataset.icon)) === 'more' && JSON.stringify(await pressed()) === '["more"]');
  await page.fill('#cat-name', 'Tankstelle');
  check('Neu: Vorschlag passend zum Namen', (await page.$eval('.cat-preview .cat-tile', (e) => e.dataset.icon)) === 'fuel' && JSON.stringify(await pressed()) === '["fuel"]');
  await page.click('.icon-choice[data-icon="star"]');
  await page.fill('#cat-name', 'Tankstelle & Waschanlage Kino');
  check('Neu: eigene Wahl bleibt beim Weitertippen', JSON.stringify(await pressed()) === '["star"]');
  await page.fill('#cat-name', 'Wünsche');
  await page.click('.sheet:last-of-type .round-btn.confirm');
  await page.waitForTimeout(300);
  const wish = await page.evaluate(async () => (await import('./js/data.js')).state.categories.find((c) => c.name === 'Wünsche'));
  check('Neu: Symbol gespeichert', wish?.icon === 'star', JSON.stringify(wish));

  // --- Vorbelegte Kategorie bearbeiten: Symbol ändern ---
  await page.click('.cat-row:has-text("Lebensmittel") .cat-main');
  await page.waitForSelector('#cat-name');
  check('Bearbeiten: aktuelles Symbol ist markiert', JSON.stringify(await pressed()) === '["cart"]');
  await page.fill('#cat-name', 'Lebensmittel & Drogerie');
  check('Bearbeiten: Symbol ändert sich nicht durch Umbenennen', JSON.stringify(await pressed()) === '["cart"]');
  await page.click('.icon-choice[data-icon="bag"]');
  await page.click('.sheet:last-of-type .round-btn.confirm');
  await page.waitForTimeout(300);
  const food = await page.evaluate(async () => (await import('./js/data.js')).state.categories.find((c) => c.id === 'cat-lebensmittel'));
  check('Bearbeiten: Symbol und Name gespeichert, key bleibt', food.icon === 'bag' && food.name === 'Lebensmittel & Drogerie' && food.key === 'lebensmittel', JSON.stringify(food));
  check('Kategorienliste zeigt neues Symbol', (await page.$eval('.cat-row:has-text("Lebensmittel") .cat-tile', (e) => e.dataset.icon)) === 'bag');

  // --- Auswertung: Kacheln in Ringfarbe, Einnahmen im Verlauf ---
  await page.goto(APP + '#/finanzen/monat');
  await page.reload(); // offene Blätter schließen
  await page.waitForSelector('.ring-card');
  const ring = await page.$$eval('.expense-card .report-row', (rs) => rs.map((r) => [r.querySelector('.cat-tile')?.dataset.icon, r.querySelector('.cat-tile')?.dataset.slot]));
  check('Ring-Liste: Symbol + Farbe des Ringteils', ring.some(([i, s]) => i === 'bag' && s != null) && ring.some(([i]) => i === 'paw') && ring.every(([i, s]) => i && s != null), JSON.stringify(ring));
  const ringColors = await page.$$eval('.expense-card .cat-tile', (ts) => ts.map((t) => getComputedStyle(t).backgroundColor));
  check('Ring-Liste: Kacheln farbig (nicht Verlauf)', ringColors.every((c) => c && c !== 'rgba(0, 0, 0, 0)'), ringColors.join(' '));
  const inc = await page.$$eval('.income-card .report-row .cat-tile', (ts) => ts.map((t) => [t.dataset.icon, t.dataset.slot ?? null, getComputedStyle(t).backgroundColor,
    getComputedStyle(document.querySelector(`.income-card .ring-seg[data-slot="${t.dataset.slot}"]`)).stroke]));
  check('Einnahmen-Ring: Symbol in der Farbe seines Ringteils', inc.length === 1 && inc[0][0] === 'briefcase' && inc[0][1] === '1' && inc[0][2] === inc[0][3], JSON.stringify(inc));

  // --- Daueraufträge ---
  await page.evaluate(async () => {
    const r = await import('./js/recurring.js');
    await r.saveRecurring({ type: 'expense', amountCents: 1799, categoryId: 'cat-abos', description: 'Streaming', startDate: '2026-11-15', interval: 1, count: null });
  });
  await page.goto(APP + '#/finanzen/buchungen');
  await page.reload();
  await page.waitForSelector('#rec-open');
  await page.click('#rec-open');
  await page.waitForSelector('.rec-row .cat-tile');
  check('Daueraufträge: Symbol der Kategorie', (await page.$eval('.rec-row .cat-tile', (e) => e.dataset.icon)) === 'play');

  // --- Backup: Symbol bleibt erhalten, ungültige Werte fallen weg ---
  const bk = await page.evaluate(async () => {
    const b = await import('./js/backup.js');
    const { file } = await b.createBackupFile();
    const parsed = await b.readBackupFile(file);
    const raw = JSON.parse(await file.text());
    raw.categories.push({ id: 'cat-x', type: 'expense', name: 'X', icon: '<img src=x>', updatedAt: '2026-11-01T00:00:00.000Z' });
    const bad = await b.readBackupFile(new File([JSON.stringify(raw)], 'x.json'));
    return {
      food: parsed.categories.find((c) => c.id === 'cat-lebensmittel')?.icon,
      wish: parsed.categories.find((c) => c.name === 'Wünsche')?.icon,
      gehalt: 'icon' in parsed.categories.find((c) => c.id === 'cat-gehalt'),
      bad: 'icon' in bad.categories.find((c) => c.id === 'cat-x'),
    };
  });
  check('Backup: gewählte Symbole bleiben erhalten', bk.food === 'bag' && bk.wish === 'star', JSON.stringify(bk));
  check('Backup: ohne Wahl kein Symbol-Feld, ungültiges wird verworfen', bk.gehalt === false && bk.bad === false);

  check('keine Fehler in der Konsole', errors.length === 0, errors.join(' | '));
  await browser.close();
  const ok = results.every(Boolean);
  console.log(ok ? 'alle Prüfungen bestanden' : `${results.filter((x) => !x).length} fehlgeschlagen`);
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
