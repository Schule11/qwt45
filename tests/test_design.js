// Design wählen: Einstellungen → Darstellung → „Flach“ oder „Tief“. Gilt sofort, bleibt nach Neustart, hell und dunkel.
const { chromium, devices } = require('playwright');
const path = require('path');

const { APP, OUT, CALM } = require('./lib');
const { SEED } = require('./seed.js');
const results = [];
const check = (name, ok, info = '') => { results.push(!!ok); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${info ? ' – ' + info : ''}`); };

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
  await page.evaluate(SEED);

  const go = async (hash, sel) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForSelector(sel); };
  const look = () => page.evaluate(() => {
    const cs = (sel) => getComputedStyle(document.querySelector(sel));
    return {
      deep: document.documentElement.hasAttribute('data-tief'),
      saved: localStorage.getItem('haushaltsbuch.design'),
      card: cs('.card').boxShadow !== 'none',
      fab: cs('#fab').boxShadow,
      bar: [...document.querySelectorAll('meta[name="theme-color"]')].map((m) => `${m.getAttribute('media') || 'immer'} ${m.content}`),
      pressed: document.querySelector('.segmented-2 [aria-pressed="true"]')?.textContent,
    };
  });
  /** Farbton im Schatten? Größter Abstand zwischen Rot, Grün und Blau (neutral: klein) */
  const tint = (shadow) => Math.max(...[...shadow.matchAll(/rgba?\((\d+), (\d+), (\d+)|color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)/g)]
    .map((m) => (m[1] ? m.slice(1, 4).map(Number) : m.slice(4, 7).map((v) => v * 255)))
    .map((c) => Math.max(...c) - Math.min(...c)));

  // 1. Standard: tief
  await go('#/einstellungen', '.segmented-2');
  let v = await look();
  check('Standard ist „Tief“', v.deep && v.saved === null && v.card && v.pressed === 'Tief', JSON.stringify(v));
  check('Statusleiste passt zum tiefen Hintergrund', v.bar.join() === '(prefers-color-scheme: light) #f8f6f1,(prefers-color-scheme: dark) #27272c', v.bar.join());
  check('Kein farbiger Schatten unter dem +', tint(v.fab) < 50, v.fab);
  const sky = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--sky').trim());
  check('Statusleiste und Hintergrund oben gleich', sky === '#f8f6f1', sky);

  // 2. Runde Knöpfe bleiben Kreise: gleich breit wie hoch, keine Kante nur an einer Seite
  const round = await page.evaluate(() => ['#fab', '.settings-btn'].map((s) => {
    const el = document.querySelector(s);
    const r = el.getBoundingClientRect();
    return { square: Math.abs(r.width - r.height) < 0.1, hard: /(^|, )(rgba?|color)\([^)]*\) 0px -?[1-9]\d*px 0px/.test(getComputedStyle(el).boxShadow) };
  }));
  check('Runde Knöpfe ohne Kante an der Unterseite', round.every((r) => r.square && !r.hard), JSON.stringify(round));

  // 3. Umschalten auf flach: sofort, Knopf bleibt an seinem Platz
  const flat = page.locator('.segmented-2 button', { hasText: 'Flach' });
  await flat.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, 200)); // Platz zum Nachrücken in beide Richtungen
  const before = (await flat.boundingBox()).y;
  await flat.click();
  await page.waitForTimeout(200);
  const after = (await flat.boundingBox()).y;
  v = await look();
  check('Flach: sofort angewendet und gemerkt', !v.deep && v.saved === 'flach' && !v.card && v.pressed === 'Flach', JSON.stringify(v));
  check('Flach: Statusleiste in der bisherigen Farbe', v.bar.join() === '(prefers-color-scheme: light) #f6f5f2,(prefers-color-scheme: dark) #121212', v.bar.join());
  check('Knopf bleibt beim Umschalten unter dem Finger', Math.abs(after - before) <= 1, `${before} → ${after}`);

  // 4. Nach Neustart: schon vor dem App-Code gesetzt (kein Aufflackern)
  const early = [];
  await page.exposeFunction('merke', (x) => early.push(x));
  await page.addInitScript(() => {
    new MutationObserver((_, o) => {
      if (!document.body) return;
      o.disconnect();
      window.merke(document.documentElement.hasAttribute('data-tief'));
    }).observe(document, { childList: true, subtree: true });
  });
  await page.reload();
  await page.waitForSelector('.segmented-2');
  v = await look();
  check('Nach Neustart weiterhin flach, ohne Aufflackern', early[0] === false && !v.deep && v.pressed === 'Flach', JSON.stringify(early));

  // 5. Hell/Dunkel fest gewählt: Statusleiste folgt dem Design
  await page.click('.segmented-3 button:has-text("Dunkel")');
  v = await look();
  check('Flach dunkel: Statusleiste', v.bar.every((b) => b === 'immer #121212'), v.bar.join());
  await page.click('.segmented-2 button:has-text("Tief")');
  v = await look();
  check('Tief dunkel: Statusleiste, Merker entfernt', v.deep && v.saved === null && v.bar.every((b) => b === 'immer #27272c'), JSON.stringify(v));
  check('Tief dunkel: kein farbiger Schatten unter dem +', tint(v.fab) < 50, v.fab);
  await page.click('.segmented-3 button:has-text("Wie Handy")');
  v = await look();
  check('Wie Handy: wieder zwei Farben', v.bar.join() === '(prefers-color-scheme: light) #f8f6f1,(prefers-color-scheme: dark) #27272c', v.bar.join());

  // 6. Lesbarkeit: kleine Schrift auf den neuen Flächen mindestens 4,5 : 1, in allen Akzentfarben, hell und dunkel
  const low = await page.evaluate(() => {
    const root = document.documentElement;
    const ctx2d = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
    const lum = (name) => {
      ctx2d.fillStyle = getComputedStyle(root).getPropertyValue(name).trim();
      ctx2d.fillRect(0, 0, 1, 1);
      const [r, g, b] = [...ctx2d.getImageData(0, 0, 1, 1).data].slice(0, 3).map((c) => c / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const bad = [];
    for (const theme of ['light', 'dark']) {
      for (const accent of ['', 'ozean', 'petrol', 'beere', 'bernstein', 'graphit']) {
        root.dataset.theme = theme;
        if (accent) root.dataset.accent = accent; else delete root.dataset.accent;
        for (const text of ['--text', '--muted', '--income', '--expense', '--accent-ink']) {
          for (const ground of ['--hi', '--lo', '--bg', '--well']) {
            const [a, b] = [lum(text), lum(ground)].sort((x, y) => y - x);
            const ratio = (a + 0.05) / (b + 0.05);
            if (ratio < 4.5) bad.push(`${theme} ${accent || 'standard'} ${text} auf ${ground}: ${ratio.toFixed(2)}`);
          }
        }
      }
    }
    delete root.dataset.theme;
    delete root.dataset.accent;
    return bad;
  });
  check('Schrift auf allen Flächen gut lesbar', low.length === 0, low.join(' | '));

  // 7. Bilder beider Designs, hell und dunkel; Säulen mit Verlauf
  for (const design of ['tief', 'flach']) {
    await go('#/einstellungen', '.segmented-2');
    await page.click(`.segmented-2 button:has-text("${design === 'tief' ? 'Tief' : 'Flach'}")`);
    for (const scheme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme: scheme });
      for (const [name, hash, sel] of [['uebersicht', '#/uebersicht', '#ov-month'], ['monat', '#/finanzen/monat', '.ring-svg'], ['jahr', '#/finanzen/jahr', '.bar-income'], ['stunden', '#/stunden', '#hours-add'], ['einstellungen', '#/einstellungen', '.segmented-2']]) {
        await go(hash, sel);
        await page.waitForTimeout(100);
        await page.screenshot({ path: path.join(OUT, `design-${design}-${scheme}-${name}.png`) });
      }
    }
    await go('#/finanzen/jahr', '.bar-income');
    const fill = await page.$eval('.bar-income', (b) => getComputedStyle(b).fill);
    check(`${design}: Säulen ${design === 'tief' ? 'gewölbt' : 'einfarbig'}`, fill.includes('#z-income') === (design === 'tief'), fill);
  }

  check('keine Fehler in der Konsole', errors.length === 0, errors.join(' | '));
  await browser.close();
  const ok = results.every(Boolean);
  console.log(ok ? 'alle Prüfungen bestanden' : `${results.filter((x) => !x).length} fehlgeschlagen`);
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
