// Rechnung Überstunden mit AZK-Auszahlung: feste Beispiele + Zufallsvergleich mit unabhängiger Nachrechnung.
const { state } = await import(new URL('../js/data.js', import.meta.url));
const H = await import(new URL('../js/hours.js', import.meta.url));

let fail = 0;
const eq = (name, got, exp) => { if (got !== exp) { fail++; console.log('FAIL', name, 'ist', got, 'soll', exp); } };
const hr = (h) => Math.round(h * 3600); // Stunden → Sekunden
const rec = (month, w, p, a) => ({ id: `h-${month}`, month, workedSec: hr(w), paidSec: hr(p), ...(a == null ? {} : { azkSec: hr(a) }) });

// --- Feste Beispiele ---
state.settings = { ...state.settings, hoursStartSec: hr(2.5) };
state.hours = [
  rec('2026-10', 172.5, 160, 10), // +12,5 Überstunden, 10 vom AZK ausbezahlt → Stand +2,5
  rec('2026-08', 165, 160),       // älterer Eintrag ohne AZK-Feld → zählt als 0
  rec('2026-11', 150, 160, 2),    // −10 Überstunden, 2 AZK → Stand −12
  rec('2026-09', 160, 160, 0),
];
const rows = H.hoursRows();
eq('Reihenfolge', rows.map((r) => r.month).join(), '2026-08,2026-09,2026-10,2026-11');
eq('Aug Überstunden', rows[0].diff, hr(5)); eq('Aug AZK', rows[0].azk, 0); eq('Aug Stand', rows[0].balance, hr(7.5));
eq('Sep Stand', rows[1].balance, hr(7.5));
eq('Okt Überstunden', rows[2].diff, hr(12.5)); eq('Okt AZK', rows[2].azk, hr(10)); eq('Okt Veränderung', rows[2].change, hr(2.5)); eq('Okt Stand', rows[2].balance, hr(10));
eq('Nov Überstunden', rows[3].diff, hr(-10)); eq('Nov Veränderung', rows[3].change, hr(-12)); eq('Nov Stand', rows[3].balance, hr(-2));
eq('Aktueller Stand', H.hoursBalance().seconds, hr(-2));
const y = H.hoursYear(2026);
eq('Jahr gearbeitet', y.worked, hr(647.5)); eq('Jahr ausbezahlt', y.paid, hr(640)); eq('Jahr Überstunden', y.diff, hr(7.5));
eq('Jahr AZK', y.azk, hr(12)); eq('Jahr Veränderung', y.change, hr(-4.5)); eq('Jahr Anfang', y.startOfYear, hr(2.5)); eq('Jahr Ende', y.endOfYear, hr(-2));
eq('Vorschau Okt (unverändert)', H.balanceWith('2026-10', hr(172.5), hr(160), hr(10)), hr(10));
eq('Vorschau Okt ohne AZK', H.balanceWith('2026-10', hr(172.5), hr(160)), hr(20));
eq('Vorschau Dez', H.balanceWith('2026-12', hr(160), hr(160), 0), hr(-2));
eq('Vorschau Dez mit AZK', H.balanceWith('2026-12', hr(170), hr(160), hr(5)), hr(3));
// Jahreswechsel
state.hours.push(rec('2025-12', 170, 160, 4));
eq('Start 2026 nach Dez 2025', H.hoursYear(2026).startOfYear, hr(2.5 + 6));
eq('Ende 2025', H.hoursYear(2025).endOfYear, hr(8.5));

// --- Zufallsvergleich: 500 Verläufe gegen unabhängige Nachrechnung ---
// mulberry32: rechnet mit 32-Bit-Ganzzahlen, bleibt also exakt
let seed = 42;
const rnd = (n) => {
  seed = (seed + 0x6D2B79F5) | 0;
  let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) % n;
};
for (let t = 0; t < 500; t += 1) {
  const start = (rnd(40001) - 20000) * 36; // Übertrag −200 … +200 h in Hundertstelstunden
  state.settings = { ...state.settings, hoursStartSec: start };
  const n = 1 + rnd(30);
  const months = new Set();
  while (months.size < n) months.add(`${2024 + rnd(3)}-${String(1 + rnd(12)).padStart(2, '0')}`);
  state.hours = [...months].map((m) => ({
    id: `h-${m}`, month: m,
    workedSec: rnd(744 * 60) * 60,   // gearbeitet: ganze Minuten (Std:Min)
    paidSec: rnd(74400) * 36,        // ausbezahlt: Hundertstelstunden (Kommazahl)
    ...(rnd(3) ? { azkSec: rnd(8000) * 36 } : {}),
  }));
  // unabhängig: sortieren und aufsummieren
  const sorted = [...state.hours].sort((a, b) => a.month.localeCompare(b.month));
  let bal = start;
  const expect = sorted.map((r) => (bal += r.workedSec - r.paidSec - (r.azkSec || 0)));
  const got = H.hoursRows().map((r) => r.balance);
  if (got.join() !== expect.join()) { fail++; console.log('FAIL Zufall', t); break; }
  if (H.hoursBalance().seconds !== expect[expect.length - 1]) { fail++; console.log('FAIL Stand', t); break; }
  for (const yr of [2024, 2025, 2026]) {
    const yy = H.hoursYear(yr);
    if (yy.endOfYear !== yy.startOfYear + yy.change) { fail++; console.log('FAIL Jahresbilanz', t, yr); }
    if (yy.change !== yy.diff - yy.azk) { fail++; console.log('FAIL Jahr Veränderung', t, yr); }
  }
  // Vorschau für einen vorhandenen Monat mit seinen eigenen Werten = sein Stand
  const pick = sorted[rnd(sorted.length)];
  const idx = sorted.indexOf(pick);
  if (H.balanceWith(pick.month, pick.workedSec, pick.paidSec, pick.azkSec || 0) !== expect[idx]) { fail++; console.log('FAIL Vorschau', t); break; }
}
console.log(fail ? `${fail} Fehler` : 'Überstunden-Rechnung mit AZK OK (Beispiele + 500 Zufallsverläufe)');
process.exit(fail ? 1 : 0);
