// Kategorie-Liste im Formular: eine Liste, zuletzt benutzte oben; nach Auswahl kein Sprung zur Beschreibung.
const { chromium, devices } = require('playwright');
const { APP, BASE, ROOT, OUT, CALM } = require('./lib');
const results = [];
const check = (n, ok, info = '') => { results.push(ok); console.log(`${ok ? 'OK  ' : 'FAIL'} ${n}${info ? ' – ' + info : ''}`); };
(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ ...devices['iPhone 13'], ...CALM, locale: 'de-DE' })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(APP);
  await page.waitForSelector('.page-title');
  const add = async (amount, cat) => {
    await page.click('#fab');
    await page.waitForSelector('#amount');
    await page.fill('#amount', amount);
    await page.click('#cat-picker-btn');
    await page.click(`#cat-picker-panel .picker-option:has-text("${cat}")`);
    const active = await page.evaluate(() => document.activeElement?.id || document.activeElement?.tagName);
    await page.click('.sheet .round-btn.confirm');
    await page.waitForSelector('.sheet form', { state: 'detached' });
    return active;
  };
  const a1 = await add('12', 'Kleidung');
  check('Nach Auswahl kein Sprung zur Beschreibung', a1 !== 'desc' && a1 !== 'amount', a1);
  await add('30', 'Freizeit & Hobby');
  await page.click('#fab');
  await page.click('#cat-picker-btn');
  const names = await page.$$eval('#cat-picker-panel .picker-option', (els) => els.map((e) => e.textContent.trim()));
  check('Keine Zwischenüberschriften', !(await page.$('#cat-picker-panel .picker-group')));
  check('Zuletzt benutzte oben (neueste zuerst)', names[0] === 'Freizeit & Hobby' && names[1] === 'Kleidung', names.slice(0, 3).join(', '));
  check('Jede Kategorie genau einmal', new Set(names).size === names.length && names.length === 15, String(names.length));
  check('Rest in gewohnter Reihenfolge', names[2] === 'Lebensmittel' && names[3] === 'Miete & Wohnen', names.slice(2, 5).join(', '));
  check('keine Fehler', errors.length === 0, errors.join(' | '));
  await browser.close();
  process.exit(results.every(Boolean) ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
