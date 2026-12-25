// Bewegung (js/motion.js): Seitenwechsel, Blättern, Fenster, Listen, Diagramme – und wann sich nichts bewegen darf.
const { chromium, devices } = require('playwright');

const { APP } = require('./lib');
const { SEED } = require('./seed.js');
const results = [];
const check = (name, ok, info = '') => { results.push(!!ok); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${info ? ' – ' + info : ''}`); };

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const open = async ({ width = 390, calm = false, flat = false } = {}) => {
    const ctx = await browser.newContext({
      ...devices['iPhone 13'], viewport: { width, height: 844 }, locale: 'de-DE', timezoneId: 'Europe/Berlin', reducedMotion: calm ? 'reduce' : 'no-preference',
    });
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(String(e)));
    if (flat) await page.addInitScript(() => localStorage.setItem('haushaltsbuch.design', 'flach'));
    await page.clock.setFixedTime(new Date('2026-12-15T10:00:00+01:00'));
    await page.goto(APP);
    await page.waitForSelector('.page-title');
    await page.evaluate(SEED);
    await page.reload();
    await page.waitForSelector('.page-head');
    return page;
  };
  const page = await open();

  /** Tippen und gleich danach nachsehen: Was bewegt sich womit? (Adresswechsel melden sich erst einen Moment später) */
  const tap = (sel, watch = '#view > .card') => page.evaluate(async ([s, w]) => {
    document.querySelector(s).click();
    await new Promise((r) => { setTimeout(r, 25); });
    const first = (el, opt) => el?.getAnimations(opt).map((a) => a.effect.getKeyframes()[0].transform).filter(Boolean)[0] || null;
    const moved = document.querySelector(w);
    return {
      ghost: document.querySelectorAll('.ghost').length,
      inert: !!document.querySelector('.ghost')?.inert,
      from: first(moved),
      title: first(document.querySelector('.page-title')),
      gear: first(document.querySelector('.settings-btn .icon')),
      pill: document.getAnimations().some((a) => a.effect.pseudoElement === '::before' && a.effect.target.matches('.view-switch')),
      value: first(document.querySelector('.period-label')),
      heading: document.querySelector('#view .page-title').textContent,
    };
  }, [sel, watch]);
  /** Am Ende darf nichts übrig bleiben: keine alte Seite, nichts verschoben oder halb durchsichtig */
  const rest = async (p = page) => {
    await p.waitForTimeout(650);
    return p.evaluate(() => ({
      left: document.querySelectorAll('.ghost, .gone, .moving').length,
      off: [...document.querySelectorAll('#view, #view > *, #view .page-title, #view .period-label, #view .stat-value')]
        .filter((el) => { const c = getComputedStyle(el); return c.opacity !== '1' || !['none', 'matrix(1, 0, 0, 1, 0, 0)'].includes(c.transform); }).length,
    }));
  };
  const clean = (r) => r.left === 0 && r.off === 0;

  // 1. Start: Es steht alles gleich da
  const start = await page.evaluate(() => ({
    moving: document.getAnimations().filter((a) => a.transitionProperty !== 'color').length, ghost: document.querySelectorAll('.ghost, .wait').length,
    pill: getComputedStyle(document.getElementById('tabs'), '::before').opacity,
  }));
  check('Beim Öffnen der App bewegt sich nichts', start.moving === 0 && start.ghost === 0 && start.pill === '1', JSON.stringify(start));

  // 2. Reiter: in die Richtung, in die man geht
  let r = await tap('#tabs [data-route="finanzen"]', '#view .page-title');
  check('Reiter nach rechts: neue Seite kommt von rechts', r.ghost === 1 && r.from === 'translateX(28px)', JSON.stringify(r));
  check('Neue Seite ist sofort da, die alte nicht mehr antippbar', r.heading === 'Finanzen' && r.inert);
  let e = await rest();
  check('Danach steht alles still', clean(e), JSON.stringify(e));
  r = await tap('#tabs [data-route="uebersicht"]');
  check('Reiter nach links: von links', r.from === 'translateX(-28px)', String(r.from));
  await rest();

  // 3. Buchungen | Monat | Jahr: Kopf und Umschalter bleiben stehen, der Schieber gleitet
  await tap('#tabs [data-route="finanzen"]');
  await rest();
  r = await tap('.view-switch [data-mode="jahr"]');
  check('Buchungen → Jahr: Inhalt von rechts, Titel bleibt stehen, Schieber gleitet', r.from === 'translateX(28px)' && r.title === null && r.pill, JSON.stringify(r));
  await rest();
  r = await tap('.view-switch [data-mode="monat"]');
  check('Jahr → Monat: von links', r.from === 'translateX(-28px)' && r.pill, String(r.from));
  await rest();

  // 4. Blättern: der Kasten bleibt stehen, nur seine Werte gleiten; die Seite springt nicht
  await page.evaluate(() => window.scrollTo(0, 40));
  r = await tap('.nav-arrow');
  check('‹ : Werte kommen von links, der Kasten steht', r.value === 'translateX(-22px)' && r.from === null, JSON.stringify(r));
  check('Blättern behält den Rollstand', (await page.evaluate(() => window.scrollY)) === 40);
  await rest();
  r = await tap('.nav-arrow:last-child');
  check('› : von rechts', r.value === 'translateX(22px)', String(r.value));
  e = await rest();
  check('Nach dem Blättern steht alles still', clean(e), JSON.stringify(e));

  // 5. Einstellungen: von rechts, zurück nach rechts; das Zahnrad dreht sich, kein Reiter ist gewählt
  r = await tap('.settings-btn');
  check('Einstellungen kommen von rechts, das Zahnrad dreht sich', r.from === 'translateX(28px)' && /rotate/.test(r.gear || ''), JSON.stringify(r));
  await rest();
  check('In den Einstellungen ist kein Reiter markiert', (await page.evaluate(() => getComputedStyle(document.getElementById('tabs'), '::before').opacity)) === '0');
  r = await tap('#tabs [data-route="stunden"]');
  check('Zurück: die Seite kommt von links', r.from === 'translateX(-28px)', String(r.from));
  await rest();

  // 6. Schnelles Weitertippen bricht die laufende Bewegung ab
  for (const to of ['finanzen', 'uebersicht', 'stunden', 'finanzen', 'stunden', 'uebersicht']) {
    await page.evaluate((x) => document.querySelector(`#tabs [data-route="${x}"]`).click(), to);
    await page.waitForTimeout(35);
  }
  const many = await page.evaluate(() => document.querySelectorAll('.ghost').length);
  e = await rest();
  check('Schnelles Tippen: höchstens eine alte Seite, am Ende alles sauber', many <= 1 && clean(e) && (await page.textContent('.page-title')) === 'Übersicht', `${many} ${JSON.stringify(e)}`);

  // 7. Der Bildschirm wird dabei nie breiter (auch nicht durch unsichtbare Zeilen)
  const widest = await page.evaluate(async () => {
    let w = 0;
    for (const to of ['finanzen', 'stunden', 'finanzen', 'uebersicht']) {
      document.querySelector(`#tabs [data-route="${to}"]`).click();
      const end = performance.now() + 450;
      while (performance.now() < end) {
        await new Promise((ok) => { requestAnimationFrame(ok); });
        w = Math.max(w, window.innerWidth, document.documentElement.scrollWidth);
      }
    }
    return w;
  });
  check('Seite wird beim Wechseln nicht breiter', widest === 390, `${widest} px`);

  // 8. Zurück-Wischen: Safari bewegt die Seite selbst, dann nicht noch einmal
  const swipe = await page.evaluate(() => {
    history.replaceState(null, '', '#/stunden');
    const pop = new PopStateEvent('popstate');
    Object.defineProperty(pop, 'hasUAVisualTransition', { value: true });
    window.dispatchEvent(pop);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    return [document.querySelector('.page-title').textContent, document.querySelectorAll('.ghost').length];
  });
  check('Zurück-Wischen: keine doppelte Bewegung', swipe[0] === 'Stunden' && swipe[1] === 0, swipe.join());

  // 9. Fenster: Formular von unten, gilt beim Schließen sofort als zu; die Seite dahinter ist nur solange gesperrt
  const sheet = () => page.evaluate(() => ({
    open: document.querySelectorAll('.sheet:not(.gone)').length, gone: document.querySelectorAll('.sheet.gone').length,
    from: [...document.querySelectorAll('.sheet')].pop()?.dataset.from, locked: getComputedStyle(document.body).overflowY === 'hidden',
    clip: getComputedStyle(document.documentElement).overflowX,
    focus: document.activeElement.id, moves: [...document.querySelectorAll('.sheet')].some((s) => s.getAnimations().length > 0),
  }));
  await page.evaluate(() => { location.hash = '#/uebersicht'; });
  await rest();
  await page.evaluate(() => document.getElementById('fab').click());
  let s = await sheet();
  check('+ öffnet das Formular von unten, das Betragsfeld ist sofort bereit', s.open === 1 && s.from === 'below' && s.moves && s.focus === 'amount', JSON.stringify(s));
  await page.waitForTimeout(450);
  s = await sheet();
  check('Seite hinter dem Formular bleibt gesperrt', s.locked && s.clip === 'visible', JSON.stringify(s)); // sonst gilt overflow: hidden am body nicht mehr
  await page.evaluate(() => document.querySelector('.sheet .round-btn').click());
  s = await sheet();
  check('✕: gilt sofort als zu und gleitet nur noch hinaus', s.open === 0 && s.gone === 1 && !s.locked, JSON.stringify(s));
  await page.waitForTimeout(400);
  check('Danach ist das Fenster weg', (await page.$$('.sheet')).length === 0);

  await page.evaluate(() => { location.hash = '#/einstellungen'; });
  await rest();
  await page.click('#nav-cat-expense');
  s = await sheet();
  check('Unterseite mit ‹ kommt von rechts', s.from === 'right', JSON.stringify(s));
  await page.click('.cat-main >> nth=0');
  await page.waitForTimeout(400);
  const two = (await sheet()).open;
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  check('Zweimal Escape schließt zwei Fenster', two === 2 && (await page.$$('.sheet')).length === 0 && !(await sheet()).locked);

  // 10. Speichern: Die Übersicht baut sich neu auf, ohne zu gleiten
  await page.evaluate(() => { location.hash = '#/uebersicht'; });
  await rest();
  await page.click('#fab');
  await page.fill('#amount', '12');
  await page.click('.picker-btn');
  await page.click('.picker-option >> nth=0');
  await page.evaluate(() => {
    window.sawGhost = false;
    new MutationObserver(() => { if (document.querySelector('.ghost')) window.sawGhost = true; }).observe(document.body, { childList: true });
    document.querySelector('.sheet .confirm').click();
  });
  await page.waitForTimeout(500);
  check('Speichern: die Seite dahinter gleitet nicht', !(await page.evaluate(() => window.sawGhost)));

  // 11. Listen klappen weich auf und zu – auch wenn man mittendrin wieder tippt
  await page.evaluate(() => { location.hash = '#/finanzen/buchungen'; });
  await rest();
  const list = () => page.evaluate(() => { const el = document.querySelector('.list-card .rows'); return { h: el.offsetHeight, full: el.scrollHeight, clip: el.style.overflow }; });
  const more = () => page.evaluate(() => document.querySelector('.list-card .more-btn').click());
  const small = (await list()).h;
  await more();
  await page.waitForTimeout(60);
  const mid = (await list()).h;
  await page.waitForTimeout(400);
  const big = await list();
  check('„Alle … anzeigen“ klappt weich auf', small < mid && mid < big.h && big.h === big.full && big.clip === '', `${small} → ${mid} → ${big.h}`);
  await more();
  await page.waitForTimeout(80);
  await more();
  await page.waitForTimeout(80);
  await more();
  await page.waitForTimeout(450);
  const again = await list();
  check('Dreimal schnell getippt: wieder die kurze Liste', again.h === small && again.clip === '', `${again.h}`);
  await page.evaluate(() => { location.hash = '#/stunden'; });
  await rest();
  const explain = () => page.evaluate(() => { const el = document.getElementById('hours-explain'); return { hidden: el.hidden, h: el.offsetHeight }; });
  await page.click('.explain-toggle');
  await page.waitForTimeout(450);
  const shownText = await explain();
  await page.click('.explain-toggle');
  await page.waitForTimeout(450);
  const hiddenText = await explain();
  check('„So rechnet die App“ auf und zu', !shownText.hidden && shownText.h > 200 && hiddenText.hidden, JSON.stringify([shownText, hiddenText]));

  // 12. Diagramme zeichnen sich auf, sobald sie im Bild sind
  await page.evaluate(() => { location.hash = '#/finanzen/jahr'; });
  await page.waitForTimeout(120);
  const chart = await page.evaluate(() => ({ bars: document.querySelector('#view .chart-box').className, ring: document.querySelector('#view .ring-wrap').className }));
  await page.waitForTimeout(1100);
  const done = await page.evaluate(() => document.querySelector('.chart-box').className);
  await page.evaluate(() => document.querySelector('.ring-wrap').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(150);
  const ringNow = await page.evaluate(() => document.querySelector('.ring-wrap').className);
  await page.waitForTimeout(900);
  const ringDone = await page.evaluate(() => document.querySelector('.ring-wrap').className);
  check('Säulen wachsen gleich, der Ring erst im Bild', /grow/.test(chart.bars) && /wait/.test(chart.ring) && done === 'chart-box' && /grow/.test(ringNow) && ringDone === 'ring-wrap',
    JSON.stringify([chart, done, ringNow, ringDone]));

  // 13. „Bewegung reduzieren“: gar nichts
  const quiet = await open({ calm: true });
  const still = await quiet.evaluate(async () => {
    const seen = [];
    const look = async (what) => { await new Promise((ok) => { setTimeout(ok, 30); }); seen.push([what, document.getAnimations().length, document.querySelectorAll('.ghost, .wait, .grow, .gone').length]); };
    document.querySelector('#tabs [data-route="finanzen"]').click(); await look('Reiter');
    document.querySelector('.view-switch [data-mode="jahr"]').click(); await look('Jahr');
    document.querySelector('.nav-arrow').click(); await look('Blättern');
    document.getElementById('fab').click(); await look('Formular auf');
    document.querySelector('.sheet .round-btn').click(); await look('Formular zu');
    return { seen, sheets: document.querySelectorAll('.sheet').length };
  });
  check('„Bewegung reduzieren“: nichts bewegt sich', still.seen.every(([, a, b]) => a === 0 && b === 0) && still.sheets === 0, JSON.stringify(still));

  // 14. Der Schieber liegt genau hinter dem gewählten Knopf (auch auf dem kleinsten iPhone, beide Designs)
  const spots = async (p) => {
    const out = [];
    const measure = (what, sel) => p.evaluate(([w, q]) => {
      const box = document.querySelector(q);
      const btn = box.querySelector(':scope > [aria-pressed="true"], :scope > [aria-current="page"]').getBoundingClientRect();
      const c = getComputedStyle(box, '::before');
      const x = box.getBoundingClientRect().left + box.clientLeft + parseFloat(c.left) + new DOMMatrix(c.transform).m41;
      return [w, Math.max(Math.abs(x - btn.left), Math.abs(x + parseFloat(c.width) - btn.right))];
    }, [what, sel]);
    for (const mode of ['buchungen', 'monat', 'jahr']) {
      await p.evaluate((m) => { location.hash = `#/finanzen/${m}`; }, mode);
      await p.waitForTimeout(60);
      out.push(await measure(mode, '.view-switch'));
    }
    for (const tab of ['uebersicht', 'finanzen', 'stunden']) {
      await p.evaluate((m) => { location.hash = `#/${m}`; }, tab);
      await p.waitForTimeout(60);
      out.push(await measure(tab, '#tabs'));
    }
    await p.evaluate(() => { location.hash = '#/einstellungen'; });
    await p.waitForSelector('.segmented-3');
    out.push(await measure('hell/dunkel', '.segmented-3'), await measure('Design', '.segmented-2'));
    await p.click('#fab');
    out.push(await measure('Ausgabe', '.sheet .segmented'));
    await p.click('.sheet .segmented .income');
    out.push(await measure('Einnahme', '.sheet .segmented'));
    return out;
  };
  const opts = [{ width: 390 }, { width: 320 }, { width: 390, flat: true }, { width: 320, flat: true }];
  for (const o of opts) {
    const p = await open({ ...o, calm: true });
    const off = (await spots(p)).filter(([, d]) => d > 0.6);
    check(`Schieber genau hinter dem Knopf (${o.width} px, ${o.flat ? 'flach' : 'tief'})`, !off.length, off.map(([w, d]) => `${w} ${d.toFixed(1)} px`).join(', '));
    await p.context().close();
  }

  check('Keine Fehler in der Konsole', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  const bad = results.filter((x) => !x).length;
  console.log(`\n${results.length - bad} von ${results.length} Prüfungen bestanden`);
  process.exit(bad ? 1 : 0);
})().catch((err) => { console.error(err); process.exit(1); });
