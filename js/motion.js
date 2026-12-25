// Bewegung: kurz, weich und immer in die Richtung, in die man geht.
//   nebeneinander (Reiter, Buchungen | Monat | Jahr, ‹ ›)   → seitlich
//   eine Ebene tiefer (Einstellungen, Unterseiten mit ‹)     → von rechts, zurück nach rechts
//   etwas eingeben (Formulare mit ✕)                         → von unten, zurück nach unten
// Regeln: Die neue Seite ist sofort bedienbar, die alte gleitet nur noch als Bild hinaus. Wer weitertippt,
// bricht die laufende Bewegung ab. Ändern sich nur Daten, bewegt sich nichts. „Bewegung reduzieren“ am
// iPhone schaltet alles ab. Die Gestaltung dazu steht in css/bewegung.css.

const root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const GLIDE = 'cubic-bezier(.32,.72,0,1)'; // schnell los, lange weich auslaufen
const OUT = 'cubic-bezier(.2,0,0,1)';
const AWAY = 'cubic-bezier(.3,0,.8,.15)';
const PAGE = 28;   // Weg einer Seite (px)
const VALUE = 22;  // Weg der Zahlen beim Blättern
const SHEET = 36;  // Weg eines Fensters

// ---------- Seiten ----------

const TABS = { uebersicht: 0, finanzen: 1, stunden: 2 };
const PLACE = { ...TABS, einstellungen: 3 };
const MODES = { buchungen: 0, monat: 1, jahr: 2 };

/** Welche Bewegung passt von Seite a nach b ({ name, mode })? null = keine */
export function between(a, b) {
  if (!a) return null;
  if (a.name !== b.name) {
    return {
      kind: 'tab',
      dir: Math.sign(PLACE[b.name] - PLACE[a.name]),
      gear: a.name === 'einstellungen' || b.name === 'einstellungen',
    };
  }
  if (a.mode === b.mode) return null;
  return { kind: 'mode', dir: Math.sign(MODES[b.mode] - MODES[a.mode]), from: MODES[a.mode], to: MODES[b.mode] };
}

let running = [];
let ghost = null; // die alte Seite, solange sie hinausgleitet

/** Laufende Seitenbewegung sofort beenden */
function stop() {
  for (const a of running) a.cancel();
  running = [];
  ghost?.remove();
  ghost = null;
  root.classList.remove('moving');
}

function play(el, frames, options) {
  const a = el.animate(frames, { fill: 'both', ...options });
  a.finished.catch(() => {}); // abgebrochen
  running.push(a);
}

/** Was im Bild ist; sehr hohe Hüllen (Liste aller Monate) in ihre Kästen aufgelöst */
const inView = (els) => els
  .flatMap((el) => (el.offsetHeight > innerHeight && !el.matches('.card, .rows') ? inView([...el.children]) : [el]))
  .filter((el) => { const r = el.getBoundingClientRect(); return r.height && r.bottom > 0 && r.top < innerHeight; });

/** Teilt eine Seite: move gleitet, still bleibt stehen; beim Blättern gleiten im Kasten nur die Werte */
function split(page, kind) {
  const kids = [...page.children];
  if (kind === 'tab') {
    const [head, ...rest] = kids;
    const gear = head.querySelector('.settings-btn');
    const others = [...gear.parentElement.children].filter((el) => el !== gear);
    return { move: inView([head.querySelector('.page-title'), ...others, ...rest]), still: [gear], values: [] };
  }
  const at = kids.findIndex((el) => (kind === 'mode' ? el.matches('.view-switch') : el.querySelector('.period-nav')));
  const card = kind === 'page' ? kids[at] : null;
  return {
    move: inView(kids.slice(at + 1)),
    still: kids.slice(0, card ? at : at + 1),
    card,
    values: card ? [...card.querySelectorAll('.period-label, .stat-value')] : [],
  };
}

/**
 * Seite wechseln: build() leert view und baut die neue Seite auf. how: siehe between(), beim Blättern
 * { kind: 'page', dir }; null = ohne Bewegung (z. B. wenn sich nur Daten geändert haben).
 */
