// Misst die senkrechten Abstände zwischen allen Kästen/Blöcken jeder Seite (Lücke = Oberkante − Unterkante davor).
const { chromium, devices } = require('playwright');

const { APP, DESIGN, useDesign, CALM } = require('./lib');
const strict = process.argv[2] === 'check';

(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ ...devices['iPhone 13'], ...CALM, locale: 'de-DE', timezoneId: 'Europe/Berlin' })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.stack || e)));
  await page.clock.setFixedTime(new Date('2026-12-15T10:00:00+01:00'));
  await useDesign(page);
  await page.goto(APP);
  await page.waitForSelector('.page-title');
  await page.evaluate(async () => {
    const d = await import('./js/data.js');
    const r = await import('./js/recurring.js');
    // Backup fällig lassen, damit auch der Hinweis-Kasten gemessen wird
    await d.updateLocal({ installHintDismissed: true, lastBackupAt: new Date(Date.now() - 60 * 864e5).toISOString(), bookingsAtLastBackup: 0 }, { silent: true });
    const add = (type, amount, cat, desc, date) => d.saveBooking({ type, amountCents: amount, categoryId: cat, description: desc, date });
    for (let m = 1; m <= 12; m += 1) {
      const mm = String(m).padStart(2, '0');
      await add('income', 214800, 'cat-gehalt', '', `2026-${mm}-01`);
      for (const [i, c] of ['cat-wohnen', 'cat-lebensmittel', 'cat-nebenkosten', 'cat-mobilitaet', 'cat-telefon', 'cat-abos', 'cat-essen-gehen'].entries()) {
        await add('expense', 60000 - i * 7000, c, '', `2026-${mm}-${String(i + 3).padStart(2, '0')}`);
      }
    }
    for (let m = 1; m <= 10; m += 1) await d.saveHours(`2026-${String(m).padStart(2, '0')}`, { workedSec: 170 * 3600, paidSec: 168 * 3600, azkSec: 0, note: '' });
    await r.saveRecurring({ type: 'expense', amountCents: 1799, categoryId: 'cat-abos', description: 'Streaming', startDate: '2026-12-14', interval: 1, limit: null });
    await r.saveRecurring({ type: 'expense', amountCents: 2999, categoryId: 'cat-abos', description: 'Fitness', startDate: '2026-09-05', interval: 1, limit: 3 });
  });

  // Blöcke: sichtbare Elemente mit eigener Fläche/Rahmen oder Bedienelemente; Hüllen ohne Fläche werden durchlaufen
  const measure = (rootSel) => page.evaluate((sel) => {
    const root = document.querySelector(sel);
    const blocks = [];
    const isBox = (el) => {
      const cs = getComputedStyle(el);
      if (el.matches('.page-head, .card, .rows, .notice, .hint-row, .btn, .segmented, .search-row, .filter-pill, .empty, .filter-summary, p, .credit, .view-switch, .chips')) return true;
      return cs.backgroundColor !== 'rgba(0, 0, 0, 0)' || parseFloat(cs.borderTopWidth) > 0;
    };
    const walk = (el) => {
      for (const c of el.children) {
        if (!c.offsetParent && getComputedStyle(c).position !== 'fixed') continue;
        if (c.matches('.sr-only')) continue; // nur für VoiceOver, unsichtbar
        const r = c.getBoundingClientRect();
        if (r.height < 1) continue;
        if (isBox(c)) blocks.push({ el: c, top: r.top + scrollY, bottom: r.bottom + scrollY, name: (c.className || c.tagName).toString().split(' ').slice(0, 2).join('.') });
        else walk(c);
      }
    };
    walk(root);
    blocks.sort((a, b) => a.top - b.top);
    const out = [];
    for (let i = 1; i < blocks.length; i += 1) {
      const a = blocks[i - 1]; const b = blocks[i];
      if (b.top < a.bottom - 1) continue; // nebeneinander/innen
      const label = (el) => el.querySelector?.('.ov-title, .page-title, h2, strong')?.textContent || el.textContent.trim().slice(0, 24);
      out.push({ gap: Math.round(b.top - a.bottom), from: `${a.name} „${label(a.el)}“`, to: `${b.name} „${label(b.el)}“` });
    }
    return out;
  }, rootSel);

  const all = [];
  for (const hash of ['#/uebersicht', '#/finanzen/buchungen', '#/finanzen/monat', '#/finanzen/jahr', '#/stunden', '#/einstellungen']) {
    await page.evaluate((hh) => { location.hash = hh; }, hash);
    await page.reload();
    await page.waitForSelector('.page-head');
    await page.waitForTimeout(350);
    console.log(`\n== ${hash}`);
    for (const g of await measure('#view')) { all.push({ page: hash, ...g }); console.log(`${String(g.gap).padStart(4)}  ${g.from}  →  ${g.to}`); }
  }
  // mit aktivem Filter (Schild + Summenzeile)
  await page.evaluate(() => { location.hash = '#/finanzen/monat'; });
  await page.reload();
  await page.click('button:has-text("Buchungen im Dezember 2026")');
  await page.waitForSelector('.filter-pill');
  await page.waitForTimeout(250);
  console.log('\n== Buchungen mit Filter');
  for (const g of await measure('#view')) { all.push({ page: 'filter', ...g }); console.log(`${String(g.gap).padStart(4)}  ${g.from}  →  ${g.to}`); }
  // Daueraufträge (Blatt)
  await page.click('#rec-open');
  await page.waitForSelector('#rec-active');
  console.log('\n== Daueraufträge');
  for (const g of await measure('.sheet .sheet-body')) { all.push({ page: 'dauer', ...g }); console.log(`${String(g.gap).padStart(4)}  ${g.from}  →  ${g.to}`); }

  if (errors.length) console.log('Fehler:', errors.join(' | '));
  await browser.close();
  if (strict) {
    const want = DESIGN === 'flach' ? 16 : 18; // --gap in css/tiefe.css
    // Zwischen Kästen überall gleich viel; Ausnahmen: Seitentitel (eigener Abstand) und Gruß/Text unter dem letzten Kasten
    // Ausnahmen mit Absicht: Seitentitel (20 px), Filter-Schilder gehören eng zur Suche, Gruß unter „App“
    const grouped = (g) => g.to.startsWith('chips.filter-chips') || g.to.startsWith('list-summary') || g.to.startsWith('credit');
    const bad = all.filter((g) => !g.from.startsWith('page-head') && !grouped(g) && g.gap !== want);
    for (const b of bad) console.log('ABWEICHUNG', b.page, b.gap, b.from, '→', b.to);
    console.log(bad.length ? `${bad.length} Abweichungen` : 'alle Prüfungen bestanden');
    process.exit(bad.length ? 1 : 0);
  }
})().catch((e) => { console.error(e); process.exit(1); });
