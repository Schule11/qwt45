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

module.exports = { APP, BASE, ROOT, OUT };
