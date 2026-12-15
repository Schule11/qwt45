// Bausteine für die Oberfläche: Elemente erzeugen, Symbole, Meldungen, Dialoge.

import { storageKey } from './config.js';

const PROPS = new Set(['value', 'checked', 'disabled', 'hidden', 'multiple', 'selected']);

/**
 * Erzeugt ein HTML-Element.
 * h('button', { class: 'btn', onclick: fn }, 'Text')
 * Texte werden immer als Text eingefügt (nie als HTML) – sicher für Eingaben.
 */
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  if (props) {
    for (const [key, value] of Object.entries(props)) {
      if (value == null || value === false) continue;
      if (key === 'class') el.className = value;
      else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2), value);
      else if (PROPS.has(key)) el[key] = value;
      else el.setAttribute(key, value === true ? '' : String(value));
    }
  }
  appendChildren(el, children);
  return el;
}

/** Hängt Kinder an (Listen werden aufgelöst, leere Werte übersprungen). */
export function mount(parent, ...children) {
  appendChildren(parent, children);
  return parent;
}

function appendChildren(el, children) {
  for (const child of children.flat(Infinity)) {
    if (child == null || child === false) continue;
    el.append(child instanceof Node ? child : String(child));
  }
}

// ---------- Symbole ----------

const ICONS = {
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  forward: '<path d="M9 5l7 7-7 7"/>',
  sliders: '<path d="M3 6h11M18 6h3M3 12h3M10 12h11M3 18h12M19 18h2"/><circle cx="16" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  repeat: '<path d="M17 2l4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  chevronDown: '<path d="M6 9l6 6 6-6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  chart: '<path d="M3 21h18"/><path d="M6 17v-6M12 17V5M18 17v-9"/>',
  pie: '<path d="M11 3.06A9 9 0 1 0 20.94 13H11z"/><path d="M14 3.2A9 9 0 0 1 20.8 10H14z"/>',
  trendUp: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  history: '<path d="M3.5 12a8.5 8.5 0 1 0 2.5-6"/><path d="M3.5 4v4h4"/><path d="M12 8v4l3 2"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5"/><path d="M12 8h.01"/>',
  plusMinus: '<path d="M3 12h18"/><path d="M7 12V5M12 12V8M17 12v6"/>',
  tag: '<path d="M3.5 4.5v6.8a1.5 1.5 0 0 0 .44 1.06l7.7 7.7a1.5 1.5 0 0 0 2.12 0l6.8-6.8a1.5 1.5 0 0 0 0-2.12l-7.7-7.7A1.5 1.5 0 0 0 11.8 3H5a1.5 1.5 0 0 0-1.5 1.5z"/><path d="M8 7.5h.01"/>',
  archive: '<rect x="3" y="4" width="18" height="5" rx="1.5"/><path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9"/><path d="M10 13h4"/>',
  contrast: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" stroke="none"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  upload: '<path d="M12 20V9M7 14l5-5 5 5M5 4h14"/>',
};

