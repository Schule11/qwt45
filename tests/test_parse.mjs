// Unit-Test: Lesen und Anzeigen von Stunden (in Sekunden).
const H = await import(new URL('../js/hours.js', import.meta.url));
const { legacyMinutesToSec, legacyHoursToSec } = await import(new URL('../js/data.js', import.meta.url));
let fail = 0;
const eq = (name, got, exp) => { if (JSON.stringify(got) !== JSON.stringify(exp)) { fail++; console.log('FAIL', name, JSON.stringify(got), 'soll', JSON.stringify(exp)); } };
const NB = ' ';

// Kommazahlen (ausbezahlt, AZK) → Sekunden, exakt in Hundertstelstunden (36 s)
for (const [inp, exp] of [
  ['8,93', 893 * 36], ['5,42', 542 * 36], ['172,78', 17278 * 36], ['160', 160 * 3600], ['172,5', 17250 * 36],
  ['172.25', 17225 * 36], [',5', 50 * 36], ['0', 0], ['172 Std.', 172 * 3600], ['160:30', 160.5 * 3600],
  ['', null], ['abc', null], ['8,933', null], ['1:75', null], ['-5', null], ['1.234,5', null],
]) eq(`parseHours ${inp}`, H.parseHours(inp), exp);
for (const [inp, exp] of [['-4,25', -425 * 36], ['−2,5', -250 * 36], ['+1,5', 150 * 36], ['-2:30', -2.5 * 3600]]) {
  eq(`parseHours signed ${inp}`, H.parseHours(inp, { allowSign: true }), exp);
}
// Std. und Min. aus zwei Feldern
for (const [hh, mm, exp] of [
  ['8', '56', (8 * 60 + 56) * 60], ['5', '25', (5 * 60 + 25) * 60], ['172', '47', (172 * 60 + 47) * 60], ['160', '', 160 * 3600],
  ['', '45', 45 * 60], ['', '', null], ['8', '60', null], ['8', 'x', null], ['8,5', '', null], ['12345', '', null],
]) eq(`parseHM ${hh}:${mm}`, H.parseHM(hh, mm), exp);

// Deine Beispiele: 8:56 = 8,93 und 5:25 = 5,42 (als Kommazahl angezeigt)
eq('8:56 als Kommazahl', H.formatHours(H.parseHM('8', '56')), `8,93${NB}Std.`);
eq('5:25 als Kommazahl', H.formatHours(H.parseHM('5', '25')), `5,42${NB}Std.`);
// Differenz 8:56 gearbeitet − 8,93 ausbezahlt: 12 Sekunden, angezeigt 0
const d = H.parseHM('8', '56') - H.parseHours('8,93');
eq('Differenz exakt 12 s', d, 12);
eq('Differenz angezeigt ohne Vorzeichen', H.formatHours(d, { signed: true }), `0,00${NB}Std.`);
// Summe über viele Tage bleibt exakt (keine Rundung beim Rechnen)
let w = 0; let p = 0;
for (let i = 0; i < 20; i += 1) { w += H.parseHM('8', '56'); p += H.parseHours('8,93'); }
eq('20 Tage: Differenz 240 s = 4 Min', w - p, 240);
eq('20 Tage: angezeigt +0,07', H.formatHours(w - p, { signed: true }), `+0,07${NB}Std.`);

// Anzeige
for (const [sec, opt, exp] of [
  [45000, {}, `12,50${NB}Std.`], [45000, { signed: true }, `+12,50${NB}Std.`], [-9000, { signed: true }, `−2,50${NB}Std.`],
  [0, { signed: true }, `0,00${NB}Std.`], [17278 * 36, {}, `172,78${NB}Std.`], [(172 * 60 + 47) * 60, {}, `172,78${NB}Std.`],
  [-17, { signed: true }, `0,00${NB}Std.`],
]) eq(`formatHours ${sec}`, H.formatHours(sec, opt), exp);
eq('hoursToInput', H.hoursToInput(17278 * 36), '172,78');
eq('hoursToInput negativ', H.hoursToInput(-425 * 36), '-4,25');
eq('hoursToInput Rückweg', H.parseHours(H.hoursToInput(-425 * 36), { allowSign: true }), -425 * 36);
eq('splitHM', H.splitHM((172 * 60 + 47) * 60), { h: '172', m: '47' });
eq('splitHM 0 Minuten', H.splitHM(160 * 3600), { h: '160', m: '00' });

// Umrechnung alter Daten (Minuten): 1:1, der bisherige Stand bleibt auf die Sekunde gleich
eq('alt 536 Min', legacyMinutesToSec(536), 536 * 60);
eq('alt Übertrag −150 Min', legacyMinutesToSec(-150), -150 * 60);
eq('alter Eintrag', legacyHoursToSec({ id: 'h-2026-10', month: '2026-10', workedMinutes: 10367, paidMinutes: 9600, azkMinutes: 600, note: 'x' }),
  { id: 'h-2026-10', month: '2026-10', note: 'x', workedSec: 10367 * 60, paidSec: 9600 * 60, azkSec: 600 * 60 });
eq('alter Eintrag ohne AZK', legacyHoursToSec({ id: 'h-2026-09', month: '2026-09', workedMinutes: 9900, paidMinutes: 9600 }).azkSec, 0);
eq('neuer Eintrag bleibt', legacyHoursToSec({ workedSec: 5, paidSec: 3, azkSec: 1 }), { workedSec: 5, paidSec: 3, azkSec: 1 });
eq('shiftMonth', H.shiftMonth('2026-01', -1), '2025-12');
console.log(fail ? `${fail} Fehler` : 'Stunden lesen/anzeigen/umrechnen OK');
process.exit(fail ? 1 : 0);
