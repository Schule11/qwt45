// Realistische Beispieldaten (knapp zwei Jahre Buchungen, Daueraufträge, Überstunden mit AZK und einer Lücke).
// Läuft im Browser über page.evaluate(SEED); genutzt von measure_overflow.js.
// Export: SEED (Funktionstext), wird mit page.evaluate(SEED) ausgeführt.
module.exports.SEED = async () => {
  const d = await import('./js/data.js');
  const r = await import('./js/recurring.js');
  await d.updateLocal({ installHintDismissed: true, lastBackupAt: new Date(Date.now() - 3 * 864e5).toISOString(), bookingsAtLastBackup: 0 }, { silent: true });
  const pad = (n) => String(n).padStart(2, '0');
  // Pseudo-Zufall, damit die Bilder bei jedem Lauf gleich sind
  let s = 42;
  const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  const add = (type, cents, cat, desc, date) => d.saveBooking({ type, amountCents: Math.round(cents), categoryId: `cat-${cat}`, description: desc, date });
  const months = [];
  for (let y = 2025; y <= 2026; y++) for (let m = 1; m <= 12; m++) {
    if (y === 2026 && m > 12) break;
    months.push([y, m]);
  }
  for (const [y, m] of months) {
    const ym = `${y}-${pad(m)}`;
    const last = (y === 2026 && m === 12) ? 15 : 28;
    const day = (n) => `${ym}-${pad(Math.min(n, last))}`;
    if (!(y === 2026 && m === 12)) await add('income', 285000 + (m === 11 ? 140000 : 0), 'gehalt', m === 11 ? 'Gehalt inkl. Weihnachtsgeld' : 'Gehalt', day(28));
    const shops = ['Rewe', 'Aldi', 'Edeka', 'Wochenmarkt', 'Lidl'];
    for (let k = 0; k < 5; k++) {
      const dd = 2 + Math.floor(rnd() * (last - 2));
      await add('expense', 2500 + rnd() * 9000, 'lebensmittel', shops[k % shops.length], day(dd));
    }
    await add('expense', 4500 + rnd() * 3000, 'essen-gehen', rnd() > 0.5 ? 'Pizza mit Freunden' : 'Sushi', day(9 + Math.floor(rnd() * 5)));
    await add('expense', 6000 + rnd() * 2000, 'mobilitaet', 'Tanken', day(12));
    if (m % 3 === 0) await add('expense', 8999, 'kleidung', 'Winterjacke und Schuhe aus dem Sale bei Zalando (Rücksendung offen)', day(17));
    if (m === 8) await add('expense', 184550, 'urlaub', 'Sommerurlaub Italien', day(10));
    if (m === 5) await add('income', 34990, 'erstattungen', 'Steuererstattung', day(20));
    if (m === 4 && y === 2026) await add('expense', 1234567, 'mobilitaet', 'Neues Auto (Anzahlung)', day(6));
    if (m === 12 && y === 2025) await add('expense', 32000, 'geschenke-ausgaben', 'Weihnachtsgeschenke', day(20));
    if (m % 2 === 0) await add('income', 4500, 'verkaeufe', 'Kleinanzeigen', day(14));
  }
  // Daueraufträge (buchen rückwirkend bis heute)
  await r.saveRecurring({ type: 'expense', amountCents: 95000, categoryId: 'cat-wohnen', description: 'Miete', startDate: '2025-01-01', interval: 1, limit: null });
  await r.saveRecurring({ type: 'expense', amountCents: 2999, categoryId: 'cat-telefon', description: 'Handyvertrag', startDate: '2025-01-15', interval: 1, limit: null });
  await r.saveRecurring({ type: 'expense', amountCents: 38950, categoryId: 'cat-versicherungen', description: 'Kfz-Versicherung', startDate: '2025-01-31', interval: 12, limit: null });
  await r.saveRecurring({ type: 'expense', amountCents: 1399, categoryId: 'cat-abos', description: 'Streaming', startDate: '2025-02-03', interval: 1, limit: 12 });
  await r.saveRecurring({ type: 'income', amountCents: 25000, categoryId: 'cat-nebeneinkuenfte', description: 'Nachhilfe', startDate: '2025-03-05', interval: 3, limit: null });
  // Überstunden: 2025-01 bis 2026-11, Juni 2026 fehlt (Lücke), AZK-Auszahlungen
  const H = 3600;
  for (const [y, m] of months) {
    const ym = `${y}-${pad(m)}`;
    if (ym === '2026-06' || ym >= '2026-12') continue;
    const worked = Math.round((160 + (rnd() * 22 - 6)) * H / 60) * 60;
    const azk = (ym === '2025-12' || ym === '2026-09') ? 15 * H : 0;
    await d.saveHours(ym, { workedSec: worked, paidSec: 160 * H, azkSec: azk, note: ym === '2025-08' ? '3 Tage Urlaub' : '' });
  }
  await d.updateSettings({ hoursStartSec: 12.5 * H }, { silent: true });
  return { bookings: d.state.bookings.length, hours: d.state.hours.length, rec: d.state.recurring.length };
};