export function icon(name, size = 22) {
  const span = document.createElement('span');
  span.className = 'icon';
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</svg>`;
  return span;
}

// ---------- Kurze Meldung unten ----------

let toastTimer = null;

/** Kurze Meldung; optional mit Knopf, z. B. { action: { label: 'Rückgängig', onClick } } */
export function toast(message, { action = null } = {}) {
  let el = document.querySelector('.toast');
  if (!el) {
    el = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite' });
    document.body.append(el);
  }
  const hide = () => el.classList.remove('show', 'has-action');
  el.replaceChildren(h('span', null, message));
  if (action) {
    el.append(h('button', {
      type: 'button',
      class: 'toast-action',
      onclick: () => { hide(); action.onClick(); },
    }, action.label));
  }
  // Neustart der Einblendung
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  el.classList.toggle('has-action', !!action);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hide, action ? 6000 : 2800);
}

// ---------- Dialoge ----------

/**
 * Dialog mit mehreren Knöpfen. Gibt den `value` des gewählten Knopfs zurück
 * (oder null bei Abbruch). Ein Knopf kann `onClick` haben, das sofort beim
 * Tippen läuft (wichtig fürs Teilen auf dem iPhone).
 */
export function choiceDialog({ title, text, buttons }) {
  return new Promise((resolve) => {
    let result = null;
    const body = typeof text === 'string' ? h('p', null, text) : text;
    const dlg = h('dialog', { class: 'dlg', 'aria-labelledby': 'dlg-title' },
      h('h2', { id: 'dlg-title' }, title),
      body ? h('div', { class: 'dlg-text' }, body) : null,
      h('div', { class: 'dlg-actions' },
        buttons.map((b) => h('button', {
          type: 'button',
          class: `btn block ${b.kind || ''}`,
          onclick: () => {
            result = b.value ?? null;
            if (b.onClick) b.onClick();
            dlg.close();
          },
        }, b.label))));

    dlg.addEventListener('close', () => {
      dlg.remove();
      resolve(result);
    });
    document.body.append(dlg);

    if (typeof dlg.showModal === 'function') {
      dlg.showModal();
    } else {
      // Sehr alte Browser ohne <dialog>
      dlg.remove();
      const first = buttons[0];
      resolve(window.confirm(`${title}\n\n${typeof text === 'string' ? text : ''}`) ? (first.onClick?.(), first.value) : null);
    }
  });
}

export async function confirmDialog({ title, text, confirmLabel = 'OK', cancelLabel = 'Abbrechen', danger = false }) {
  const value = await choiceDialog({
    title,
    text,
    buttons: [
      { label: confirmLabel, value: true, kind: danger ? 'danger' : 'primary' },
      { label: cancelLabel, value: false },
    ],
  });
  return value === true;
}

export function alertDialog({ title, text, label = 'OK' }) {
  return choiceDialog({ title, text, buttons: [{ label, value: true, kind: 'primary' }] });
}

// ---------- Gerät ----------

export function isIOS() {
  return /iPhone|iPad|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function isStandalone() {
  return navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
}

export function isTouchDevice() {
  return window.matchMedia('(pointer: coarse)').matches;
}

// ---------- Hell / Dunkel (gilt nur für dieses Gerät) ----------

const THEME_COLORS = { light: '#f6f5f2', dark: '#121212' };
const THEME_KEY = storageKey('theme'); // auch in index.html (Darstellung ohne Aufflackern)

export function getTheme() {
  try {
    const t = localStorage.getItem(THEME_KEY);
    return t === 'light' || t === 'dark' ? t : 'system';
  } catch {
    return 'system';
  }
}

export function setTheme(theme) {
  try {
    if (theme === 'light' || theme === 'dark') localStorage.setItem(THEME_KEY, theme);
    else localStorage.removeItem(THEME_KEY);
  } catch { /* egal */ }
  applyTheme();
}

export function applyTheme() {
  const theme = getTheme();
  const root = document.documentElement;
  if (theme === 'system') delete root.dataset.theme;
  else root.dataset.theme = theme;
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
    if (meta.dataset.media === undefined) {
      meta.dataset.media = meta.getAttribute('media') || '';
      meta.dataset.color = meta.content;
    }
    if (theme === 'system') {
      meta.setAttribute('media', meta.dataset.media);
      meta.content = meta.dataset.color;
    } else {
      meta.removeAttribute('media');
      meta.content = THEME_COLORS[theme];
    }
  }
}

// ---------- Akzentfarbe (gilt nur für dieses Gerät) ----------

/** Auswahl: [Schlüssel, Name]; Farben stehen in css/app.css ([data-accent], --fill-…) */
export const ACCENTS = [
  ['standard', 'Blau-Lila'],
  ['ozean', 'Ozean'],
  ['petrol', 'Petrol'],
  ['beere', 'Beere'],
  ['bernstein', 'Bernstein'],
  ['graphit', 'Graphit'],
];
const ACCENT_KEY = storageKey('accent'); // auch in index.html (ohne Aufflackern)

export function getAccent() {
  try {
    const a = localStorage.getItem(ACCENT_KEY);
    return ACCENTS.some(([k]) => k === a) ? a : 'standard';
  } catch {
    return 'standard';
  }
}

export function setAccent(accent) {
  try {
    if (accent && accent !== 'standard' && ACCENTS.some(([k]) => k === accent)) localStorage.setItem(ACCENT_KEY, accent);
    else localStorage.removeItem(ACCENT_KEY);
  } catch { /* egal */ }
  applyAccent();
}

export function applyAccent() {
  const accent = getAccent();
  if (accent === 'standard') delete document.documentElement.dataset.accent;
  else document.documentElement.dataset.accent = accent;
}

// ---------- Vollbild-Ebene (z. B. Kategorien bearbeiten) ----------

/**
 * Öffnet eine Vollbild-Ebene mit Titelleiste (runde Knöpfe wie in iOS).
 * cancel: links ✕ statt ‹ ; onConfirm: rechts ein ✓-Knopf zum Speichern.
 * Gibt { sheet, body, close } zurück.
 */
export function openSheet({ title, cancel = false, onConfirm = null, onClose = null }) {
  const body = h('div', { class: 'sheet-body' });
  const onKey = (e) => {
    if (e.key !== 'Escape' || document.querySelector('dialog[open], .viewer')) return;
    const sheets = document.querySelectorAll('.sheet');
    if (sheets[sheets.length - 1] === sheet) close();
  };
  const close = () => {
    // Offenes Eingabefeld zuerst verlassen, damit es noch gespeichert wird
    if (sheet.contains(document.activeElement)) document.activeElement.blur();
    document.removeEventListener('keydown', onKey);
    sheet.remove();
    if (!document.querySelector('.sheet')) document.body.classList.remove('sheet-open');
    if (onClose) onClose();
  };
  const sheet = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('header', { class: 'sheet-bar' },
      h('button', { type: 'button', class: 'round-btn', 'aria-label': cancel ? 'Abbrechen' : 'Zurück', onclick: close },
        icon(cancel ? 'close' : 'back', 22)),
      h('h1', { class: 'sheet-title' }, title),
      onConfirm
        ? h('button', { type: 'button', class: 'round-btn confirm', 'aria-label': 'Speichern', onclick: () => onConfirm() }, icon('check', 24))
        : h('span')),
    body);
  document.body.append(sheet);
  document.body.classList.add('sheet-open');
  document.addEventListener('keydown', onKey);
  return { sheet, body, close };
}
