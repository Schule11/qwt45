# Tests

Automatische Prüfungen der App: Rechnen, alle Abläufe im Browser (Playwright mit Chromium,
iPhone-Größe) und Messungen der Gestaltung. Zuletzt alle bestanden mit Version 1.24.1.
Alle Beträge, Stunden und Beschreibungen in den Tests sind erfunden – das Repository ist öffentlich, echte Zahlen gehören
nicht hinein.

## Ausführen

Im Ordner der App:

```bash
node tests/run.js
```

Das dauert etwa 2 Minuten. Einzelne Tests: Wörter aus dem Dateinamen angeben, z. B.

```bash
node tests/run.js stunden ring
```

`run.js` startet selbst einen kleinen Testserver: Wie auf GitHub Pages liegt die App unter `/qwt45/`,
unter `/` eine leere Seite derselben Adresse (für die Tests, die eine andere App am selben Ort nachstellen).
Bilder und Downloads der Tests landen in `tests/out/` (steht nicht im Repository).

**Voraussetzung:** Node.js und Playwright mit Chromium. In Claude-Code-Cloud-Sitzungen ist beides vorinstalliert,
sonst einmalig:

```bash
npm install playwright
```

```bash
npx playwright install chromium
```

Ein Test endet mit Fehlercode, sobald eine Prüfung fehlschlägt; `run.js` zeigt dann die betroffenen Zeilen
(`FAIL …`). Die Zeit ist in den meisten Tests fest eingestellt (meist 15.12.2026), damit die Ergebnisse jeden
Tag gleich sind. Tests für Inhalte und Abläufe laufen mit „Bewegung reduzieren“ (`CALM`), damit sie nie die alte Seite lesen, die
gerade hinausgleitet; die Bewegung selbst prüfen `test_motion.js` und `test_saldo_animation.js`.

## Was geprüft wird

**Ohne Browser**

| Datei | Prüft |
|---|---|
| `test_parse.mjs` | Stunden lesen und anzeigen: Std.:Min., Kommazahl, Rechnen in Sekunden, zwei Nachkommastellen |
| `test_azk_unit.mjs` | Überstunden-Stand mit AZK-Auszahlungen (Beispiele und 500 Zufallsverläufe) |
| `test_recurring_unit.mjs` | Zeitplan der Daueraufträge (Monatsende, Schaltjahr, Rhythmus-Texte) |
| `check_imports.js` | Jeder Import existiert, jede Datei aus `js/` und `css/` steht in der Liste des Service Workers (`sw.js`) |

**Abläufe im Browser**

