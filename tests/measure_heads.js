// Misst je Kasten: Strich unter dem Kopf? Abstand Kopf (Symbol-Unterkante) → erste sichtbare Schrift darunter.
const { chromium, devices } = require('playwright');

const { APP, useDesign, CALM } = require('./lib');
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
    await d.updateLocal({ installHintDismissed: true, lastBackupAt: new Date(Date.now() + 864e5).toISOString() }, { silent: true });
    const add = (type, amount, cat, desc, date) => d.saveBooking({ type, amountCents: amount, categoryId: cat, description: desc, date });
    for (let m = 1; m <= 12; m += 1) {
      const mm = String(m).padStart(2, '0');
      await add('income', 240000, 'cat-gehalt', '', `2026-${mm}-01`);
      await add('income', 25000, 'cat-nebeneinkuenfte', 'Nebenjob', `2026-${mm}-02`);
      for (const [i, c] of ['cat-wohnen', 'cat-lebensmittel', 'cat-nebenkosten', 'cat-mobilitaet', 'cat-telefon', 'cat-abos', 'cat-essen-gehen'].entries()) {
        await add('expense', 60000 - i * 7000, c, '', `2026-${mm}-${String(i + 3).padStart(2, '0')}`);
      }
    }
    await d.saveHours('2026-10', { workedSec: 170 * 3600, paidSec: 168 * 3600, azkSec: 0, note: '' });
    await r.saveRecurring({ type: 'expense', amountCents: 1799, categoryId: 'cat-abos', description: 'Streaming', startDate: '2026-12-14', interval: 1, limit: null });
    await r.saveRecurring({ type: 'expense', amountCents: 2999, categoryId: 'cat-abos', description: 'Fitness', startDate: '2026-09-05', interval: 1, limit: 3 });
  });

  const measure = () => page.evaluate(() => {
    const textTop = (el) => {
      // erste Textzeile im Element: Rechteck des ersten Textknotens
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.textContent.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP) });
      const n = walker.nextNode();
      if (!n) return el.getBoundingClientRect().top;
      const range = document.createRange();
      range.selectNodeContents(n);
      return range.getBoundingClientRect().top;
    };
    return [...document.querySelectorAll('.ov-head')].filter((hd) => hd.offsetParent && !hd.closest('.tap-card') && !hd.closest('.hours-card')).map((hd) => {
      // erstes sichtbares Element nach dem Kopf (eingeklappter Inhalt, z. B. „So rechnet die App“, zählt nicht)
      let next = hd.nextElementSibling;
      while (next && !next.offsetParent) next = next.nextElementSibling;
      const cs = getComputedStyle(hd);
      // Bezug: Unterkante des Symbols – ohne Symbol die Unterkante der Überschrift (Schrift)
      const iconEl = hd.querySelector('.ov-icon');
      const titleRange = document.createRange();
      titleRange.selectNodeContents(hd.querySelector('.ov-title'));
      const icon = iconEl ? iconEl.getBoundingClientRect() : titleRange.getBoundingClientRect();
      const cardTop = hd.closest('.card').getBoundingClientRect().top;
      const nextEl = next && (next.classList.contains('rows') || next.classList.contains('cat-list') ? next.firstElementChild : next);
      // Bedienelemente und Diagramme: Abstand bis zur Kante; Text: bis zur ersten Schriftzeile
      const boxy = nextEl && nextEl.matches('.btn-pair, .segmented, .ring-wrap, .chart-box, button.btn, .btn-row');
      const boxTop = nextEl && (nextEl.matches('.ring-wrap') ? nextEl.querySelector('svg').getBoundingClientRect().top : nextEl.getBoundingClientRect().top);
      return {
        title: hd.querySelector('.ov-title').textContent,
        line: cs.borderBottomStyle !== 'none' && parseFloat(cs.borderBottomWidth) > 0,
        gap: nextEl ? Math.round((boxy ? boxTop : textTop(nextEl)) - icon.bottom) : null,
        kind: boxy ? 'Kante' : 'Text',
        iconLeft: Math.round(icon.left - hd.closest('.card').getBoundingClientRect().left),
        hasIcon: !!iconEl,
        top: Math.round(titleRange.getBoundingClientRect().top - cardTop),
        next: nextEl ? nextEl.className.split(' ')[0] : null,
      };
    });
  });

  const all = [];
  for (const hash of ['#/uebersicht', '#/finanzen/buchungen', '#/finanzen/monat', '#/finanzen/jahr', '#/stunden', '#/einstellungen']) {
    await page.evaluate((hh) => { location.hash = hh; }, hash);
    await page.reload();
    await page.waitForSelector('.ov-head');
    await page.waitForTimeout(300);
    for (const m of await measure()) all.push({ page: hash, ...m });
  }
  await page.evaluate(() => { location.hash = '#/finanzen/buchungen'; });
  await page.reload();
  await page.click('#rec-open');
  await page.waitForSelector('#rec-active');
  for (const m of await measure()) all.push({ page: 'daueraufträge', ...m });

  // Übersicht: antippbare Kästen (Referenz, die dem Nutzer gefällt)
  await page.evaluate(() => { location.hash = '#/uebersicht'; });
  await page.reload();
  await page.waitForSelector('#ov-month');
  const ref = await page.evaluate(() => {
    const hd = document.querySelector('#ov-month .ov-head');
    const icon = hd.querySelector('.ov-icon').getBoundingClientRect();
    const lbl = document.querySelector('#ov-month .stat-label');
    const r = document.createRange(); r.selectNodeContents(lbl.firstChild);
    return Math.round(r.getBoundingClientRect().top - icon.bottom);
  });

  const seen = new Set();
  for (const m of all) {
    const key = `${m.page}|${m.title.replace(/\d{4}/, 'JJJJ').replace(/^(Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)/, 'Monat')}`;
    if (seen.has(key)) continue;
    seen.add(key);
    console.log(`${m.line ? 'STRICH ' : '       '} ${m.hasIcon ? 'Symbol' : 'Text  '} gap=${String(m.gap).padStart(3)} (${m.kind}) oben=${m.top}  left=${m.iconLeft}  ${m.page}  „${m.title}“  → ${m.next}`);
  }
  console.log('Referenz Übersicht (Dezember → Einnahmen):', ref);
  const gaps = all.map((m) => m.gap).filter((g) => g != null);
  console.log('Abstände min/max:', Math.min(...gaps), Math.max(...gaps), 'Striche:', all.filter((m) => m.line).length);
  if (errors.length) console.log('Fehler:', errors.join(' | '));
  await browser.close();
  if (strict) {
    const ok = all.every((m) => !m.line) && gaps.every((g) => g >= 14 && g <= 24) && errors.length === 0;
    console.log(ok ? 'alle Prüfungen bestanden' : 'Prüfung fehlgeschlagen');
    process.exit(ok ? 0 : 1);
  }
})().catch((e) => { console.error(e); process.exit(1); });
