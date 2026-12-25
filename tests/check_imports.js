// Prüft statisch: Gibt es jeden importierten Namen im Zielmodul? Gibt es jede importierte Datei?
const fs = require('fs');
const path = require('path');

const root = process.argv[2] || path.resolve(__dirname, '..'); // Standard: der Ordner der App
const files = [];
(function walk(dir) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walk(p);
    else if (p.endsWith('.js')) files.push(p);
  }
})(path.join(root, 'js'));

const exportsOf = (file) => {
  const src = fs.readFileSync(file, 'utf8');
  const names = new Set();
  for (const m of src.matchAll(/export\s+(?:async\s+)?(?:function\*?|const|let|class)\s+([A-Za-z_$][\w$]*)/g)) names.add(m[1]);
  for (const m of src.matchAll(/export\s*\{([^}]*)\}/g)) {
    for (const part of m[1].split(',')) {
      const n = part.trim().split(/\s+as\s+/).pop().trim();
      if (n) names.add(n);
    }
  }
  return names;
};

let problems = 0;
const used = new Map(); // file -> Set(names imported by others)
for (const file of files) {
  const src = fs.readFileSync(file, 'utf8');
  for (const m of src.matchAll(/import\s*(?:\{([^}]*)\}|\*\s+as\s+\w+)\s*from\s*'([^']+)'/g)) {
    const target = path.resolve(path.dirname(file), m[2]);
    if (!fs.existsSync(target)) { console.log(`FEHLT: ${path.relative(root, file)} importiert ${m[2]}`); problems++; continue; }
    if (!m[1]) continue;
    const ex = exportsOf(target);
    for (const part of m[1].split(',')) {
      const n = part.trim().split(/\s+as\s+/)[0].trim();
      if (!n) continue;
      if (!used.has(target)) used.set(target, new Set());
      used.get(target).add(n);
      if (!ex.has(n)) { console.log(`FEHLT: ${n} in ${m[2]} (importiert von ${path.relative(root, file)})`); problems++; }
    }
  }
  for (const m of src.matchAll(/export\s*\{[^}]*\}\s*from\s*'([^']+)'/g)) {
    const target = path.resolve(path.dirname(file), m[1]);
    if (!fs.existsSync(target)) { console.log(`FEHLT: ${path.relative(root, file)} re-exportiert ${m[1]}`); problems++; }
  }
}

// Ungenutzte Exporte (Hinweis, kein Fehler)
for (const file of files) {
  const ex = exportsOf(file);
  const u = used.get(file) || new Set();
  const src = fs.readFileSync(file, 'utf8');
  const unused = [...ex].filter((n) => !u.has(n) && !/\* as /.test(src));
  if (unused.length && !file.endsWith('app.js')) console.log(`ungenutzt in ${path.relative(root, file)}: ${unused.join(', ')}`);
}
// sw.js-Liste mit Dateien vergleichen
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const listed = [...sw.matchAll(/^\s*'([^']+)',$/gm)].map((m) => m[1]);
for (const f of listed) if (!fs.existsSync(path.join(root, f))) { console.log(`sw.js: Datei fehlt: ${f}`); problems++; }
const css = fs.readdirSync(path.join(root, 'css')).map((f) => `css/${f}`);
for (const f of [...files.map((f) => path.relative(root, f)), ...css]) if (!listed.includes(f)) { console.log(`sw.js: nicht in der Liste: ${f}`); problems++; }
console.log(problems ? `${problems} Problem(e)` : 'Importe und sw.js-Liste OK');
process.exit(problems ? 1 : 0);
