// Kategorien verwalten: anlegen, umbenennen, Farbe und Symbol wählen, sortieren, löschen.

import { h, mount, icon, toast, openSheet, choiceDialog, confirmDialog, alertDialog } from '../ui.js';
import {
  onChange, categoriesFor, bookingCount, recurringCount, saveCategory, moveCategory, deleteCategory,
} from '../data.js';
import { ICONS, ICON_GROUPS, FALLBACK_ICON, catTile, categoryIconKey, iconSvg, suggestIcon } from './catIcons.js';
import { COLORS, categoryColorKey, colorName, suggestColor } from '../catColors.js';

const TYPE_LABEL = { income: 'Einnahmen', expense: 'Ausgaben' };

/**
 * Liste der Kategorien eines Typs. Normal stehen die Namen in voller Länge (antippen = bearbeiten);
 * die Pfeile zum Umsortieren erscheinen erst nach „Sortieren“ oben rechts (wie „Bearbeiten“ am iPhone).
 */
export function openCategoryList(type, onClose = null) {
  const list = h('div', { class: 'rows' });
  const intro = h('p', { class: 'hint', id: 'cat-intro', style: 'margin: 0 2px 14px' });
  let unsubscribe = null;
  let sorting = false;
  const sortBtn = h('button', { type: 'button', class: 'sheet-action', id: 'cat-sort', onclick: () => { sorting = !sorting; render(); } });
  const { body } = openSheet({
    title: `Kategorien ${TYPE_LABEL[type]}`,
    action: sortBtn,
    onClose: () => { unsubscribe?.(); onClose?.(); },
  });

  function render() {
    const cats = categoriesFor(type);
    sortBtn.textContent = sorting ? 'Fertig' : 'Sortieren';
    sortBtn.setAttribute('aria-pressed', String(sorting));
    intro.textContent = sorting
      ? 'Mit den Pfeilen änderst du die Reihenfolge im Buchungsformular (die zuletzt benutzten stehen dort ganz oben). '
        + 'Zum Schluss oben rechts auf „Fertig“ tippen.'
      : 'Tippe auf eine Kategorie, um Namen, Farbe oder Symbol zu ändern oder sie zu löschen. Sortieren kannst du oben rechts.';
    list.classList.toggle('sorting', sorting);
    list.replaceChildren(...cats.map((c, i) => {
      const count = bookingCount(c.id);
      return h('div', { class: 'cat-row' },
        h('button', { type: 'button', class: 'cat-main', onclick: () => openCategoryEditor({ type, category: c }) },
          catTile(c),
          h('div', { class: 'row-main' },
            h('div', { class: 'row-title' }, c.name),
            h('div', { class: 'row-sub' }, `${count} ${count === 1 ? 'Buchung' : 'Buchungen'}`)),
          sorting ? null : h('span', { class: 'chevron', 'aria-hidden': 'true' }, '›')),
        sorting
          ? h('div', { class: 'cat-move' },
            h('button', { type: 'button', class: 'icon-btn', 'aria-label': `${c.name} nach oben`, disabled: i === 0, onclick: () => moveCategory(c.id, -1) }, icon('arrowUp', 20)),
            h('button', { type: 'button', class: 'icon-btn', 'aria-label': `${c.name} nach unten`, disabled: i === cats.length - 1, onclick: () => moveCategory(c.id, 1) }, icon('arrowDown', 20)))
          : null);
    }));
  }

  mount(body,
    intro,
    list,
    h('div', { style: 'margin-top: var(--gap)' },
      h('button', { type: 'button', class: 'btn block', onclick: () => openCategoryEditor({ type }) }, '+ Neue Kategorie')),
  );
  render();
  unsubscribe = onChange(render);
}

