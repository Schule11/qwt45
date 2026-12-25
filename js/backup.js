// Datensicherung: alle Daten (inkl. Belegfotos) als eine JSON-Datei
// exportieren und wieder einspielen.
//
// Einspielen geht auf zwei Arten:
// - Zusammenführen: Neues kommt dazu, Geändertes wird aktualisiert (das jeweils
//   neuere gewinnt), Gelöschtes wird auch hier gelöscht. Nichts wird doppelt.
// - Ersetzen: Alle Daten auf diesem Gerät werden durch das Backup ersetzt.

import * as db from './db.js';
import { state, load, emitChange, nowISO, updateLocal, legacyHoursToSec, legacyMinutesToSec } from './data.js';
import { DEFAULT_SETTINGS } from './defaults.js';
import { APP_ID, APP_VERSION, BACKUP_FORMAT } from './config.js';
import { todayISO } from './format.js';
import { runRecurring } from './recurring.js';

// ---------- Hilfen für Fotos (Binärdaten ↔ Text) ----------

function bufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

function base64ToBuffer(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

// ---------- Export ----------

export async function createBackupFile() {
  const [receipts, tombstones] = await Promise.all([db.getAll('receipts'), db.getAll('tombstones')]);
  const head = {
    app: APP_ID,
    format: BACKUP_FORMAT,
    appVersion: APP_VERSION,
    exportedAt: nowISO(),
    settings: state.settings,
    categories: state.categories,
    bookings: state.bookings,
    hours: state.hours,
    recurring: state.recurring,
    tombstones,
  };
  // Datei in Teilen zusammensetzen – spart Arbeitsspeicher bei vielen Fotos
  const headJson = JSON.stringify(head);
  const parts = [headJson.slice(0, -1), ',"receipts":['];
  receipts.forEach((r, i) => {
    parts.push((i ? ',' : '') + JSON.stringify({
      id: r.id,
      type: r.type,
      width: r.width,
      height: r.height,
      name: r.name || null,
      createdAt: r.createdAt,
      data: bufferToBase64(r.data),
    }));
  });
  parts.push(']}');

  const name = `${APP_ID}-backup-${todayISO()}.json`;
  const file = new File(parts, name, { type: 'application/json' });
  return {
    file,
    counts: {
      bookings: state.bookings.length,
      hours: state.hours.length,
      recurring: state.recurring.length,
      categories: state.categories.length,
      receipts: receipts.length,
    },
  };
}

export async function markBackupDone() {
  await updateLocal({ lastBackupAt: nowISO(), bookingsAtLastBackup: state.bookings.length, hoursAtLastBackup: state.hours.length });
}

// ---------- Import: Datei lesen und prüfen ----------

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const MAX_MONTH_SEC = 744 * 3600; // 31 Tage × 24 Stunden

export async function readBackupFile(file) {
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error('Die Datei konnte nicht gelesen werden. Ist es wirklich ein Backup dieser App (.json)?');
  }
  if (data?.app === 'hundeschule') {
    throw new Error('Das ist ein Backup der Hundeschule-App. Es gehört zu einer anderen App und kann hier nicht eingespielt werden.');
  }
  if (!data || data.app !== APP_ID || typeof data.format !== 'number') {
    throw new Error('Diese Datei ist kein Backup des Haushaltsbuchs.');
  }
  if (data.format > BACKUP_FORMAT) {
    throw new Error('Das Backup stammt von einer neueren App-Version. Bitte zuerst die App aktualisieren.');
  }
  return sanitize(data);
}

const arr = (x) => (Array.isArray(x) ? x : []);
const str = (x) => (typeof x === 'string' ? x : '');

