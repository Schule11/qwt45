// Einheitliche Überschriften: In Übersicht, Finanzen (Buchungen/Monat/Jahr) und Stunden steht jede
// Überschrift mit Symbol im Kasten – keine grauen Überschriften über den Kästen.
const { chromium, devices } = require('playwright');

const { APP, BASE, ROOT, OUT, CALM } = require('./lib');
const results = [];
const check = (name, ok, info = '') => { results.push(!!ok); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${info ? ' – ' + info : ''}`); };

(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ ...devices['iPhone 13'], ...CALM, locale: 'de-DE', timezoneId: 'Europe/Berlin' })).newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e.stack || e)));
  await page.clock.setFixedTime(new Date('2026-12-15T10:00:00+01:00'));
  await page.goto(APP);
  await page.waitForSelector('.page-title');

  // Leere App: Übersicht und Stunden
  for (const [name, hash] of [['Übersicht (leer)', '#/uebersicht'], ['Stunden (leer)', '#/stunden']]) {
    await page.evaluate((hh) => { location.hash = hh; }, hash);
    await page.waitForTimeout(250);
    const r = await page.evaluate(() => ({
      titles: document.querySelectorAll('#view .section-title').length,
      heads: [...document.querySelectorAll('#view .ov-title')].map((t) => t.textContent),
    }));
    check(`${name}: keine Überschrift außerhalb`, r.titles === 0, r.heads.join(' | '));
  }

  await page.evaluate(async () => {
    const d = await import('./js/data.js');
    await d.updateLocal({ installHintDismissed: true, lastBackupAt: new Date(Date.now() + 864e5).toISOString() }, { silent: true });
    for (let m = 1; m <= 12; m += 1) {
      const mm = String(m).padStart(2, '0');
      await d.saveBooking({ type: 'income', amountCents: 240000, categoryId: 'cat-gehalt', description: '', date: `2026-${mm}-01` });
      await d.saveBooking({ type: 'expense', amountCents: 65000, categoryId: 'cat-wohnen', description: 'Miete', date: `2026-${mm}-02` });
    }
    await d.saveHours('2026-10', { workedSec: 170 * 3600, paidSec: 168 * 3600, azkSec: 0, note: '' });
  });

  const expected = {
    '#/uebersicht': ['Dezember 2026', 'Jahr 2026', 'Überstunden', 'Zuletzt erfasst'],
    '#/finanzen/buchungen': ['Dezember 2026', 'November 2026'],
    '#/finanzen/monat': ['Wohin ging das Geld?', 'Woher kam das Geld?'],
    '#/finanzen/jahr': ['Einnahmen & Ausgaben', 'Monate', 'Wohin ging das Geld?', 'Woher kam das Geld?'],
    // Der Jahreskasten blättert mit ‹ 2026 › (wie Finanzen → Jahr) – das Jahr ist dort die Überschrift
    // Export steht jetzt im Kasten „Aktueller Stand“; „So rechnet die App“ ist eingeklappt (Überschrift = Knopf)
    '#/stunden': ['Aktueller Stand', 'Überstunden je Monat', 'Monate 2026', 'So rechnet die App'],
  };
  for (const [hash, heads] of Object.entries(expected)) {
    await page.evaluate((hh) => { location.hash = hh; }, hash);
    await page.reload();
    await page.waitForSelector('.ov-head');
    await page.waitForTimeout(250);
    const r = await page.evaluate(() => {
      // Jeder Kasten beginnt mit einem Kopf (Ausnahme: Kasten mit ‹ Monat/Jahr ›, der hat das Blättern als Kopf)
      const cards = [...document.querySelectorAll('#view .card')].filter((c) => !c.querySelector('.period-nav'));
      return {
        titles: document.querySelectorAll('#view .section-title').length,
        heads: [...document.querySelectorAll('#view .ov-title')].map((t) => t.textContent),
        withoutHead: cards.filter((c) => !(c.firstElementChild && c.firstElementChild.classList.contains('ov-head'))).map((c) => c.className),
        // Symbole nur auf der Übersicht, sonst reine Text-Überschriften
        iconsOk: [...document.querySelectorAll('#view .ov-head')].every((hd) => !!hd.querySelector('.ov-icon svg') === (location.hash === '#/uebersicht')),
        titleSize: [...new Set([...document.querySelectorAll('#view .ov-title')].map((t) => getComputedStyle(t).fontSize))],
        rowSize: getComputedStyle(document.body).fontSize,
      };
    });
    check(`${hash}: keine grauen Überschriften`, r.titles === 0);
    check(`${hash}: Überschriften im Kasten`, heads.every((t) => r.heads.includes(t)), r.heads.join(' | '));
    check(`${hash}: jeder Kasten beginnt mit Kopf; Symbol nur auf der Übersicht`, r.withoutHead.length === 0 && r.iconsOk, r.withoutHead.join(', '));
    check(`${hash}: Überschrift 22 px (Inhalt 18 px)`, JSON.stringify(r.titleSize) === '["22px"]' && r.rowSize === '18px', `${r.titleSize} / ${r.rowSize}`);
  }

  // Einstellungen
  await page.evaluate(() => { location.hash = '#/einstellungen'; });
  await page.reload();
  await page.waitForSelector('#app-card');
  const st = await page.evaluate(() => ({
    titles: document.querySelectorAll('#view .section-title').length,
    heads: [...document.querySelectorAll('#view .ov-title')].map((t) => t.textContent),
    withoutHead: [...document.querySelectorAll('#view .card')].filter((c) => !c.firstElementChild?.classList.contains('ov-head')).length,
    themeOneLine: [...document.querySelectorAll('.segmented-3 button')].every((b) => b.getBoundingClientRect().height < 50),
  }));
  check('Einstellungen: Überschriften im Kasten', st.titles === 0 && st.withoutHead === 0
    && JSON.stringify(st.heads) === JSON.stringify(['Kategorien', 'Daueraufträge', 'Überstunden', 'Datensicherung', 'Darstellung', 'Übersicht', 'App']), st.heads.join(' | '));
  check('Einstellungen: „Wie Handy“ in einer Zeile', st.themeOneLine);
  check('Einstellungen: keine Symbole an den Überschriften', await page.evaluate(() => !document.querySelector('#view .ov-head .ov-icon')));

  // Daueraufträge (aktiv und beendet)
  await page.evaluate(async () => {
    const r = await import('./js/recurring.js');
    await r.saveRecurring({ type: 'expense', amountCents: 1799, categoryId: 'cat-abos', description: 'Streaming', startDate: '2026-12-14', interval: 1, limit: null });
    await r.saveRecurring({ type: 'expense', amountCents: 2999, categoryId: 'cat-abos', description: 'Fitness', startDate: '2026-09-05', interval: 1, limit: 3 });
  });
  await page.evaluate(() => { location.hash = '#/finanzen/buchungen'; });
  await page.reload();
  await page.click('#rec-open');
  await page.waitForSelector('#rec-active');
  const rc = await page.evaluate(() => ({
    titles: document.querySelectorAll('.sheet .section-title').length,
    heads: [...document.querySelectorAll('.sheet .ov-title')].map((t) => t.textContent),
  }));
  check('Daueraufträge: „Aktiv“ und „Beendet“ im Kasten', rc.titles === 0 && JSON.stringify(rc.heads) === '["Aktiv","Beendet"]', rc.heads.join(' | '));

  check('keine Fehler in der Konsole', errors.length === 0, errors.join(' | '));
  await browser.close();
  const ok = results.every(Boolean);
  console.log(ok ? 'alle Prüfungen bestanden' : `${results.filter((x) => !x).length} fehlgeschlagen`);
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
