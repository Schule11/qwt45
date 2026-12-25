// Farben der Kategorien: jede ihre eigene, überall dieselbe (Listen, Formular, Ring), im Bearbeiten-Fenster änderbar,
// Vorschlag für neue, Nachtrag für ältere eigene Kategorien, Backup, Lesbarkeit hell und dunkel.
const { chromium, devices } = require('playwright');
const { APP, CALM } = require('./lib');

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
  const go = async (hash, sel) => { await page.goto(APP + hash); await page.reload(); await page.waitForSelector(sel); };
  await go('#/uebersicht', '.page-title');

  // --- Farbliste, Vorbelegung, Vorschlag ---
  const u = await page.evaluate(async () => {
    const c = await import('./js/catColors.js');
    const { DEFAULT_CATEGORIES: D } = await import('./js/defaults.js');
    const of = (t) => D.filter((x) => x.type === t).map((x) => x.color);
    const exp = D.filter((x) => x.type === 'expense');
    const full = [...c.COLORS.filter(([k]) => k !== 'blau').map(([color]) => ({ color })), { color: 'gelb' }];
    return {
      count: c.COLORS.length, names: new Set(c.COLORS.map((x) => x[1])).size,
      expense: of('expense'), income: of('income'), valid: D.every((x) => c.isColorKey(x.color)),
      own: c.categoryColorKey({ key: 'wohnen', color: 'rot' }), byKey: c.categoryColorKey({ key: 'wohnen' }),
      unknown: c.categoryColorKey({ key: 'wohnen', color: 'gibtsnicht' }), none: c.categoryColorKey(null),
      paw: c.suggestColor('paw', []), pawTaken: c.suggestColor('paw', exp), more: c.suggestColor('more', exp),
      last: c.suggestColor('paw', full), all: c.suggestColor('bolt', [...full, { color: 'blau' }]),
    };
  });
  check('20 Farben mit eigenen Namen, alle vorbelegten gültig', u.count === 20 && u.names === 20 && u.valid);
  check('Ausgaben: 15 Kategorien, 15 verschiedene Farben', u.expense.length === 15 && new Set(u.expense).size === 15, u.expense.join(' '));
  check('Einnahmen: 7 Kategorien, 7 verschiedene Farben', u.income.length === 7 && new Set(u.income).size === 7, u.income.join(' '));
  check('Gewählt → vorbelegt → Grau', u.own === 'rot' && u.byKey === 'blau' && u.unknown === 'blau' && u.none === 'grau');
  check('Vorschlag passt zum Symbol; ist die Farbe vergeben, eine ähnliche freie', u.paw === 'braun' && u.pawTaken === 'gold' && !u.expense.includes(u.more) && u.more !== 'grau', `${u.paw} ${u.pawTaken} ${u.more}`);
  check('Vorschlag: nimmt die letzte freie; sind alle vergeben, trotzdem eine', u.last === 'blau' && u.all !== 'grau' && u.all !== 'gelb', `${u.last} ${u.all}`);

  // --- Daten: eine eigene Kategorie wie aus einer älteren Version (ohne Farbe) direkt in die Datenbank ---
  await page.evaluate(async () => {
    const d = await import('./js/data.js');
    const db = await import('./js/db.js');
    await d.updateLocal({ installHintDismissed: true, lastBackupAt: new Date().toISOString() }, { silent: true });
    await db.write(['categories'], (s) => s.categories.put({ id: 'cat-alt', key: null, type: 'expense', name: 'Haustier', order: 40, updatedAt: '2026-01-01T00:00:00.000Z' }));
    for (const [type, amountCents, categoryId, date] of [['expense', 95000, 'cat-wohnen', '2026-12-01'], ['expense', 21000, 'cat-lebensmittel', '2026-12-05'],
      ['expense', 9000, 'cat-kleidung', '2026-12-08'], ['expense', 4200, 'cat-alt', '2026-12-09'], ['expense', 3000, 'cat-telefon', '2026-12-10'],
      ['expense', 2000, 'cat-urlaub', '2026-12-10'], ['expense', 1000, 'cat-freizeit', '2026-12-10'], ['income', 250000, 'cat-gehalt', '2026-12-01'], ['income', 4500, 'cat-verkaeufe', '2026-12-02']]) {
      await d.saveBooking({ type, amountCents, categoryId, description: '', date });
    }
  });
  const old = () => page.evaluate(async () => { const c = (await import('./js/data.js')).state.categories.find((x) => x.id === 'cat-alt'); return `${c.color} ${c.updatedAt}`; });
  await go('#/finanzen/monat', '.expense-card .ring-seg');
  const first = await old();
  check('Ältere eigene Kategorie: bekommt eine freie, passende Farbe, Zeitstempel bleibt', first === 'gold 2026-01-01T00:00:00.000Z', first);
  await page.reload(); await page.waitForSelector('.expense-card .ring-seg');
  check('… und behält sie nach dem Neustart', (await old()) === first);

  // --- Überall dieselbe Farbe ---
  // Farbe je Kategorie: { Name: Schlüssel }, dazu beim Ring die wirklich gezeichnete Farbe
  const ringMap = () => page.evaluate(() => Object.assign({}, ...[...document.querySelectorAll('.ring-card')].map((card) => {
    card.querySelector('.more-btn[aria-expanded="false"]')?.click();
    const tiles = Object.fromEntries([...card.querySelectorAll('.report-row')].map((r) => [r.querySelector('.report-name').textContent, r.querySelector('.cat-tile')]));
    const names = [...card.querySelectorAll('.ring-hit')].map((x) => x.getAttribute('aria-label').split(':')[0]);
    return Object.fromEntries([...card.querySelectorAll('.ring-seg')].map((s, i) => {
      const t = tiles[names[i]];
      const probe = document.createElement('i'); probe.style.color = 'var(--c)'; t.append(probe);
      const same = getComputedStyle(probe).color === getComputedStyle(s).stroke; probe.remove();
      return [names[i], same && t.dataset.color === s.dataset.color ? s.dataset.color : `ungleich ${t.dataset.color}/${s.dataset.color}`];
    }));
  })));
  const WANT = { 'Miete & Wohnen': 'blau', Lebensmittel: 'gruen', Kleidung: 'magenta', Haustier: 'gold', 'Telefon & Internet': 'himmel',
    'Urlaub & Reisen': 'tuerkis', 'Freizeit & Hobby': 'limette', Gehalt: 'smaragd', Verkäufe: 'beere' };
  const same = (a, b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());
  let map = await ringMap();
  check('Monat: jeder Ringteil in der Farbe seines Symbols', same(map, WANT), JSON.stringify(map));
  await go('#/finanzen/jahr', '.expense-card .ring-seg');
  map = await ringMap();
  check('Jahr: dieselben Farben', same(map, WANT), JSON.stringify(map));

  const bookingColors = () => page.$$eval('.rows .row', (rs) => Object.fromEntries(rs.map((r) => [r.querySelector('.row-title').textContent, r.querySelector('.cat-tile').dataset.color])));
  await go('#/finanzen/buchungen', '.row .cat-tile');
  const showAll = async () => { const b = await page.$('.more-btn[aria-expanded="false"]'); if (b) await b.click(); };
  await showAll();
  check('Buchungen: dieselben Farben', same(await bookingColors(), WANT), JSON.stringify(await bookingColors()));

  const formColors = async () => {
    await page.click('#fab'); await page.waitForSelector('#cat-picker-btn'); await page.click('#cat-picker-btn');
    const list = await page.$$eval('.picker-option', (os) => Object.fromEntries(os.map((o) => [o.dataset.id, o.querySelector('.cat-tile').dataset.color])));
    await page.click('.picker-option[data-id="cat-wohnen"]');
    return { list, chosen: await page.$eval('#cat-picker .picker-lead .cat-tile', (e) => e.dataset.color) };
  };
  let form = await formColors();
  check('Formular: 16 Ausgaben, 16 verschiedene Farben; gewählte in ihrer Farbe', Object.keys(form.list).length === 16
    && new Set(Object.values(form.list)).size === 16 && form.chosen === 'blau', JSON.stringify(form.list));

  // --- In den Einstellungen ändern ---
  await go('#/einstellungen', '#nav-cat-expense');
  await page.click('#nav-cat-expense');
  await page.waitForSelector('.cat-row .cat-tile');
  const open = async (name) => { await page.click(`.cat-row:has-text("${name}") .cat-main`); await page.waitForSelector('.color-opt'); };
  const editor = () => page.evaluate(() => ({
    pressed: [...document.querySelectorAll('.color-opt[aria-pressed="true"]')].map((b) => b.dataset.color).join(),
    preview: document.querySelector('.cat-preview .cat-tile').dataset.color,
    icon: document.querySelector('.cat-preview .cat-tile').dataset.icon,
    note: document.querySelector('.color-note').textContent,
  }));
  const save = async () => { await page.click('.sheet:last-of-type .round-btn.confirm'); await page.waitForFunction(() => !document.querySelector('.color-opt')); };
  await open('Miete');
  let e = await editor();
  check('Bearbeiten: aktuelle Farbe markiert und benannt', e.pressed === 'blau' && e.preview === 'blau' && e.note === 'Blau', JSON.stringify(e));
  const size = await page.$$eval('.color-opt', (bs) => bs.map((b) => { const r = b.getBoundingClientRect(); const d = b.firstChild.getBoundingClientRect(); return [r.width, r.height, d.width, d.height]; }));
  check('20 Farben zum Antippen (mind. 44 px), alle rund', size.length === 20 && size.every(([w, h, a, b]) => w >= 44 && h >= 44 && a === b), size[0].join(' × '));
  await page.click('.color-opt[data-color="lila"]');
  e = await editor();
  check('Vergebene Farbe: Hinweis, wer sie schon hat; Symbol bleibt', e.preview === 'lila' && e.icon === 'house' && e.note === 'Lila – hat auch „Abos & Mitgliedschaften“', JSON.stringify(e));
  await page.click('.color-opt[data-color="indigo"]');
  e = await editor();
  check('Freie Farbe: Vorschau sofort, kein Hinweis', e.pressed === 'indigo' && e.preview === 'indigo' && e.note === 'Indigo', JSON.stringify(e));
  await save();
  check('Kategorienliste zeigt die neue Farbe', (await page.$eval('.cat-row:has-text("Miete") .cat-tile', (x) => x.dataset.color)) === 'indigo');
  await go('#/finanzen/monat', '.expense-card .ring-seg');
  map = await ringMap();
  check('Nach dem Neustart: Ring und Liste in der neuen Farbe', same(map, { ...WANT, 'Miete & Wohnen': 'indigo' }), JSON.stringify(map));
  await go('#/finanzen/buchungen', '.row .cat-tile');
  await showAll();
  check('… Buchungen auch', (await bookingColors())['Miete & Wohnen'] === 'indigo');
  form = await formColors();
  check('… Formular auch', form.chosen === 'indigo');

  // --- Neue Kategorie: Vorschlag frei und passend zum Namen, eigene Wahl bleibt ---
  await go('#/einstellungen', '#nav-cat-income');
  await page.click('#nav-cat-income');
  await page.click('.sheet button:has-text("+ Neue Kategorie")');
  await page.waitForSelector('.color-opt');
  const taken = ['smaragd', 'gold', 'indigo', 'rosa', 'oliv', 'beere', 'grau']; // die vorbelegten Einnahmen
  e = await editor();
  check('Neu: Vorschlag ist noch frei', e.preview !== 'grau' && !taken.includes(e.preview) && !e.note.includes('hat auch'), JSON.stringify(e));
  await page.fill('#cat-name', 'Kindergeld');
  e = await editor();
  check('Neu: Farbe folgt dem Namen (Kinderwagen → Hellblau)', e.icon === 'stroller' && e.preview === 'himmel' && e.pressed === 'himmel', JSON.stringify(e));
  await page.click('.color-opt[data-color="orange"]');
  await page.fill('#cat-name', 'Bargeld');
  e = await editor();
  check('Neu: selbst gewählte Farbe bleibt, Symbol folgt weiter', e.icon === 'banknote' && e.preview === 'orange', JSON.stringify(e));
  await save();
  const saved = await page.evaluate(async () => (await import('./js/data.js')).state.categories.find((c) => c.name === 'Bargeld'));
  check('Neu: Farbe gespeichert', saved?.color === 'orange' && saved.icon === 'banknote', JSON.stringify(saved));

  // --- Backup ---
  const bk = await page.evaluate(async () => {
    const b = await import('./js/backup.js');
    const d = await import('./js/data.js');
    const { file } = await b.createBackupFile();
    const raw = JSON.parse(await file.text());
    raw.categories.push({ id: 'cat-x', type: 'expense', name: 'X', color: 'red;background:url(x)', updatedAt: '2026-12-01T00:00:00.000Z' });
    // Kategorie aus einem älteren Backup: eigene, ohne Farbe
    raw.categories.push({ id: 'cat-y', type: 'income', name: 'Katzensitten', updatedAt: '2026-12-01T00:00:00.000Z' });
    raw.categories.find((c) => c.id === 'cat-kleidung').color = 'rot';
    raw.categories.find((c) => c.id === 'cat-kleidung').updatedAt = '2027-01-01T00:00:00.000Z';
    const parsed = await b.readBackupFile(new File([JSON.stringify(raw)], 'x.json'));
    const x = parsed.categories.find((c) => c.id === 'cat-x');
    await b.applyBackup(parsed, 'merge');
    const color = (id) => d.state.categories.find((c) => c.id === id)?.color;
    const income = d.categoriesFor('income').filter((c) => c.id !== 'cat-y');
    const { categoryColorKey } = await import('./js/catColors.js');
    return { miete: parsed.categories.find((c) => c.id === 'cat-wohnen').color, bad: 'color' in x, newer: color('cat-kleidung'), x: color('cat-x'), y: color('cat-y'),
      yFree: !income.some((c) => categoryColorKey(c) === color('cat-y')) };
  });
  check('Backup: Farbe bleibt erhalten, Ungültiges fällt weg', bk.miete === 'indigo' && !bk.bad, JSON.stringify(bk));
  check('Zusammenführen: neuere Farbe gewinnt, fehlende werden ergänzt', bk.newer === 'rot' && !!bk.x && !!bk.y && bk.yFree, JSON.stringify(bk));

  // --- Lesbarkeit und Unabhängigkeit von der Akzentfarbe ---
  const measure = () => page.evaluate(async () => {
    const { COLORS } = await import('./js/catColors.js');
    const box = document.createElement('div'); document.body.append(box);
    const rgb = (v) => { box.style.color = ''; box.style.color = v; return getComputedStyle(box).color.match(/[\d.]+/g).slice(0, 3).map(Number); };
    const lum = (c) => c.map((x) => x / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)).reduce((s, x, i) => s + x * [0.2126, 0.7152, 0.0722][i], 0);
    const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    const out = { tile: 99, ring: 99, values: [] };
    for (const [key] of COLORS) {
      box.dataset.color = key;
      for (const part of ['--c', '--c-a', '--c-b']) out.tile = Math.min(out.tile, ratio(rgb(`var(${part})`), rgb('var(--on-cat)')));
      out.ring = Math.min(out.ring, ratio(rgb('var(--c)'), rgb('var(--surface)')));
      out.values.push(rgb('var(--c)').join());
    }
    box.remove();
    return out;
  });
  const seen = {};
  for (const theme of ['light', 'dark']) {
    await page.evaluate((t) => localStorage.setItem('haushaltsbuch.theme', t), theme);
    for (const accent of ['', 'beere']) {
      await page.evaluate((a) => (a ? localStorage.setItem('haushaltsbuch.accent', a) : localStorage.removeItem('haushaltsbuch.accent')), accent);
      await page.reload(); await page.waitForSelector('.page-title');
      const m = await measure();
      if (!accent) {
        seen[theme] = m.values.join('|');
        check(`${theme}: Symbol auf Kachel und Ring auf Kasten mind. 3 : 1, 20 verschiedene Farben`, m.tile >= 3 && m.ring >= 3 && new Set(m.values).size === 20, `${m.tile.toFixed(2)} / ${m.ring.toFixed(2)}`);
      } else check(`${theme}: andere Akzentfarbe ändert die Kategorien nicht`, m.values.join('|') === seen[theme]);
    }
  }
  check('Hell und dunkel haben eigene Farbwerte', seen.light !== seen.dark);
  await page.evaluate(() => localStorage.removeItem('haushaltsbuch.theme'));
  const auto = async (colorScheme) => { await page.emulateMedia({ colorScheme }); return (await measure()).values.join('|'); };
  await page.reload(); await page.waitForSelector('.page-title');
  check('„Automatisch“ nimmt dieselben Werte wie von Hand', (await auto('dark')) === seen.dark && (await auto('light')) === seen.light);

  check('Keine Fehler in der Konsole', errors.length === 0, errors.join(' | '));
  await browser.close();
  const failed = results.filter((x) => !x).length;
  console.log(failed ? `${failed} fehlgeschlagen` : 'alle Prüfungen bestanden');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