| Datei | Prüft |
|---|---|
| `test_separation.js` | Getrennt von der Hundeschule-App am selben Ort: eigene Datenbank, eigener Cache (Version und Dateiliste aus `sw.js`) |
| `test_core.js` | Grundablauf: Buchungen anlegen, Liste, Filter, Bearbeiten, Monat und Jahr, Ring, Export, Backup |
| `test_hours.js` | Überstunden: Monat erfassen, Vorschlag, Lücke, Bearbeiten, Löschen, Übertrag, Export, zweites Gerät |
| `test_hourszero.js` | Farben der Stunden: angezeigte 0,00 Std. ohne Plus- oder Minusfarbe; PDF der Überstunden ganz in Schwarz |
| `test_hoursform.js` | Monat erfassen im Detail: Getipptes bleibt beim Monatswechsel, Rückfrage, Hinweise am Feld, Jahr nach dem Speichern; leeres Jahr, Ausrichtung der Liste, Jahressummen im PDF |
| `test_azk.js` | AZK-Auszahlung: Vorschau, Stand, Monatsliste, Jahr, CSV/PDF, alte und neue Backups |
| `test_recurring.js` | Daueraufträge: anlegen, nachtragen, von selbst buchen, ändern, beenden, löschen |
| `test_newyear.js` | Jahreswechsel, während die App offen ist (mit und ohne fälligen Dauerauftrag); 0,00 € ohne Vorzeichen und Farbe; „1 Buchung“ in der Einzahl |
| `test_catlist.js` | Kategorie-Auswahl im Formular (zuletzt benutzte oben) |
| `test_migration.js` | Übernahme von Daten älterer Versionen (Minuten → Sekunden) |
| `test_caticons.js` | Kategorie-Symbole: Auswahl, Vorschlag nach Name, Anzeige |
| `test_catcolors.js` | Farben der Kategorien: jede ihre eigene, überall dieselbe (Listen, Formular, Ringe), ändern, Vorschlag, ältere Kategorien, Backup, Lesbarkeit |
| `test_noreceipt.js` | Ohne Belegfotos; alte Fotos bleiben im Backup |
| `test_accent.js` | Akzentfarben hell und dunkel |
| `test_design.js` | Design „Flach“ oder „Tief“: umschalten, Neustart ohne Aufflackern, Farbe der Statusleiste, runde Knöpfe, Lesbarkeit in allen Akzentfarben |
| `test_share.js` | Teilen/Sichern nur mit der Datei (Backup, Exporte) |
| `test_year.js` | Reiter Jahr: Monate, Diagramm öffnet den Monat, beide Ringe |
| `test_bookinglist.js` | Buchungsliste: je Monat die neuesten fünf, „Alle … anzeigen“, Suche |
| `test_heads.js` | Überschriften im Kasten; Symbole nur auf der Übersicht |
| `test_avg.js` | Ø pro Monat im Reiter Jahr |
| `test_gaps.js` | Hinweis auf fehlende Überstunden-Monate nur bei Lücken |
| `test_ovcards.js` | Kästen der Übersicht ein- und ausblenden |
| `test_recenthead.js` | „Zuletzt erfasst“ mit › wie die anderen Kästen; Buchungen dort nur als Text, überall sonst mit Symbol |
| `test_durchsicht_1.js` | Verbesserungen 1.16 (Stunden im Januar, Änderungen seit dem Backup, Saldo-Farben, Suche in einem Kasten …) |
| `test_durchsicht_2.js` | Verbesserungen 1.17 (Export Stunden, zwei Nachkommastellen, Sortieren, Kategorie-Auswahl, Ringfarben im Dunkeln …) |
| `test_saldo_animation.js` | Übersicht nach einer Buchung: nur die Ziffern des Saldos rollen, Dauer je nach Betrag – und wann sich nichts bewegen darf |
| `test_motion.js` | Bewegung: Richtung beim Seitenwechsel und Blättern, Fenster, Listen, Diagramme, schnelles Weitertippen, Schieber genau hinter dem Knopf – und dass sich beim Start, beim Speichern und mit „Bewegung reduzieren“ nichts bewegt |
| `test_ring.js` | Ring in der Reihenfolge der Liste; Summe in der Mitte in ganzen Euro, rot/grün |

**Gestaltung messen** (jeweils in beiden Designs: `… check tief` und `… check flach`)

| Datei | Prüft |
|---|---|
| `measure_heads.js` | Abstand Überschrift → erster Inhalt überall 14–18 px, keine Linie darunter |
| `measure_gaps.js` | Gleicher Abstand zwischen allen Kästen (flach 16 px, tief 18 px) |
| `measure_lines.js` | Trennlinien eingerückt (nicht bis zum Rand des Kastens) |
| `measure_overflow.js` | Auf dem kleinsten iPhone (320 px) ragt nichts über den Rand |

**Hilfsdateien:** `run.js` (Startskript mit Testserver), `lib.js` (Adresse der App, Ordner für Bilder, `CALM`: ohne Bewegung),
`seed.js` (realistische Beispieldaten über knapp zwei Jahre).

## Neue Version

Bei jeder Änderung an der App `APP_VERSION` (js/config.js) und `VERSION` (sw.js) erhöhen – die Tests lesen die
Version selbst aus `sw.js`. Neue Dateien unter `js/` und `css/` gehören in die Liste in `sw.js`; das prüft `check_imports.js`.
