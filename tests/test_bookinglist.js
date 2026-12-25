// Finanzen → Buchungen: je Monat die neuesten 5, Rest hinter „Alle … anzeigen“ (nur ohne Suche/Filter).
const { chromium, devices } = require('playwright');
const path = require('path');

const { APP, BASE, ROOT, OUT, CALM } = require('./lib');
const results = [];
const check = (name, ok, info = '') => { results.push(!!ok); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${info ? ' – ' + info : ''}`); };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'], ...CALM, viewport: { width: 390, height: 844 }, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e.stack || e)));
  await page.clock.setFixedTime(new Date('2026-12-15T10:00:00+01:00'));
  await page.goto(APP);
  await page.waitForSelector('.page-title');
  await page.evaluate(async () => {
    const d = await import('./js/data.js');
    await d.updateLocal({ installHintDismissed: true, lastBackupAt: new Date(Date.now() + 864e5).toISOString() }, { silent: true });
    const add = (amount, desc, date) => d.saveBooking({ type: 'expense', amountCents: amount, categoryId: 'cat-lebensmittel', description: desc, date });
    for (let day = 1; day <= 12; day += 1) await add(1000 + day, `Einkauf Dez ${day}`, `2026-12-${String(day).padStart(2, '0')}`);
    for (let day = 1; day <= 6; day += 1) await add(2000 + day, `Kino Nov ${day}`, `2026-11-${String(day).padStart(2, '0')}`);
    for (let day = 1; day <= 3; day += 1) await add(3000 + day, `Okt ${day}`, `2026-10-${String(day).padStart(2, '0')}`);
  });

  const month = (ym) => page.$eval(`section[data-month="${ym}"]`, (s) => ({
    rows: s.querySelectorAll('.row').length,
    titles: [...s.querySelectorAll('.row-title')].map((t) => t.textContent),
    btn: s.querySelector('.more-btn') ? [s.querySelector('.more-btn').textContent, s.querySelector('.more-btn').getAttribute('aria-expanded')] : null,
    saldo: s.querySelector('.month-saldo').textContent,
  }));

  await page.goto(APP + '#/finanzen/buchungen');
  await page.reload();
  await page.waitForSelector('section[data-month="2026-12"]');
  let dec = await month('2026-12');
  check('Dezember: nur die neuesten 5', dec.rows === 5 && dec.titles[0] === 'Einkauf Dez 12' && dec.titles[4] === 'Einkauf Dez 8', dec.titles.join(', '));
  check('Knopf „Alle 12 Buchungen anzeigen“', JSON.stringify(dec.btn) === '["Alle 12 Buchungen anzeigen","false"]', JSON.stringify(dec.btn));
  check('Saldo des Monats zählt alle 12', dec.saldo.replace(/\s/g, ' ') === '−120,78 €', dec.saldo);
  const nov = await month('2026-11');
  const okt = await month('2026-10');
  check('November (6): alle, kein Knopf', nov.rows === 6 && !nov.btn);
  check('Oktober (3): alle, kein Knopf', okt.rows === 3 && !okt.btn);
  await page.screenshot({ path: path.join(OUT, 'bl-light.png') });

  await page.click('section[data-month="2026-12"] .more-btn');
  dec = await month('2026-12');
  check('Aufgeklappt: alle 12', dec.rows === 12 && JSON.stringify(dec.btn) === '["Weniger anzeigen","true"]');

  // Bearbeiten einer Buchung aus dem aufgeklappten Teil: bleibt aufgeklappt
  await page.click('section[data-month="2026-12"] .row:has-text("Einkauf Dez 2")');
  await page.waitForSelector('#amount');
  await page.fill('#amount', '99,99');
  await page.click('.sheet .round-btn.confirm');
  await page.waitForSelector('.sheet', { state: 'detached' });
  dec = await month('2026-12');
  check('Nach dem Bearbeiten weiter aufgeklappt', dec.rows === 12 && dec.titles.includes('Einkauf Dez 2'));

  // Wechsel zu Monat und zurück: Zustand gemerkt
  await page.click('.view-switch button[data-mode="monat"]');
  await page.waitForSelector('.ring-card');
  await page.click('.view-switch button[data-mode="buchungen"]');
  await page.waitForSelector('section[data-month="2026-12"]');
  check('Nach Reiterwechsel weiter aufgeklappt', (await month('2026-12')).rows === 12);

  // Zuklappen
  await page.click('section[data-month="2026-12"] .more-btn');
  check('Wieder zugeklappt', (await month('2026-12')).rows === 5);

  // Suche: alle Treffer sichtbar – in einem Kasten, der Monat als Zwischenzeile
  await page.fill('.field-search', 'Einkauf');
  await page.waitForTimeout(150);
  const hits = await page.$eval('#search-results', (s) => ({
    rows: s.querySelectorAll('.row').length,
    btn: !!s.querySelector('.more-btn'),
    seps: [...s.querySelectorAll('.month-sep')].map((x) => x.dataset.month),
    cards: document.querySelectorAll('#view section.card').length,
  }));
  check('Mit Suche: alle 12 Treffer in einem Kasten, kein Knopf', hits.rows === 12 && !hits.btn && hits.cards === 1 && hits.seps.join() === '2026-12', JSON.stringify(hits));
  await page.fill('.field-search', '');
  await page.waitForTimeout(150);
  check('Suche geleert: wieder 5', (await month('2026-12')).rows === 5);

  // Aus Finanzen → Monat „Alle 12 Buchungen im Dezember 2026“: alle sichtbar
  await page.click('.view-switch button[data-mode="monat"]');
  await page.waitForSelector('.ring-card');
  await page.click('button:has-text("Alle 12 Buchungen im Dezember 2026")');
  await page.waitForSelector('.filter-pill[data-key="month"]');
  const all = await page.$eval('#search-results', (s) => ({ rows: s.querySelectorAll('.row').length, btn: !!s.querySelector('.more-btn') }));
  check('Über „Alle 12 Buchungen im Dezember“: alle 12', all.rows === 12 && !all.btn, JSON.stringify(all));

  // Dunkel: Bild
  await page.click('.filter-pill[data-key="month"] .pill-clear');
  await page.evaluate(() => { localStorage.setItem('haushaltsbuch.theme', 'dark'); });
  await page.reload();
  await page.waitForSelector('section[data-month="2026-12"] .more-btn');
  await page.screenshot({ path: path.join(OUT, 'bl-dark.png') });

  check('keine Fehler in der Konsole', errors.length === 0, errors.join(' | '));
  await browser.close();
  const ok = results.every(Boolean);
  console.log(ok ? 'alle Prüfungen bestanden' : `${results.filter((x) => !x).length} fehlgeschlagen`);
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
