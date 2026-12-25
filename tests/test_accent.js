// Akzentfarbe wählen: Einstellungen → Darstellung; gilt sofort, bleibt nach Neustart, hell und dunkel.
const { chromium, devices } = require('playwright');
const path = require('path');

const { APP, BASE, ROOT, OUT, CALM } = require('./lib');
const results = [];
const check = (name, ok, info = '') => { results.push(!!ok); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${info ? ' – ' + info : ''}`); };
const KEYS = ['standard', 'ozean', 'petrol', 'beere', 'bernstein', 'graphit'];

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'], ...CALM, viewport: { width: 390, height: 844 }, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.clock.setFixedTime(new Date('2026-12-15T10:00:00+01:00'));
  await page.goto(APP);
  await page.waitForSelector('.page-title');
  await page.evaluate(async () => {
    const d = await import('./js/data.js');
    await d.updateLocal({ installHintDismissed: true, lastBackupAt: new Date(Date.now() + 864e5).toISOString() }, { silent: true });
    await d.saveBooking({ type: 'expense', amountCents: 6234, categoryId: 'cat-lebensmittel', description: 'Wocheneinkauf', date: '2026-12-12' });
    await d.saveBooking({ type: 'income', amountCents: 285000, categoryId: 'cat-gehalt', description: '', date: '2026-12-01' });
  });
  const vars = () => page.evaluate(() => {
    const cs = getComputedStyle(document.documentElement);
    const g = (n) => cs.getPropertyValue(n).trim();
    return { attr: document.documentElement.dataset.accent || null, accent: g('--accent'), ink: g('--accent-ink'), on: g('--on-accent'),
      fab: getComputedStyle(document.querySelector('#fab')).backgroundImage, ls: localStorage.getItem('haushaltsbuch.accent') };
  });

  await page.goto(APP + '#/einstellungen');
  await page.waitForSelector('.accent-opt');
  const opts = await page.$$eval('.accent-opt', (bs) => bs.map((b) => [b.dataset.accent, b.textContent, b.getAttribute('aria-pressed')]));
  check('Sechs Akzentfarben zur Auswahl', JSON.stringify(opts.map((o) => o[0])) === JSON.stringify(KEYS), JSON.stringify(opts));
  check('Standard ist gewählt', opts[0][2] === 'true' && opts.slice(1).every((o) => o[2] === 'false'));
  let v = await vars();
  check('Standard: kein Attribut, Blau-Lila', v.attr === null && v.accent === '#5b45e6' && v.fab.includes('rgb(37, 99, 235)'), JSON.stringify(v));

  // Alle Kreise zeigen ihren eigenen Verlauf
  const dots = await page.$$eval('.accent-dot', (ds) => ds.map((d) => getComputedStyle(d).backgroundImage));
  check('Jeder Kreis hat einen eigenen Verlauf', new Set(dots).size === 6 && dots.every((d) => d.startsWith('linear-gradient')), dots.length);

  await page.click('.accent-opt[data-accent="ozean"]');
  v = await vars();
  check('Ozean: sofort angewendet und gemerkt', v.attr === 'ozean' && v.accent === '#1660b8' && v.ls === 'ozean' && v.fab.includes('rgb(3, 105, 161)'), JSON.stringify(v));
  check('Auswahl markiert', (await page.$eval('.accent-opt[aria-pressed="true"]', (b) => b.dataset.accent)) === 'ozean');

  // Nach Neustart: schon vor dem App-Code gesetzt (kein Aufflackern)
  await page.reload();
  const early = await page.evaluate(() => document.documentElement.dataset.accent);
  await page.waitForSelector('.accent-opt');
  check('Nach Neustart weiterhin Ozean', early === 'ozean' && (await page.$eval('.accent-opt[aria-pressed="true"]', (b) => b.dataset.accent)) === 'ozean');

  // Dunkel: dunkle Variante der Akzentfarbe
  await page.click('.segmented-3 button:has-text("Dunkel")');
  v = await vars();
  check('Ozean dunkel', v.accent === '#4fb3f2' && v.on === '#06131f' && v.fab.includes('rgb(96, 165, 250)'), JSON.stringify(v));
  await page.click('.accent-opt[data-accent="bernstein"]');
  v = await vars();
  check('Bernstein dunkel', v.accent === '#f6a623' && v.on === '#231203', JSON.stringify(v));
  await page.click('.segmented-3 button:has-text("Hell")');
  v = await vars();
  check('Bernstein hell (dunkle Schrift auf Bernstein)', v.accent === '#c46a00' && v.on === '#231203' && v.ink === '#8f4a06', JSON.stringify(v));

  // Diagrammfarben bleiben fest
  const chart = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--chart-plus').trim());
  check('Diagrammfarben ändern sich nicht', chart === '#5b45e6', chart);

  // Zurück auf Standard → Schlüssel entfernt
  await page.click('.accent-opt[data-accent="standard"]');
  v = await vars();
  check('Standard: Schlüssel entfernt', v.attr === null && v.ls === null && v.accent === '#5b45e6', JSON.stringify(v));

  // Ungültiger gespeicherter Wert → Standard
  await page.evaluate(() => localStorage.setItem('haushaltsbuch.accent', 'gibtsnicht'));
  await page.reload();
  await page.waitForSelector('.accent-opt');
  v = await vars();
  check('Ungültiger Wert → Standard', v.attr === null && v.accent === '#5b45e6' && (await page.$eval('.accent-opt[aria-pressed="true"]', (b) => b.dataset.accent)) === 'standard', JSON.stringify(v));

  // Bilder: Einstellungen, Übersicht und Formular in jeder Farbe
  for (const theme of ['light', 'dark']) {
    for (const key of KEYS) {
      await page.evaluate(([t, a]) => {
        localStorage.setItem('haushaltsbuch.theme', t);
        if (a === 'standard') localStorage.removeItem('haushaltsbuch.accent'); else localStorage.setItem('haushaltsbuch.accent', a);
        location.hash = '#/einstellungen';
      }, [theme, key]);
      await page.reload();
      await page.waitForSelector('.accent-opt');
      await page.evaluate(() => document.querySelector('#accent-label').scrollIntoView({ block: 'center' }));
      await page.waitForTimeout(150);
      await page.screenshot({ path: path.join(OUT, `ac-${theme}-${key}-einst.png`) });
      await page.evaluate(() => { location.hash = '#/finanzen/buchungen'; });
      await page.waitForSelector('.view-switch');
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(OUT, `ac-${theme}-${key}-fin.png`) });
    }
  }

  check('keine Fehler in der Konsole', errors.length === 0, errors.join(' | '));
  await browser.close();
  const ok = results.every(Boolean);
  console.log(ok ? 'alle Prüfungen bestanden' : `${results.filter((x) => !x).length} fehlgeschlagen`);
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
