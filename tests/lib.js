// Gemeinsame Einstellungen der Tests.
// APP: Adresse der App – setzt das Startskript run.js (eigener Testserver); ohne run.js gilt
//      http://localhost:8765/qwt45/ (z. B. mit einem eigenen Server, der den App-Ordner unter /qwt45/ zeigt).
// BASE: dieselbe Adresse ohne Pfad (unter / liegt eine leere Seite – für Tests mit anderen Apps am selben Ort).
// ROOT: Ordner der App. OUT: Bilder und Downloads der Tests (tests/out, nicht im Repository).
const fs = require('fs');
const path = require('path');

const APP = process.env.APP_URL || 'http://localhost:8765/qwt45/';
const BASE = new URL(APP).origin;
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });

/** Messungen der Gestaltung laufen je Design einmal: „… check flach“ stellt vor dem Laden das flache ein (Standard: tief) */
const DESIGN = process.argv[3] === 'flach' ? 'flach' : 'tief';
const useDesign = (page) => page.addInitScript((d) => { if (d === 'flach') localStorage.setItem('haushaltsbuch.design', d); }, DESIGN);

/**
 * Für newContext: „Bewegung reduzieren“ einschalten. Damit laufen alle Tests, die Inhalte und Abläufe prüfen – sonst
 * lesen sie womöglich noch die alte Seite, die gerade hinausgleitet. Die Bewegung prüfen test_motion.js und
 * test_saldo_animation.js.
 */
const CALM = { reducedMotion: 'reduce' };

module.exports = { APP, BASE, ROOT, OUT, DESIGN, useDesign, CALM };
