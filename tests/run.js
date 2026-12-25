#!/usr/bin/env node
// Alle Tests auf einmal. Startet einen kleinen Testserver – wie auf GitHub Pages liegt die App unter
// /qwt45/, unter / eine leere Seite derselben Adresse – und führt die Tests nacheinander aus.
//
// Aufruf (im Ordner der App):
//   node tests/run.js                 alle Tests (dauert etwa 2 Minuten)
//   node tests/run.js stunden ring    nur Dateien, deren Name eines der Wörter enthält
//
// Voraussetzung: Node.js und Playwright mit Chromium (in Claude-Code-Cloud-Sitzungen vorinstalliert).

const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const MOUNT = '/qwt45/';
const TIMEOUT_MS = 6 * 60 * 1000; // ein einzelner Test darf höchstens 6 Minuten brauchen

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.md': 'text/plain; charset=utf-8',
};

function send(res, status, type, body) {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(body);
}

/** Testserver starten; Port 8765 (oder PORT), sonst ein freier */
function startServer() {
  const server = http.createServer((req, res) => {
    const { pathname } = new URL(req.url, 'http://localhost');
    if (pathname === '/') {
      send(res, 200, MIME['.html'], '<!doctype html><meta charset="utf-8"><title>Testserver</title>');
      return;
    }
    if (pathname === MOUNT.slice(0, -1)) { res.writeHead(301, { Location: MOUNT }); res.end(); return; }
    if (!pathname.startsWith(MOUNT)) { send(res, 404, 'text/plain', 'nicht gefunden'); return; }
    let rel = decodeURIComponent(pathname.slice(MOUNT.length));
    if (rel === '' || rel.endsWith('/')) rel += 'index.html';
    const file = path.resolve(ROOT, rel);
    if (!file.startsWith(ROOT + path.sep) || file.split(path.sep).includes('.git')) { send(res, 403, 'text/plain', 'verboten'); return; }
    fs.readFile(file, (err, data) => {
      if (err) send(res, 404, 'text/plain', 'nicht gefunden');
      else send(res, 200, MIME[path.extname(file)] || 'application/octet-stream', data);
    });
  });
  return new Promise((resolve, reject) => {
    server.once('error', (err) => {
      if (err.code !== 'EADDRINUSE') { reject(err); return; }
      server.listen(0); // Port belegt: einen freien nehmen
    });
    server.on('listening', () => resolve(server));
    server.listen(Number(process.env.PORT) || 8765);
  });
}

/** Alle Testdateien in sinnvoller Reihenfolge: erst ohne Browser, dann Abläufe, zuletzt Layout */
function allTests() {
  const files = fs.readdirSync(__dirname).sort();
  return [
    ...files.filter((f) => f.endsWith('.mjs')).map((f) => ({ file: f, args: [] })),
    { file: 'check_imports.js', args: [] },
    ...files.filter((f) => /^test_.*\.js$/.test(f)).map((f) => ({ file: f, args: [] })),
    ...files.filter((f) => /^measure_.*\.js$/.test(f)).flatMap((f) => ['tief', 'flach'].map((d) => ({ file: f, args: ['check', d] }))),
  ];
}

function runOne({ file, args }, appUrl) {
  return new Promise((resolve) => {
    const started = Date.now();
    const child = spawn(process.execPath, [path.join(__dirname, file), ...args], {
      cwd: ROOT,
      env: { ...process.env, APP_URL: appUrl },
    });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    const timer = setTimeout(() => { out += '\n(abgebrochen: Zeitlimit überschritten)'; child.kill('SIGKILL'); }, TIMEOUT_MS);
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ file: [file, ...args.slice(1)].join(' '), ok: code === 0, out, secs: Math.round((Date.now() - started) / 1000) });
    });
  });
}

(async () => {
  const words = process.argv.slice(2).map((w) => w.toLowerCase());
  const tests = allTests().filter((t) => !words.length || words.some((w) => t.file.toLowerCase().includes(w)));
  if (!tests.length) { console.log('Keine passenden Tests gefunden.'); process.exit(1); }

  const server = await startServer();
  const appUrl = `http://localhost:${server.address().port}${MOUNT}`;
  console.log(`Testserver: ${appUrl}  ·  ${tests.length} Tests\n`);

  const results = [];
  for (const t of tests) {
    const r = await runOne(t, appUrl);
    results.push(r);
    console.log(`${r.ok ? '✔' : '✘'} ${r.file} (${r.secs} s)`);
    if (!r.ok) {
      // Fehlgeschlagene Prüfungen zeigen – sonst die letzten Zeilen der Ausgabe
      const fails = r.out.split('\n').filter((l) => /^FAIL|ABWEICHUNG|ZU BREIT|Fehler/.test(l));
      const show = fails.length ? fails : r.out.trim().split('\n').slice(-12);
      for (const line of show.slice(0, 20)) console.log(`    ${line}`);
    }
  }
  server.close();

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length} von ${results.length} Tests bestanden${failed.length ? ` – fehlgeschlagen: ${failed.map((r) => r.file).join(', ')}` : ''}.`);
  console.log(`Bilder und Downloads: ${path.relative(ROOT, path.join(__dirname, 'out'))}/`);
  process.exit(failed.length ? 1 : 0);
})().catch((err) => { console.error(err); process.exit(1); });