function sanitize(data) {
  const bookings = [];
  let skipped = 0;
  for (const b of arr(data.bookings)) {
    const ok = b && typeof b.id === 'string' && (b.type === 'income' || b.type === 'expense')
      && DATE_RE.test(b.date) && Number.isSafeInteger(b.amountCents) && b.amountCents >= 0
      && typeof b.categoryId === 'string';
    if (!ok) { skipped++; continue; }
    bookings.push({
      id: b.id,
      type: b.type,
      date: b.date,
      amountCents: b.amountCents,
      categoryId: b.categoryId,
      description: str(b.description),
      receiptId: typeof b.receiptId === 'string' ? b.receiptId : null,
      ...(typeof b.recurringId === 'string' ? { recurringId: b.recurringId } : {}),
      createdAt: str(b.createdAt) || nowISO(),
      updatedAt: str(b.updatedAt) || str(b.createdAt) || nowISO(),
    });
  }

  const categories = arr(data.categories)
    .filter((c) => c && typeof c.id === 'string' && (c.type === 'income' || c.type === 'expense') && str(c.name))
    .map((c, i) => ({
      id: c.id,
      key: typeof c.key === 'string' ? c.key : null,
      type: c.type,
      name: c.name,
      // Symbol (ab 1.4.0); unbekannte Namen zeigt die App als passendes Standard-Symbol
      ...(typeof c.icon === 'string' && /^[a-z][a-zA-Z0-9-]{0,39}$/.test(c.icon) ? { icon: c.icon } : {}),
      // Farbe (ab 1.22.0); unbekannte Namen zeigt die App in Grau bzw. in der vorbelegten Farbe
      ...(typeof c.color === 'string' && /^[a-z][a-zA-Z0-9-]{0,39}$/.test(c.color) ? { color: c.color } : {}),
      order: Number.isFinite(c.order) ? c.order : i,
      updatedAt: str(c.updatedAt) || nowISO(),
    }));

  // Überstunden: ID folgt immer aus dem Monat ("h-JJJJ-MM"); Stunden in Sekunden.
  // Backups bis Format 3 speichern Minuten – die werden hier umgerechnet.
  const secOk = (x) => Number.isSafeInteger(x) && x >= 0 && x <= MAX_MONTH_SEC;
  const hours = [];
  for (const raw of arr(data.hours)) {
    if (!raw || !MONTH_RE.test(raw.month)) { skipped++; continue; }
    const legacy = !Number.isSafeInteger(raw.workedSec);
    if (legacy && !(Number.isSafeInteger(raw.workedMinutes) && Number.isSafeInteger(raw.paidMinutes))) { skipped++; continue; }
    const x = legacy ? legacyHoursToSec(raw) : raw;
    const azk = x.azkSec ?? 0;
    if (!secOk(x.workedSec) || !secOk(x.paidSec) || !secOk(azk)) { skipped++; continue; }
    hours.push({
      id: `h-${x.month}`,
      month: x.month,
      workedSec: x.workedSec,
      paidSec: x.paidSec,
      azkSec: azk,
      note: str(x.note),
      createdAt: str(x.createdAt) || nowISO(),
      updatedAt: str(x.updatedAt) || nowISO(),
    });
  }

  // Daueraufträge (ab Format 2)
  const recurring = [];
  for (const r of arr(data.recurring)) {
    const ok = r && typeof r.id === 'string' && (r.type === 'income' || r.type === 'expense')
      && Number.isSafeInteger(r.amountCents) && r.amountCents > 0 && typeof r.categoryId === 'string'
      && DATE_RE.test(r.startDate) && [1, 3, 6, 12].includes(r.interval)
      && (r.limit === null || (Number.isSafeInteger(r.limit) && r.limit >= 0))
      && Number.isSafeInteger(r.done) && r.done >= 0;
    if (!ok) { skipped++; continue; }
    recurring.push({
      id: r.id,
      type: r.type,
      amountCents: r.amountCents,
      categoryId: r.categoryId,
      description: str(r.description),
      startDate: r.startDate,
      interval: r.interval,
      limit: r.limit,
      done: r.done,
      lastDate: DATE_RE.test(r.lastDate) ? r.lastDate : null,
      createdAt: str(r.createdAt) || nowISO(),
      updatedAt: str(r.updatedAt) || nowISO(),
    });
  }

  const receipts = arr(data.receipts).filter((r) => r && typeof r.id === 'string' && typeof r.data === 'string');
  const tombstones = arr(data.tombstones).filter((t) => t && typeof t.id === 'string' && typeof t.deletedAt === 'string');

  // Einstellungen: nur bekannte Schlüssel mit passendem Typ übernehmen
  let settings = null;
  if (data.settings && typeof data.settings === 'object') {
    settings = { ...DEFAULT_SETTINGS };
    for (const key of Object.keys(DEFAULT_SETTINGS)) {
      const v = data.settings[key];
      if (v !== undefined && typeof v === typeof DEFAULT_SETTINGS[key]) settings[key] = v;
    }
    // Übertrag: in älteren Backups noch in Minuten
    if (data.settings.hoursStartSec === undefined && Number.isSafeInteger(data.settings.hoursStartMinutes)) {
      settings.hoursStartSec = legacyMinutesToSec(data.settings.hoursStartMinutes);
    }
    if (!Number.isSafeInteger(settings.hoursStartSec)) settings.hoursStartSec = 0;
    // Ausgeblendete Kästen der Übersicht: nur eine Liste von Texten
    const hidden = data.settings.overviewHidden;
    settings.overviewHidden = Array.isArray(hidden) ? hidden.filter((k) => typeof k === 'string') : [];
  }

  return {
    exportedAt: str(data.exportedAt),
    format: data.format,
    bookings,
    categories,
    hours,
    recurring,
    hasRecurring: Array.isArray(data.recurring), // ältere Backups kennen noch keine Daueraufträge
    receipts,
    tombstones,
    settings,
    skipped,
  };
}

// ---------- Import: anwenden ----------

const STORES = ['bookings', 'categories', 'hours', 'recurring', 'receipts', 'tombstones', 'meta'];

