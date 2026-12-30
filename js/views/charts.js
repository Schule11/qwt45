// Diagramme für die Auswertung – schlicht, ohne fremde Bibliothek (SVG).
// - Einnahmen/Ausgaben pro Monat (gruppierte Säulen; im Reiter Jahr öffnet ein Tipp den Monat)
// - Überstunden pro Monat, Ring „Wohin ging das Geld?“
// Farben kommen aus CSS-Variablen (--chart-income, --chart-expense …),
// damit hell/dunkel stimmen. Hover/Tipp zeigt die genauen Werte.

import { h } from '../ui.js';
import { formatMoney, formatBalance, formatSignedWhole, MONTHS, saldoClass } from '../format.js';
import { roundedHours } from '../hours.js';

const NS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs = {}) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, String(v));
  return el;
};

const num = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });

/** Schöne Achsenschritte (1, 2, 2,5, 5 × 10^n) */
function niceStep(range, ticks = 4) {
  const raw = range / ticks;
  const pow = 10 ** Math.floor(Math.log10(raw || 1));
  const n = raw / pow;
  const f = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return f * pow;
}

/**
 * Säule von der Grundlinie (base) nach oben oder, mit down, nach unten: an der Grundlinie eckig,
 * am freien Ende mit 4 px abgerundet – in beide Richtungen gleich.
 */
function barPath(x, base, w, hgt, down = false) {
  if (hgt <= 0) return '';
  const r = Math.min(4, w / 2, hgt);
  const dir = down ? 1 : -1;
  const end = base + dir * hgt;
  const bend = end - dir * r;
  return `M${x},${base} V${bend} Q${x},${end} ${x + r},${end} H${x + w - r} Q${x + w},${end} ${x + w},${bend} V${base} Z`;
}

/** Chart-Hülle mit Anzeige der Werte darunter (tip: false = ohne); zeichnet bei Größenänderung neu */
function chartShell(label, draw, { tip = true } = {}) {
  // Werte-Anzeige unter dem Diagramm (statt schwebendem Tooltip – verdeckt auf dem Handy nichts)
  const tooltip = tip ? h('div', { class: 'chart-tip', role: 'status', 'aria-live': 'polite' }) : null;
  const box = h('div', { class: 'chart-box', role: 'img', 'aria-label': label });
  const wrap = h('div', { class: 'chart' }, box, tooltip);
  let lastW = 0;
  const redraw = () => {
    if (!wrap.isConnected) { ro?.disconnect(); return; }
    const w = Math.round(box.clientWidth);
    if (!w || w === lastW) return;
    lastW = w;
    box.replaceChildren(draw(w, tooltip));
  };
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(redraw) : null;
  ro?.observe(box);
  requestAnimationFrame(redraw);
  return wrap;
}

/**
 * Werte unter dem Diagramm: Bezeichnung links, Zahl rechtsbündig (Komma und Einheit stehen übereinander).
 * rows: [{ label, value, cls, sum }] – sum: Ergebnis mit Linie darüber; note: Zusatz rechts neben dem Titel.
 */
function showTip(tip, rows, title, note = '') {
  tip.replaceChildren(
    h('div', { class: 'chart-tip-title' }, h('span', null, title), note ? h('span', { class: 'chart-tip-note' }, note) : null),
    ...rows.map((r) => h('div', { class: `chart-tip-row${r.sum ? ' sum' : ''}` },
      h('span', { class: 'chart-tip-label' }, r.label),
      h('span', { class: `chart-tip-value ${r.cls || ''}`.trim() }, r.value))));
}

function legend(items) {
  return h('div', { class: 'chart-legend' }, items.map((it) => h('span', { class: 'chart-legend-item' },
    h('span', { class: `chart-key ${it.key}` }), it.label)));
}

// ---------- Einnahmen & Ausgaben pro Monat ----------

