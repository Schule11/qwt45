// Erinnerung an ein Backup (Hinweis auf der Übersicht) und was sich seit dem letzten Backup geändert hat.

import { state } from './data.js';

const DAY = 24 * 60 * 60 * 1000;

/** Ist ein Backup fällig? Gibt null oder { last, ageDays } zurück. */
export function backupDue(now = Date.now()) {
  const days = state.settings.backupReminderDays;
  const all = [...state.bookings, ...state.hours]; // Buchungen und Überstunden
  if (!days || !all.length) return null;
  const { lastBackupAt: last, bookingsAtLastBackup, hoursAtLastBackup = 0, backupSnoozeUntil } = state.local;
  if (backupSnoozeUntil && Date.parse(backupSnoozeUntil) > now) return null;

  const changes = changesSinceBackup();
  const changed = !last
    || state.bookings.length !== bookingsAtLastBackup
    || state.hours.length !== hoursAtLastBackup
    || changes.added + changes.changed + changes.removed > 0;
  if (!changed) return null;

  // Ohne bisheriges Backup: Erinnerung eine Woche nach dem ersten Eintrag
  const reference = last || all.reduce((min, x) => (x.createdAt < min ? x.createdAt : min), all[0].createdAt);
  const ageDays = Math.floor((now - Date.parse(reference)) / DAY);
  if (ageDays < (last ? days : Math.min(7, days))) return null;
  return { last, ageDays };
}

/**
 * Was hat sich seit dem letzten Backup geändert? { added, changed, removed } – null, solange es keins gibt.
 * Zählt Buchungen, Überstunden, Daueraufträge und Kategorien (neu, geändert, gelöscht); geänderte
 * Einstellungen zählen als eine Änderung. Bucht ein Dauerauftrag von selbst, zählt nur die neue
 * Buchung – dass der Auftrag dabei weiterzählt (gleicher Zeitstempel), ist keine eigene Änderung.
 */
export function changesSinceBackup() {
  const last = state.local.lastBackupAt;
  if (!last) return null;
  const autoBooked = new Set(state.bookings
    .filter((b) => b.recurringId && b.createdAt > last)
    .map((b) => `${b.recurringId}|${b.createdAt}`));
  let added = 0;
  let changed = 0;
  const count = (x) => {
    if ((x.createdAt || '') > last) added += 1;
    else if ((x.updatedAt || '') > last) changed += 1;
  };
  state.bookings.forEach(count);
  state.hours.forEach(count);
  state.categories.forEach(count);
  for (const r of state.recurring) {
    if ((r.createdAt || '') <= last && autoBooked.has(`${r.id}|${r.updatedAt}`)) continue;
    count(r);
  }
  if ((state.settings.updatedAt || '') > last) changed += 1;
  const removed = state.tombstones.filter((t) => t.kind !== 'receipt' && t.deletedAt > last).length;
  return { added, changed, removed };
}

/** Kurz in Worten: "3 neu, 1 geändert, 2 gelöscht" bzw. "keine Änderungen" */
export function describeChanges({ added, changed, removed }) {
  // Zahl und Wort bleiben beim Umbrechen zusammen (geschütztes Leerzeichen)
  const parts = [];
  if (added) parts.push(`${added}\u00a0neu`);
  if (changed) parts.push(`${changed}\u00a0geändert`);
  if (removed) parts.push(`${removed}\u00a0gelöscht`);
  return parts.length ? parts.join(', ') : 'keine Änderungen';
}

export function snoozeUntil(days, now = Date.now()) {
  return new Date(now + days * DAY).toISOString();
}
