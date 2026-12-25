// Ragt bei 320 px Breite (kleinstes iPhone) irgendwo etwas über den Rand? (Seiten und Fenster)
const { chromium, devices } = require('playwright');
const { SEED } = require('./seed.js');
const { APP, useDesign, CALM } = require('./lib');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'], ...CALM, viewport: { width: 320, height: 568 }, deviceScaleFactor: 1, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date('2026-12-15T10:00:00+01:00'));
  await useDesign(page);
  await page.goto(APP);
  await page.waitForSelector('.page-title');
  await page.evaluate(SEED);
  let tooWide = 0;
  const wide = async (label) => {
    const r = await page.evaluate(() => ({
      doc: document.documentElement.scrollWidth,
      sheet: [...document.querySelectorAll('.sheet')].map((s) => s.scrollWidth),
    }));
    const bad = r.doc > 320 || r.sheet.some((w) => w > 320);
    if (bad) tooWide += 1;
    console.log(`${bad ? 'ZU BREIT' : 'ok      '} ${label} ${JSON.stringify(r)}`);
  };
  for (const hash of ['#/uebersicht', '#/finanzen/buchungen', '#/finanzen/monat', '#/finanzen/jahr', '#/stunden', '#/einstellungen']) {
    await page.evaluate((h) => { location.hash = h; }, hash);
    await page.waitForTimeout(500);
    await wide(hash);
  }
  await page.click('#nav-cat-expense');
  await page.waitForSelector('.sheet .cat-row');
  await wide('Kategorien');
  await page.click('#cat-sort');
  await wide('Kategorien sortieren');
  await browser.close();
  console.log(tooWide ? `${tooWide} Ansichten zu breit` : 'alle Prüfungen bestanden');
  process.exit(tooWide ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