/**
 * months: 12 × { income, expense, balance } in Cent.
 * onOpen(i): Tipp auf einen Monat mit Buchungen öffnet ihn (Monat 0–11) – dann ohne Wertekasten darunter
 * (er würde nur kurz aufblitzen; die Werte stehen in der Monatsliste). Ohne onOpen zeigt der Tipp die Werte.
 */
export function monthlyChart(months, { year, onOpen = null }) {
  const withTip = !onOpen;
  const draw = (W, tip) => {
    const H = 190;
    const pad = { l: 44, r: 6, t: 10, b: 24 };
    const iw = W - pad.l - pad.r;
    const ih = H - pad.t - pad.b;
    const max = Math.max(1, ...months.map((m) => Math.max(m.income, m.expense) / 100));
    const step = niceStep(max);
    const top = Math.ceil(max / step) * step;
    const y = (v) => pad.t + ih - (v / top) * ih;
    const svg = svgEl('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, class: 'chart-svg', 'aria-hidden': 'true' });

    // Raster und Achse
    for (let v = 0; v <= top + 1e-9; v += step) {
      svg.append(svgEl('line', { x1: pad.l, x2: W - pad.r, y1: y(v), y2: y(v), class: v === 0 ? 'chart-base' : 'chart-grid' }));
      const t = svgEl('text', { x: pad.l - 6, y: y(v) + 4, 'text-anchor': 'end', class: 'chart-tick' });
      t.textContent = num.format(v);
      svg.append(t);
    }
    const gw = iw / 12;
    const shows = [];
    // Markierung des gewählten Monats – hinter den Säulen
    const hl = svgEl('rect', { x: pad.l, y: pad.t, width: gw, height: ih + pad.b, rx: 6, class: 'chart-hl' });
    svg.append(hl);
    const bw = Math.min(12, (gw - 6) / 2); // Säulenbreite, höchstens 12 px (2 je Monat)
    const short = W < 460;
    months.forEach((m, i) => {
      const gx = pad.l + i * gw;
      const cx = gx + gw / 2;
      const hi = (m.income / 100 / top) * ih;
      const he = (m.expense / 100 / top) * ih;
      // 2px Lücke zwischen den beiden Säulen
      svg.append(svgEl('path', { d: barPath(cx - bw - 1, pad.t + ih, bw, hi), class: 'bar-income', style: `--m: ${i}` }));
      svg.append(svgEl('path', { d: barPath(cx + 1, pad.t + ih, bw, he), class: 'bar-expense', style: `--m: ${i}` }));
      const lbl = svgEl('text', { x: cx, y: H - 7, 'text-anchor': 'middle', class: 'chart-tick' });
      lbl.textContent = short ? MONTHS[i][0] : MONTHS[i].slice(0, 3);
      svg.append(lbl);
      // Trefferfläche: die ganze Monatsspalte (größer als die Säulen)
      const canOpen = !!onOpen && (m.income > 0 || m.expense > 0);
      const hit = svgEl('rect', {
        x: gx, y: pad.t, width: gw, height: ih + pad.b, class: `chart-hit${canOpen ? ' opens' : ''}`, tabindex: 0,
        'data-month': i,
        'aria-label': `${MONTHS[i]} ${year}: Einnahmen ${formatMoney(m.income)}, Ausgaben ${formatMoney(m.expense)}${canOpen ? '. Monat öffnen' : ''}`,
      });
      const show = () => {
        hl.setAttribute('x', gx);
        hl.setAttribute('visibility', 'visible');
        if (!withTip) return;
        showTip(tip, [
          { value: formatMoney(m.income), label: 'Einnahmen' },
          { value: formatMoney(m.expense), label: 'Ausgaben' },
          { value: formatBalance(m.balance), label: 'Saldo', cls: saldoClass(m.balance) },
        ], `${MONTHS[i]} ${year}`);
      };
      shows.push(show);
      hit.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') show(); });
      hit.addEventListener('click', () => {
        selected = i;
        show();
        if (canOpen) onOpen(i);
      });
      hit.addEventListener('keydown', (e) => {
        if (canOpen && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onOpen(i); }
      });
      hit.addEventListener('focus', show);
      hit.addEventListener('blur', () => { if (!withTip) hl.setAttribute('visibility', 'hidden'); });
      svg.append(hit);
    });
    // Maus verlässt das Diagramm: wieder den gewählten Monat zeigen (ohne Wertekasten: keine Markierung)
    svg.addEventListener('pointerleave', (e) => {
      if (e.pointerType !== 'mouse') return;
      if (withTip) shows[selected]();
      else hl.setAttribute('visibility', 'hidden');
    });
    if (withTip) shows[selected]();
    else hl.setAttribute('visibility', 'hidden');
    return svg;
  };
  // Anfangs: letzter Monat mit Buchungen
  let selected = Math.max(0, months.reduce((last, m, i) => (m.income || m.expense ? i : last), 0));
  return h('div', null,
    legend([{ key: 'k-income', label: 'Einnahmen' }, { key: 'k-expense', label: 'Ausgaben' }]),
    chartShell(`Einnahmen und Ausgaben pro Monat ${year}`, draw, { tip: withTip }));
}

// ---------- Überstunden pro Monat ----------

const THIN = 3; // px: Höhe des Strichs und kleinste Säule
const isEven = (r) => roundedHours(r.diff) === 0;

/**
 * Säulen nach oben (Überstunden) oder unten (weniger gearbeitet als ausbezahlt). Werte in Sekunden.
 * rows: erfasste Monate des Jahres [{ month, diff, azk, balance, rec }]; fmt: Minuten → Text.
 * Die Säule zeigt die Überstunden des Monats (gearbeitet − ausbezahlt); die AZK-Auszahlung steht im Detail.
 * Ausgeglichene Monate (angezeigt 0,00 Std.) bekommen einen schmalen grünen Strich auf der Nulllinie – so
 * unterscheiden sie sich von nicht erfassten, die leer bleiben. Kleine Abweichungen sind mindestens so hoch wie er.
 */
export function hoursChart(rows, { year, fmt }) {
  const byMonth = new Map(rows.map((r) => [Number(r.month.slice(5)) - 1, r]));
  const hasAzk = rows.some((r) => r.azk); // Zeile „Vom AZK ausbezahlt“ nur in Jahren, in denen es das gab
  const draw = (W, tip) => {
    const H = 170;
    const pad = { l: 40, r: 6, t: 10, b: 24 };
    const iw = W - pad.l - pad.r;
    const ih = H - pad.t - pad.b;
    const vals = rows.map((r) => r.diff / 3600); // Sekunden → Stunden
    let lo = Math.min(0, ...vals);
    let hi = Math.max(0, ...vals);
    if (hi === lo) hi = lo + 10;
    const step = niceStep(hi - lo, 3);
    lo = Math.floor(lo / step) * step;
    hi = Math.ceil(hi / step) * step;
    const y = (v) => pad.t + ih - ((v - lo) / (hi - lo)) * ih;
    const svg = svgEl('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, class: 'chart-svg', 'aria-hidden': 'true' });
    for (let v = lo; v <= hi + 1e-9; v += step) {
      svg.append(svgEl('line', { x1: pad.l, x2: W - pad.r, y1: y(v), y2: y(v), class: Math.abs(v) < 1e-9 ? 'chart-base' : 'chart-grid' }));
      const t = svgEl('text', { x: pad.l - 6, y: y(v) + 4, 'text-anchor': 'end', class: 'chart-tick' });
      t.textContent = num.format(v);
      svg.append(t);
    }
    const gw = iw / 12;
    const hl = svgEl('rect', { x: pad.l, y: pad.t, width: gw, height: ih + pad.b, rx: 6, class: 'chart-hl' });
    svg.append(hl);
    const bw = Math.min(18, gw - 8);
    const shows = [];
    for (let i = 0; i < 12; i += 1) {
      const gx = pad.l + i * gw;
      const cx = gx + gw / 2;
      const r = byMonth.get(i);
      if (r && isEven(r)) {
        svg.append(svgEl('rect', { x: cx - bw / 2, y: y(0) - THIN / 2, width: bw, height: THIN, rx: THIN / 2, class: 'bar-even', style: `--m: ${i}` }));
      } else if (r) {
        const v = r.diff / 3600;
        const hgt = Math.max(THIN, Math.abs(y(v) - y(0)));
        svg.append(svgEl('path', { d: barPath(cx - bw / 2, y(0), bw, hgt, v < 0), class: v > 0 ? 'bar-plus' : 'bar-minus', style: `--m: ${i}` }));
      }
      const lbl = svgEl('text', { x: cx, y: H - 7, 'text-anchor': 'middle', class: 'chart-tick' });
      lbl.textContent = W < 460 ? MONTHS[i][0] : MONTHS[i].slice(0, 3);
      svg.append(lbl);
      const hit = svgEl('rect', {
        x: gx, y: pad.t, width: gw, height: ih + pad.b, class: 'chart-hit', tabindex: 0,
        'aria-label': r ? `${MONTHS[i]} ${year}: ${fmt(r.diff, true)}, Stand ${fmt(r.balance, true)}` : `${MONTHS[i]} ${year}: nicht erfasst`,
      });
      const show = () => {
        hl.setAttribute('x', gx);
        // Aufgebaut wie die Rechnung: gearbeitet − ausbezahlt = Überstunden, dann der Stand. Jeder Monat hat dieselben
        // Zeilen (fehlende Werte: „–“), damit der Kasten beim Antippen gleich hoch bleibt. Plus bleibt ohne Farbe,
        // denn Grün heißt im Diagramm darüber „ausgeglichen“.
        const neg = (sec) => (roundedHours(sec) < 0 ? 'neg' : '');
        const none = { value: '–', cls: 'none' };
        showTip(tip, [
          { label: 'Gearbeitet', ...(r ? { value: fmt(r.rec.workedSec) } : none) },
          { label: 'Ausbezahlt', ...(r ? { value: fmt(r.rec.paidSec) } : none) },
          { label: 'Überstunden', sum: true, ...(r ? { value: fmt(r.diff, true), cls: neg(r.diff) } : none) },
          ...(hasAzk ? [{ label: 'Vom AZK ausbezahlt', ...(r?.azk ? { value: fmt(-r.azk, true), cls: 'neg' } : none) }] : []),
          { label: 'Stand danach', ...(r ? { value: fmt(r.balance, true), cls: neg(r.balance) } : none) },
        ], `${MONTHS[i]} ${year}`, r ? '' : 'nicht erfasst');
      };
      shows.push(show);
      hit.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') show(); });
      hit.addEventListener('click', () => { selected = i; show(); });
      hit.addEventListener('focus', show);
      svg.append(hit);
    }
    svg.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') shows[selected](); });
    shows[selected]();
    return svg;
  };
  let selected = rows.length ? Number(rows[rows.length - 1].month.slice(5)) - 1 : 0;
  return h('div', null,
    legend([{ key: 'k-plus', label: 'Plus' }, { key: 'k-minus', label: 'Minus' }, { key: 'k-even', label: 'ausgeglichen' }]),
    chartShell(`Überstunden pro Monat ${year}`, draw));
}

// ---------- Ring: Wohin ging das Geld? ----------

/**
 * Ring „Wohin ging das Geld?“ / „Woher kam das Geld?“: ein Teil je Kategorie, in der Reihenfolge der Liste
 * darunter (größter Betrag zuerst, im Uhrzeigersinn ab 12 Uhr) und in der festen Farbe der Kategorie.
 * In der Mitte die Summe in ganzen Euro – rot bei Ausgaben, grün bei Einnahmen; ein Tipp auf einen Teil
 * zeigt dort Name, Betrag und Anteil.
 * parts: [{ id, name, cents, color }] in Listenreihenfolge; type: 'expense' | 'income'
 */
export function ringChart(parts, { caption = 'Ausgaben', type = 'expense' } = {}) {
  const total = parts.reduce((s, p) => s + p.cents, 0);
  // Reihenfolge wie die Liste (nach Betrag) – nicht nach Farbe; jede Kategorie ein eigener Teil
  const segs = parts.map((p) => ({ key: p.id, name: p.name, cents: p.cents, color: p.color }));
  const pct = (c) => (total > 0 ? Math.round((c / total) * 100) : 0);

  const SIZE = 200;
  const T = 26;               // Ringbreite
  const r = SIZE / 2 - T / 2; // Mittellinie des Rings
  const c = SIZE / 2;
  const svg = svgEl('svg', {
    width: SIZE, height: SIZE, viewBox: `0 0 ${SIZE} ${SIZE}`, class: 'ring-svg',
    role: 'img', 'aria-label': `${caption} nach Kategorie: ${segs.map((s) => `${s.name} ${pct(s.cents)} %`).join(', ')}`,
  });
  const valueEl = h('span', { class: `ring-value ${type === 'income' ? 'pos' : 'neg'}` });
  const labelEl = h('span', { class: 'ring-label' });
  const center = h('div', { class: 'ring-center', 'aria-live': 'polite' }, valueEl, labelEl);
  const wrap = h('div', { class: 'ring-wrap' }, svg, center);
  let selected = null;

  const show = (key) => {
    const s = segs.find((x) => x.key === key);
    wrap.classList.toggle('has-sel', !!s);
    for (const el of svg.querySelectorAll('.ring-seg')) el.classList.toggle('sel', el.dataset.key === key);
    valueEl.textContent = formatSignedWhole(s ? s.cents : total, type);
    labelEl.textContent = s ? `${s.name} · ${pct(s.cents)} %` : caption;
  };

  const pt = (a) => `${(c + r * Math.cos(a)).toFixed(2)} ${(c + r * Math.sin(a)).toFixed(2)}`;
  const gap = segs.length > 1 ? 2 / r : 0; // 2px Fläche zwischen den Teilen
  let a0 = -Math.PI / 2;
  for (const s of segs) {
    const a1 = a0 + (s.cents / total) * Math.PI * 2;
    const start = a0 + gap / 2;
    const end = Math.max(start + 0.001, a1 - gap / 2);
    const attrs = segs.length === 1
      ? ['circle', { cx: c, cy: c, r }]
      : ['path', { d: `M ${pt(start)} A ${r} ${r} 0 ${end - start > Math.PI ? 1 : 0} 1 ${pt(end)}` }];
    const seg = svgEl(attrs[0], { ...attrs[1], class: 'ring-seg', 'data-color': s.color, 'data-key': s.key, 'stroke-width': T, fill: 'none' });
    // Größere, unsichtbare Trefferfläche über dem Teil
    const hit = svgEl(attrs[0], {
      ...attrs[1], class: 'ring-hit', 'stroke-width': T + 14, fill: 'none', tabindex: 0,
      'aria-label': `${s.name}: ${formatMoney(s.cents)}, ${pct(s.cents)} %`,
    });
    hit.addEventListener('click', () => { selected = selected === s.key ? null : s.key; show(selected); });
    hit.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') show(s.key); });
    hit.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') show(selected); });
    hit.addEventListener('focus', () => show(s.key));
    hit.addEventListener('blur', () => show(selected));
    svg.append(seg, hit);
    a0 = a1;
  }
  center.addEventListener('click', () => { selected = null; show(null); });
  show(null);
  return wrap;
}