export async function applyBackup(backup, mode) {
  // Fotos vorher umwandeln (in der Datenbank-Transaktion darf nicht gewartet werden)
  const receipts = [];
  for (const r of backup.receipts) {
    try {
      receipts.push({
        id: r.id,
        type: str(r.type) || 'image/jpeg',
        width: r.width,
        height: r.height,
        name: str(r.name) || null,
        createdAt: str(r.createdAt) || nowISO(),
        data: base64ToBuffer(r.data),
      });
    } catch { /* beschädigtes Foto überspringen */ }
  }

  let result;
  if (mode === 'replace') {
    await db.write(STORES, (s) => {
      for (const name of ['bookings', 'categories', 'hours', 'recurring', 'receipts', 'tombstones']) s[name].clear();
      for (const b of backup.bookings) s.bookings.put(b);
      for (const c of backup.categories) s.categories.put(c);
      for (const x of backup.hours) s.hours.put(x);
      for (const r of backup.recurring) s.recurring.put(r);
      for (const r of receipts) s.receipts.put(r);
      for (const t of backup.tombstones) s.tombstones.put(t);
      if (backup.settings) s.meta.put({ key: 'settings', value: backup.settings });
    });
    result = { added: backup.bookings.length, updated: 0, removed: 0, hours: backup.hours.length };
  } else {
    result = await merge(backup, receipts);
  }

  await load();
  await runRecurring({ silent: true }); // fällige Zahlungen aus Daueraufträgen gleich buchen
  emitChange();
  return { ...result, skipped: backup.skipped };
}

async function merge(backup, receipts) {
  const [localTombstones, localReceiptIds] = await Promise.all([db.getAll('tombstones'), db.getAllKeys('receipts')]);

  // Gelöschtes von beiden Seiten zusammenführen (jeweils der neueste Eintrag)
  const tomb = new Map(localTombstones.map((t) => [t.id, t]));
  const newTombs = [];
  for (const t of backup.tombstones) {
    const local = tomb.get(t.id);
    if (!local || local.deletedAt < t.deletedAt) { tomb.set(t.id, t); newTombs.push(t); }
  }
  const deletedAfter = (id, updatedAt) => {
    const t = tomb.get(id);
    return !!t && t.deletedAt >= (updatedAt || '');
  };

  /** Eine Liste zusammenführen: das jeweils Neuere gewinnt, Gelöschtes wird gelöscht */
  const mergeList = (localList, incomingList) => {
    const put = [];
    const del = [];
    let added = 0;
    let updated = 0;
    const localMap = new Map(localList.map((x) => [x.id, x]));
    const incomingMap = new Map(incomingList.map((x) => [x.id, x]));
    for (const x of incomingList) {
      const local = localMap.get(x.id);
      if (deletedAfter(x.id, x.updatedAt)) continue;
      if (!local) { put.push(x); added++; } else if (x.updatedAt > local.updatedAt) { put.push(x); updated++; }
    }
    for (const local of localList) {
      const incoming = incomingMap.get(local.id);
      const newest = incoming && incoming.updatedAt > local.updatedAt ? incoming : local;
      if (deletedAfter(local.id, newest.updatedAt)) del.push(local.id);
    }
    return { put, del, added, updated, removed: del.length };
  };
  const bookings = mergeList(state.bookings, backup.bookings);
  const cats = mergeList(state.categories, backup.categories);
  const hours = mergeList(state.hours, backup.hours);
  // Ältere Backups ohne Daueraufträge: die auf diesem Gerät bleiben unverändert
  const recurring = backup.hasRecurring ? mergeList(state.recurring, backup.recurring) : { put: [], del: [] };

  // Fotos (ändern sich nie – ein neues Foto bekommt eine neue ID)
  const haveR = new Set(localReceiptIds);
  const putR = receipts.filter((r) => !haveR.has(r.id) && !tomb.has(r.id));
  const delR = localReceiptIds.filter((id) => tomb.has(id));

  // Einstellungen: die neueren gewinnen
  const takeSettings = backup.settings && (backup.settings.updatedAt || '') > (state.settings.updatedAt || '');

  await db.write(STORES, (s) => {
    for (const [name, plan] of [['bookings', bookings], ['categories', cats], ['hours', hours], ['recurring', recurring]]) {
      for (const x of plan.put) s[name].put(x);
      for (const id of plan.del) s[name].delete(id);
    }
    for (const r of putR) s.receipts.put(r);
    for (const id of delR) s.receipts.delete(id);
    for (const t of newTombs) s.tombstones.put(t);
    if (takeSettings) s.meta.put({ key: 'settings', value: backup.settings });
  });

  return {
    added: bookings.added,
    updated: bookings.updated,
    removed: bookings.removed,
    hours: hours.added + hours.updated, // neue oder geänderte Monate
  };
}