export function swap(view, how, build) {
  stop();
  if (!how || calm.matches) { build(); return; }

  // Die alte Seite kommt in einen Rahmen über dem Bildschirm und behält dort Aussehen und Rollstand
  const at = view.getBoundingClientRect();
  const page = document.createElement('div');
  page.className = 'ghost-page';
  page.style.cssText = `left: ${at.left}px; top: ${at.top}px; width: ${at.width}px; padding: ${getComputedStyle(view).padding}`;
  page.append(...view.childNodes);
  for (const el of page.querySelectorAll('.grow')) el.classList.remove('grow');
  ghost = document.createElement('div');
  ghost.className = 'ghost';
  ghost.inert = true;
  ghost.setAttribute('aria-hidden', 'true');
  ghost.append(page);
  root.classList.add('moving');
  build();
  view.after(ghost);

  const old = split(page, how.kind);
  const next = split(view, how.kind);
  for (const el of old.still) el.style.visibility = 'hidden';
  old.card?.classList.add('values-only');

  const leave = (els, way) => els.forEach((el) => play(el,
    [{ transform: 'none', opacity: 1 }, { transform: `translateX(${-how.dir * way}px)`, opacity: 0 }],
    { duration: 100, easing: 'ease-out' }));
  const arrive = (els, way) => els.forEach((el) => play(el,
    [{ transform: `translateX(${how.dir * way}px)`, opacity: 0 }, { transform: 'none', opacity: getComputedStyle(el).opacity }],
    { duration: 300, delay: 45, easing: OUT }));
  leave(old.move, PAGE);
  arrive(next.move, PAGE);
  leave(old.values, VALUE);
  arrive(next.values, VALUE);

  if (how.kind === 'mode') {
    const spot = (i) => ({ transform: `translateX(calc(${i} * (100% + 4px)))` }); // 4px: Abstand der Knöpfe
    play(view.querySelector('.view-switch'), [spot(how.from), spot(how.to)], { duration: 320, easing: GLIDE, pseudoElement: '::before' });
  }
  if (how.gear) {
    play(view.querySelector('.settings-btn .icon'), [{ transform: `rotate(${how.dir * -120}deg)` }, { transform: 'none' }], { duration: 420, easing: GLIDE });
  }
  drawCharts(view);

  const mine = running;
  Promise.all(mine.map((a) => a.finished)).then(() => { if (running === mine) stop(); }, () => {});
}

/** Ring und Säulen zeichnen sich auf, sobald sie im Bild sind */
function drawCharts(view) {
  if (typeof IntersectionObserver === 'undefined' || !window.CSS?.registerProperty) return;
  for (const el of view.querySelectorAll('.ring-wrap, .chart-box')) {
    el.classList.add('wait');
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      el.classList.replace('wait', 'grow');
      Promise.allSettled(el.getAnimations({ subtree: true }).map((a) => a.finished)).then(() => el.classList.remove('grow'));
    }, { threshold: 0.35, rootMargin: '0px 0px -60px 0px' });
    io.observe(el);
  }
}

/** Schieber der Menüleiste auf den Reiter setzen (in den Einstellungen ist keiner gewählt) */
export function placeTab(name) {
  const tabs = document.getElementById('tabs');
  tabs.classList.toggle('none', !(name in TABS));
  if (!(name in TABS)) return;
  tabs.style.setProperty('--i', TABS[name]);
  tabs.classList.add('placed'); // erst jetzt ist er sichtbar – beim Start also gleich an der richtigen Stelle
}

// ---------- Fenster (Formulare, Unterseiten) ----------

const away = (sheet) => (sheet.dataset.from === 'below' ? `translateY(${SHEET}px)` : `translateX(${SHEET}px)`);

/** Fenster einblenden; from: 'below' (Formular mit ✕) oder 'right' (Unterseite mit ‹) */
export function showSheet(sheet, from) {
  sheet.dataset.from = from;
  document.body.append(sheet);
  if (calm.matches) return;
  sheet.animate([{ transform: away(sheet) }, { transform: 'none' }], { duration: 340, easing: GLIDE });
  sheet.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 90, easing: 'ease-out' });
}

/** Fenster schließen: Es gilt sofort als zu (Klasse gone) und gleitet nur noch hinaus */
export function hideSheet(sheet) {
  if (calm.matches || !sheet.isConnected) { sheet.remove(); return; }
  const { transform, opacity } = getComputedStyle(sheet); // vielleicht noch beim Öffnen
  sheet.classList.add('gone');
  sheet.inert = true;
  sheet.animate([{ transform, opacity }, { transform: away(sheet), opacity: 0 }], { duration: 190, easing: AWAY, fill: 'forwards' })
    .finished.finally(() => sheet.remove());
}

/** Wartet, bis kein geschlossenes Fenster mehr hinausgleitet */
export const sheetsGone = () => Promise.allSettled(
  [...document.querySelectorAll('.sheet.gone')].flatMap((s) => s.getAnimations().map((a) => a.finished)));

// ---------- Listen auf- und zuklappen ----------

/**
 * Höhe von was (vorher gemessen) zum jetzigen Inhalt gleiten lassen – oder zu 0 (close);
 * then läuft danach (bzw. sofort, wenn sich nichts bewegt).
 */
export function resize(box, was, { close = false, then = null } = {}) {
  for (const a of box.getAnimations()) a.cancel();
  const to = close ? 0 : box.offsetHeight;
  if (calm.matches || was === to) { then?.(); return; }
  const frame = (height) => (height ? { height: `${height}px` } : { height: 0, marginTop: 0 });
  box.style.overflow = 'hidden';
  box.animate([frame(was), frame(to)], { duration: 300, easing: GLIDE })
    .finished.then(() => { box.style.overflow = ''; then?.(); }, () => {});
}