/** Eine Kategorie bearbeiten oder neu anlegen */
export function openCategoryEditor({ type, category = null }) {
  const isNew = !category;
  // Symbol und Farbe: bei einer neuen Kategorie schlägt die App beides passend zum Namen vor
  // (die Farbe so, dass sie noch frei ist), bis man selbst etwas antippt.
  const others = categoriesFor(type).filter((c) => c.id !== category?.id);
  let chosen = category ? categoryIconKey(category) : FALLBACK_ICON;
  let picked = !isNew;
  let color = category ? categoryColorKey(category) : suggestColor(chosen, others);
  let colorPicked = !isNew;
  const preview = h('span', { class: 'cat-preview' });
  const nameInput = h('input', {
    class: 'field', id: 'cat-name', type: 'text', maxlength: 60, autocomplete: 'off', autocapitalize: 'sentences',
    value: category?.name || '', placeholder: type === 'income' ? 'z. B. Kindergeld' : 'z. B. Haustier',
    enterkeyhint: 'done',
    oninput: () => { if (!picked) setIcon(suggestIcon(nameInput.value) || FALLBACK_ICON); },
    onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); nameInput.blur(); } },
  });
  const choices = [];
  const grid = ICON_GROUPS.map((g) => [
    h('div', { class: 'icon-group' }, g.title),
    h('div', { class: 'icon-grid', role: 'group', 'aria-label': g.title }, g.keys.map((key) => {
      const btn = h('button', {
        type: 'button', class: 'icon-choice', 'data-icon': key, 'aria-label': ICONS[key].label,
        onclick: () => { picked = true; setIcon(key); },
      }, iconSvg(key, 24));
      choices.push(btn);
      return btn;
    })),
  ]);

  const colorChoices = COLORS.map(([key, label]) => h('button', {
    type: 'button', class: 'color-opt', 'data-color': key, 'aria-label': label,
    onclick: () => { colorPicked = true; setColor(key); },
  }, h('span', { class: 'color-dot' }, icon('check', 20))));
  const colorNote = h('p', { class: 'color-note', 'aria-live': 'polite' });

  const showPreview = () => preview.replaceChildren(catTile(null, { iconKey: chosen, colorKey: color, size: 'lg' }));

  function setIcon(key) {
    chosen = key;
    for (const b of choices) b.setAttribute('aria-pressed', String(b.dataset.icon === key));
    if (!colorPicked) setColor(suggestColor(key, others));
    showPreview();
  }

  /** Farbe wählen; darunter steht ihr Name und welche Kategorie sie schon hat (doppelt ist erlaubt) */
  function setColor(key) {
    color = key;
    for (const b of colorChoices) b.setAttribute('aria-pressed', String(b.dataset.color === key));
    const same = others.filter((c) => categoryColorKey(c) === key).map((c) => `„${c.name}“`);
    colorNote.replaceChildren(h('strong', null, colorName(key)),
      same.length ? ` – hat auch ${same.length > 2 ? `${same[0]} und ${same.length - 1} weitere` : same.join(' und ')}` : '');
    showPreview();
  }
  const errorBox = h('p', { class: 'form-error', role: 'alert', hidden: true });

  const { body, close } = openSheet({
    title: isNew ? 'Neue Kategorie' : 'Kategorie bearbeiten',
    cancel: true,
    onConfirm: () => save(),
  });

  async function save() {
    const name = nameInput.value.trim();
    const fail = (msg) => { errorBox.textContent = msg; errorBox.hidden = false; };
    if (!name) return fail('Bitte einen Namen eingeben.');
    const duplicate = categoriesFor(type).some((c) => c.id !== category?.id && c.name.toLocaleLowerCase('de') === name.toLocaleLowerCase('de'));
    if (duplicate) return fail(`Eine Kategorie „${name}“ gibt es bei den ${TYPE_LABEL[type]} schon.`);
    try {
      await saveCategory({ id: category?.id, type, name, icon: chosen, color });
      close();
      toast(isNew ? 'Kategorie angelegt' : 'Kategorie gespeichert');
    } catch (err) {
      fail(`Speichern hat nicht geklappt: ${err.message || err}`);
    }
  }

  async function remove() {
    const others = categoriesFor(type).filter((c) => c.id !== category.id);
    if (!others.length) {
      alertDialog({ title: 'Nicht möglich', text: `Mindestens eine Kategorie für ${TYPE_LABEL[type]} muss bleiben.` });
      return;
    }
    const count = bookingCount(category.id);
    const recCount = recurringCount(category.id);
    let moveTo = null;
    if (count || recCount) {
      const target = h('select', { class: 'field', 'aria-label': 'Buchungen verschieben nach' },
        others.map((c) => h('option', { value: c.id }, c.name)));
      const sonstiges = others.find((c) => /^sonstig/i.test(c.name));
      if (sonstiges) target.value = sonstiges.id;
      const choice = await choiceDialog({
        title: `„${category.name}“ löschen?`,
        text: h('div', null,
          h('p', null, `${[
            count ? `${count} ${count === 1 ? 'Buchung' : 'Buchungen'}` : null,
            recCount ? `${recCount} ${recCount === 1 ? 'Dauerauftrag' : 'Daueraufträge'}` : null,
          ].filter(Boolean).join(' und ')} ${count + recCount === 1 ? 'gehört' : 'gehören'} zu dieser Kategorie. Wohin sollen sie verschoben werden?`),
          target),
        buttons: [
          { label: 'Löschen und verschieben', value: 'delete', kind: 'danger' },
          { label: 'Abbrechen' },
        ],
      });
      if (choice !== 'delete') return;
      moveTo = target.value;
    } else {
      const ok = await confirmDialog({
        title: `„${category.name}“ löschen?`,
        text: 'Die Kategorie wird nicht mehr zur Auswahl angeboten.',
        confirmLabel: 'Löschen',
        danger: true,
      });
      if (!ok) return;
    }
    try {
      const moved = await deleteCategory(category.id, moveTo);
      close();
      toast(moved ? `Gelöscht – ${moved} ${moved === 1 ? 'Buchung' : 'Buchungen'} verschoben` : 'Kategorie gelöscht');
    } catch (err) {
      alertDialog({ title: 'Löschen nicht möglich', text: err.message || String(err) });
    }
  }

  setIcon(chosen);
  setColor(color);
  mount(body,
    h('label', { class: 'lbl', for: 'cat-name', style: 'margin-top: 4px' }, 'Name'),
    h('div', { class: 'cat-name-row' }, preview, nameInput),
    errorBox,
    h('div', { class: 'lbl', id: 'cat-color-label' }, 'Farbe'),
    h('div', { class: 'color-picker' },
      h('div', { class: 'color-grid', role: 'group', 'aria-labelledby': 'cat-color-label' }, colorChoices),
      colorNote),
    h('div', { class: 'lbl', id: 'cat-icon-label' }, 'Symbol'),
    h('div', { class: 'icon-picker', role: 'group', 'aria-labelledby': 'cat-icon-label' }, grid),
    h('div', { class: 'form-actions' },
      h('button', { type: 'button', class: 'btn primary block', onclick: save }, 'Speichern'),
      !isNew ? h('button', { type: 'button', class: 'btn-text danger', onclick: remove }, 'Kategorie löschen') : null),
  );
  if (isNew) nameInput.focus();
}
