# Haushaltsbuch

Eine kleine App für den eigenen Haushalt mit zwei Aufgaben:

1. **Einnahmen und Ausgaben** des Alltags erfassen – und für jeden Monat und jedes Jahr sehen,
   was hereinkam, was ausgegeben wurde und wohin das Geld ging.
2. **Überstunden** im Blick behalten: Je Monat trägst du die tatsächlich gearbeiteten und die ausbezahlten
   Stunden ein, die App zeigt dir jederzeit, wie viele Überstunden du noch hast.

- läuft im Browser und lässt sich auf dem iPhone wie eine App installieren
- funktioniert auch ohne Internet
- **alle Daten bleiben auf deinem Gerät**: kein Server, keine Anmeldung, keine Kosten

**Adresse der App:** https://schule11.github.io/qwt45/

> Die App ist aus der Hundeschule-App (`Schule11/hundeschule`) entstanden und ist jetzt eine eigenständige App
> mit eigenem Speicher. Die beiden Apps sehen gegenseitig keine Daten (siehe unten „Getrennt von anderen Apps“).

---

## 1. App auf dem iPhone installieren

1. Die Adresse oben in **Safari** öffnen.
2. Auf das **Teilen-Symbol** tippen (Quadrat mit Pfeil nach oben, bei neuem iOS erst auf „•••“).
3. **Zum Home-Bildschirm** wählen und dann **Hinzufügen**. Unter dem Symbol steht „Haushalt“.
4. Ab jetzt die App immer über das Symbol auf dem Home-Bildschirm öffnen.

> **Wichtig:** Die installierte App hat ihren **eigenen Speicher**, getrennt vom Safari-Tab.
> Trage alles nur in der installierten App ein.
>
> **Löschst du die App vom Home-Bildschirm, löscht das iPhone auch ihre Daten.**
> Mach deshalb vorher immer ein Backup (Abschnitt 4).

## 2. Einnahmen und Ausgaben

| Bereich | Was du dort machst |
|---|---|
| **+ (runder Knopf neben der Menüleiste)** | Neue Buchung: Ausgabe oder Einnahme, Betrag, Kategorie, Beschreibung, Datum – darunter der Schalter für einen Dauerauftrag (diese Reihenfolge gilt auch beim Bearbeiten). Oben rechts ✓ speichert, ✕ bricht ab. |
| **Übersicht** | Einnahmen, Ausgaben und Saldo für den aktuellen Monat und das gewählte Jahr, dazu dein Überstunden-Stand und die zuletzt erfassten Buchungen. Jeder Kasten hat oben rechts ein ›: Monat und Jahr öffnen die Auswertung, Überstunden den Reiter Stunden, „Zuletzt erfasst“ alle Buchungen (die einzelnen Buchungen darin lassen sich weiterhin direkt antippen). Welche dieser Kästen erscheinen, stellst du unter *Einstellungen → Übersicht* ein (Schalter je Kasten; der Hinweis auf fehlende Überstunden-Monate gehört zum Kasten Überstunden). Überall gilt – auch in den Einstellungen und bei den Daueraufträgen: Jeder Kasten trägt seine Überschrift oben im Kasten, groß und fett (z. B. „Dezember 2026“, „Wohin ging das Geld?“, „Datensicherung“). Ein Symbol davor gibt es nur auf der Übersicht, wo die Kästen in verschiedene Bereiche führen |
| **Menüleiste unten** | Drei Reiter: Übersicht, Finanzen, Stunden – daneben der **+**-Knopf |
| **Finanzen** | Oben der Umschalter **Buchungen \| Monat \| Jahr**. *Buchungen:* alle Buchungen nach Monaten (mit Saldo je Monat), jede mit kurzem Datum samt Wochentag (z. B. „Di., 15.12.“ – das Jahr steht in der Überschrift); ab sieben Buchungen zeigt ein Monat zuerst die neuesten fünf, der Rest steht hinter **„Alle … anzeigen“** (mit Suche oder Filter erscheinen immer alle Treffer). Oben die **Suche** und daneben der **Filter-Knopf** (Art, Zeitraum, Kategorie); aktive Filter stehen als kleine Schilder unter der Suche und lassen sich dort mit ✕ entfernen, der Knopf zeigt ihre Anzahl. Mit Suche oder Filter stehen alle Treffer in **einem Kasten**: oben die Anzahl und ihre Summe, darunter die Monate als Zwischenzeilen (mit Monatssumme, wenn es dort mehrere Treffer gibt). Antippen zum Bearbeiten oder Löschen. Oben rechts (⟲) die **Daueraufträge**. *Monat:* mit ‹ › blättern, Ergebnis, Ring **„Wohin ging das Geld?“** mit den Ausgaben-Kategorien und Ring **„Woher kam das Geld?“** mit den Einnahmen-Kategorien (jede Kategorie mit fester Farbe, das Symbol in der Liste zeigt sie). *Jahr:* Ergebnis mit **Exportieren** (PDF, CSV), Diagramm „Einnahmen & Ausgaben“ je Monat (eine Säule antippen öffnet den Monat – die genauen Werte stehen dann dort), Liste der Monate mit ihrem Saldo (grün = Plus, rot = Minus; antippen öffnet den Monat), Ring und Kategorien. **Ø pro Monat:** im Jahreskasten für den Saldo und bei jeder Kategorie unter dem Betrag (z. B. „Ø 230 € mtl.“, ganze Euro). Die Kategorien zeigen ihre Beträge in ganzen Euro (im Monat wie im Jahr, passend zur Summe in der Ring-Mitte) – so bleiben Name und Betrag auch bei Jahressummen ab 10.000 € in einer Zeile. Auf den Cent genau stehen die Beträge in der Buchungsliste (Kategorie antippen) und im Export. Gemittelt wird über die Monate des Jahres ab der ersten Buchung überhaupt – im laufenden Jahr bis zum aktuellen Monat; wer z. B. im September angefangen hat, sieht für dieses Jahr den Schnitt über 4 Monate. Lange Kategorienlisten (ab 7) zeigen erst die fünf größten, der Rest steht hinter **„Alle … anzeigen“** |
| **Einstellungen** (Zahnrad oben rechts) | Kategorien (Einnahmen, Ausgaben), **Daueraufträge** (wie ⟲ in Finanzen), Überstunden (Übertrag), Backup, **Übersicht** (welche Kästen dort erscheinen – wird mit dem Backup gesichert), Darstellung: hell/dunkel, **Design** (Flach oder Tief) und **Akzentfarbe** (Blau-Lila, Ozean, Petrol, Beere, Bernstein, Graphit) – gilt für dieses Gerät (das App-Symbol auf dem Home-Bildschirm bleibt Blau-Lila) |

- **Saldo** = Einnahmen minus Ausgaben. Überall gleich: ein Plus grün, ein Minus rot (Übersicht, Monat, Jahr, Monatsköpfe der Buchungen, Ø pro Monat).
- **Mehr oder weniger?** Nach dem Eintragen, Ändern oder Löschen einer Buchung rollen auf der Übersicht (Monat und Jahr)
  die Ziffern des **Saldos** zum neuen Wert: nach oben bei mehr Geld, nach unten bei weniger; die linken kommen zuerst zur
  Ruhe. Je größer die Änderung, desto länger: bis 1 € eine Sekunde, 10 € zwei, 100 € drei, ab 1.000 € vier Sekunden.
  Buchungen, die du unter Finanzen einträgst, rollen beim nächsten Wechsel auf die Übersicht zusammen. Beim Öffnen der App, beim Wechseln der Reiter und bei von selbst gebuchten Daueraufträgen rollt
  nichts, ebenso wenn am iPhone „Bewegung reduzieren“ eingeschaltet ist.
- **Bewegung:** Seiten gleiten kurz in die Richtung, in die man geht – Reiter, Buchungen/Monat/Jahr und ‹ › seitlich, die
  Einstellungen von rechts, Formulare von unten. Listen klappen weich auf und zu, Ring und Säulen zeichnen sich auf. Man kann sofort
  weitertippen. Am iPhone abschalten: Einstellungen → Bedienungshilfen → Bewegung → „Bewegung reduzieren“.
- Neue Buchungen starten als **Ausgabe** (das Häufigste im Alltag); die zuletzt gewählte Art merkt sich die App.
- **Kategorien** sind vorbelegt (z. B. Gehalt, Lebensmittel, Miete & Wohnen) und unter *Einstellungen → Kategorien*
  frei änderbar: umbenennen, Farbe und Symbol wählen, neue anlegen, löschen (die Buchungen wandern dann in eine
  andere Kategorie). Die Liste zeigt die Namen in voller Länge; zum Umsortieren oben rechts **Sortieren** tippen –
  dann erscheinen Pfeile, **Fertig** beendet das Sortieren.
- **Farben:** Jede Kategorie hat ihre eigene Farbe (z. B. Lebensmittel Grün, Miete & Wohnen Blau, Strom & Nebenkosten Gelb,
  Gesundheit & Pflege Rot, Sonstiges Grau) – alle als Verlauf in der Machart von Blau-Lila. Sie ist überall dieselbe: beim
  Eintragen, in der Buchungsliste, bei den Daueraufträgen und im Ring. Ändern: *Einstellungen → Kategorien*, Kategorie antippen,
  eine der 20 Farben wählen. Hat eine andere Kategorie die Farbe schon, steht das darunter (doppelt ist erlaubt). Neue Kategorien
  bekommen von selbst eine Farbe, die noch frei ist und zum Symbol passt. Die Akzentfarbe ändert die Farben der Kategorien nicht.
- **Symbole:** Jede Kategorie hat ein kleines Symbol im Stil des App-Symbols, auf dem Verlauf in ihrer Farbe. Es
  steht in der Kategorie-Auswahl beim Eintragen, vor jeder Buchung (Finanzen → Buchungen), bei den Daueraufträgen und in
  der Auswertung. Auf der Übersicht zeigt „Zuletzt erfasst“ nur Text – dort steht ein Symbol nur neben der Überschrift.
  Beim Anlegen einer Kategorie schlägt die App ein passendes Symbol zum Namen vor (z. B. „Haustier“ → Pfote,
  „Tanken“ → Zapfsäule); antippen kannst du jedes der rund 65 Symbole aus der Auswahl darunter.
  Im Formular klappt die Kategorie-Auswahl in voller Länge auf (ohne eigene kleine Scroll-Fläche); die zuletzt
  benutzten Kategorien stehen ganz oben, eine Linie trennt sie vom Rest. Nach der Auswahl schließt sich die
  Tastatur, damit du gleich speichern kannst (die Beschreibung ist freiwillig).
- Ein Tipp auf eine Kategorie (Finanzen → Monat oder Jahr) zeigt alle Buchungen dieser Kategorie im gewählten Monat bzw. Jahr.
- **Ringe „Wohin ging das Geld?“ und „Woher kam das Geld?“:** Jedes Ringteil hat die feste Farbe seiner Kategorie, gleich in jedem
  Monat und Jahr; die Symbole in der Liste darunter sind zugleich die Legende. Die Teile stehen im Uhrzeigersinn ab 12 Uhr in derselben Reihenfolge wie die Liste darunter (größter Betrag
  zuerst). In der Mitte steht die Summe in ganzen Euro – rot bei den Ausgaben, grün bei den Einnahmen. Ein Tipp auf den Ring zeigt in
  der Mitte Name, Betrag und Anteil; die Liste darunter nennt alle Kategorien mit ihren Beträgen in ganzen Euro.

### Daueraufträge (wiederkehrende Zahlungen)

Für gleichbleibende Zahlungen wie Miete, Krankenversicherung, Abos oder das Gehalt:

1. **+** tippen, Betrag, Kategorie, Beschreibung und Datum eingeben und darunter bei **Dauerauftrag** den Schalter **„Regelmäßig wiederholen“** einschalten
   (oder *Finanzen* → oben rechts ⟲ *Daueraufträge* → *Neuer Dauerauftrag*).
2. **Rhythmus** wählen: monatlich, vierteljährlich, halbjährlich oder jährlich.
3. **Endet:** *Unbegrenzt* oder *Nach Anzahl Zahlungen* (z. B. 24 – die App zeigt, wann die letzte Zahlung ist).
4. **Erste Zahlung am:** Dieses Datum legt auch den Tag fest, an dem jedes Mal gebucht wird. Gibt es den Tag in einem
   Monat nicht (z. B. der 31.), wird am Monatsende gebucht.

So funktioniert es:

- Die App bucht fällige Zahlungen **automatisch beim Öffnen** (ohne Server geht es nicht zu einer festen Uhrzeit).
  War die App ein paar Tage zu, werden verpasste Termine nachgeholt; ein kurzer Hinweis zeigt, was gebucht wurde.
- Liegt die erste Zahlung in der Vergangenheit, fragt die App, ob die vergangenen Termine **nachgetragen** werden sollen.
- Die Liste der Daueraufträge zeigt je Auftrag Rhythmus, Kategorie und nächste Zahlung; ein Ende steht nur bei begrenzten
  Aufträgen da („noch 3 Zahlungen“).
- Gebuchte Zahlungen sind normale Buchungen (mit kleinem ⟲-Symbol) – du kannst sie einzeln ändern oder löschen;
  eine gelöschte Zahlung wird nicht noch einmal angelegt.
- **Ändern** (z. B. Mieterhöhung): *Finanzen* → oben rechts ⟲ *Daueraufträge* → antippen. Die Änderung gilt ab der
  „nächsten Zahlung“, bereits gebuchte Zahlungen bleiben unverändert. Auch aus einer gebuchten Zahlung kommst du
  über „Dauerauftrag bearbeiten“ dorthin.
- **Beenden** stoppt weitere Zahlungen; **Löschen** entfernt den Dauerauftrag – gebuchte Zahlungen bleiben jeweils erhalten.

## 3. Überstunden

Unten in der Menüleiste auf **Stunden** tippen. Auf diesem Bildschirm erfasst der **+**-Knopf einen Monat
(statt einer Buchung).

1. **Monat erfassen:** Monat wählen und laut Lohnabrechnung eintragen:
   - die **tatsächlich gearbeiteten** Stunden als **Stunden und Minuten** in zwei Feldern (z. B. 172 Std. 47 Min.);
     darunter zeigt die App gleich die Kommazahl dazu (= 172,78 Std.),
   - die **ausbezahlten** Stunden als **Kommazahl** wie auf der Abrechnung (z. B. 172,78; ohne die Auszahlung vom
     Arbeitszeitkonto),
   - die Stunden, die **vom Arbeitszeitkonto (AZK) ausbezahlt** wurden, ebenfalls als Kommazahl – steht auf der
     Lohnabrechnung als eigener Posten „AZK“; leer lassen, wenn nichts ausbezahlt wurde,
   - optional eine Notiz (z. B. „3 Tage Urlaub“).
   Die App schlägt den Monat nach dem zuletzt erfassten vor und übernimmt die ausbezahlten Stunden vom
   letzten erfassten Monat – bitte mit der Lohnabrechnung vergleichen. Eine Lücke schlägt sie nicht vor (sie kann
   gewollt sein); nachtragen geht über den Hinweis „… noch nicht erfasst“.
2. Schon beim Tippen zeigt das Formular die **Überstunden des Monats**, die **AZK-Auszahlung** und den **Stand danach**.

So rechnet die App:

- **Überstunden des Monats** = gearbeitet − ausbezahlt
- **Stand** = Übertrag + alle Überstunden − alle AZK-Auszahlungen
  (je Monat ändert sich der Stand also um gearbeitet − ausbezahlt − AZK)
- **Freizeitausgleich** (Überstunden abgebaut): Du hast weniger gearbeitet als ausbezahlt – der Stand sinkt von selbst.
- **Überstunden vom AZK ausbezahlt:** Im Feld „Vom AZK ausbezahlt“ eintragen – der Stand sinkt um diese Stunden.
  Monate, die vor diesem Feld erfasst wurden, zählen mit 0 AZK und bleiben unverändert.
- **Übertrag:** Hattest du schon Überstunden, bevor du hier Monate erfasst? Trag den Stand unter
  *Einstellungen → Überstunden* als Kommazahl ein (Minusstunden mit Minus davor, z. B. `-4,25`).

**Angezeigt** wird alles als Kommazahl (wie auf der Abrechnung), immer mit zwei Nachkommastellen (160,00 · 13,30 · 3,68):
8:56 erscheint als 8,93 Std., 5:25 als 5,42 Std. **Gerechnet** wird intern exakt in Sekunden (1 Minute = 60 s, 0,01 Std. = 36 s) –
so passen Stunden:Minuten und Kommazahlen genau zusammen, und gerundet wird erst bei der Anzeige.
Beispiel: 8:56 gearbeitet und 8,93 ausbezahlt ergeben 12 Sekunden Unterschied (angezeigt 0,00 Std.); über 20 solche
Tage summieren sich diese korrekt auf 4 Minuten (+0,07 Std.).

Der Bildschirm (Titel „Stunden“ wie der Reiter) zeigt den aktuellen Stand, je Jahr die Summen (gearbeitet,
ausbezahlt, Überstunden, vom AZK ausbezahlt, Übertrag aus dem Vorjahr, Stand am Jahresende), ein Diagramm (Säulen für Plus und Minus; ein schmaler grüner
Strich heißt: erfasst, aber ausgeglichen – nicht erfasste Monate bleiben leer; ein Tipp auf einen Monat zeigt darunter
seine Rechnung) und alle Monate – je Monat kurz
„gearbeitet − ausbezahlt“ (z. B. „163,68 − 160,00“), rechts die Überstunden, eine AZK-Auszahlung und der Stand danach.
Ganz unten steht **„So rechnet die App“** – eingeklappt, ein Tipp auf die Überschrift klappt die Erklärung auf.
Das Jahr wechselst du mit ‹ › wie unter Finanzen. Angezeigt wird zuerst das Jahr des zuletzt erfassten Monats – im
Januar also noch das Vorjahr, bis du den ersten Monat des neuen Jahres erfasst hast. **Fehlt ein Monat zwischen
zwei erfassten Monaten** (Lücke), erscheint ein Hinweis – auch auf der Übersicht; ein Tipp darauf öffnet genau diesen Monat.
Monate nach dem zuletzt erfassten meldet die App nicht – die trägst du ja oft erst später nach. Einen Monat korrigierst oder löschst
du, indem du ihn in der Liste antippst.

**Export:** Im Kasten „Aktueller Stand“ unten rechts **Exportieren** (wie unter Finanzen → Jahr): alle Monate mit
Überstunden, AZK-Auszahlung und Stand als **PDF** (z. B. für ein Gespräch mit dem Arbeitgeber) oder **CSV**.

## 4. Backup (bitte regelmäßig!)

Deine Daten liegen nur auf dem Handy. Die App erinnert dich regelmäßig an ein Backup
(einstellbar unter *Einstellungen → An Backup erinnern*). Unter *Einstellungen → Datensicherung* steht, was sich seit dem
letzten Backup geändert hat („Seitdem: 3 neu, 1 geändert, 2 gelöscht“ – Buchungen, Überstunden, Daueraufträge,
Kategorien und Einstellungen). Bucht ein Dauerauftrag von selbst, zählt nur die neue Buchung. Unter *Einstellungen → App*
steht, ob das System den Speicher **dauerhaft** zusagt; steht dort „nicht garantiert“, darf das iPhone die Daten bei
knappem Speicher löschen – umso wichtiger sind Backups.

**Backup erstellen:** *Einstellungen → Backup erstellen → Sichern …* und im Teilen-Menü
**In Dateien sichern → iCloud Drive** wählen. Die Datei heißt z. B. `haushaltsbuch-backup-2026-11-22.json` und
enthält alle Buchungen, Daueraufträge, Überstunden, Kategorien und Einstellungen. (Belegfotos gibt es seit Version 1.5.0
nicht mehr; falls aus früheren Versionen welche gespeichert sind, bleiben sie im Backup erhalten.)

**Backup einspielen** (neues Handy, nach Neuinstallation, am Laptop): *Einstellungen → Backup einspielen*.
**Zusammenführen** (empfohlen): Neues kommt dazu, nichts wird doppelt, das jeweils Neuere gilt.
**Alles ersetzen**: Die Daten auf diesem Gerät werden durch das Backup ersetzt.

Backups der Hundeschule-App lassen sich hier nicht einspielen (und umgekehrt) – die App erkennt sie und sagt Bescheid.

## 5. Updates

Neue Versionen werden in dieses GitHub-Repository hochgeladen. Die App holt sie sich beim nächsten Öffnen
von selbst und zeigt kurz „App aktualisiert“ an. Deine Daten bleiben dabei erhalten.
Falls nichts passiert: die App im App-Umschalter wegwischen und neu öffnen.

Ein **neues App-Symbol** übernimmt das iPhone nicht von selbst: Zuerst in der alten App ein Backup machen, dann
die App über Safari neu zum Home-Bildschirm hinzufügen. Fehlen in der neuen App die Daten, das Backup dort
einspielen. Erst danach das alte Symbol löschen, denn mit dem Symbol löscht das iPhone auch dessen Daten.

## 6. Am Laptop lokal starten (optional)

Nur nötig, wenn du am Code etwas ausprobieren willst. Im Terminal im Projektordner:

```bash
python3 -m http.server 8000
```

Dann im Browser http://localhost:8000 öffnen. Beenden mit `Strg + C`.
(Ein Doppelklick auf `index.html` reicht nicht, weil Browser Offline-Modus und Datenbank nur über eine
Webadresse erlauben.)

---

## Für später: Aufbau des Codes

Reines HTML, CSS und JavaScript, ohne Build-Werkzeuge und ohne fremde Bibliotheken.

| Datei | Inhalt |
|---|---|
| `index.html`, `css/app.css` | Grundgerüst und Gestaltung (Farben als Variablen, hell/dunkel; Akzentfarben als `[data-accent]`-Blöcke mit Verläufen `--fill-…`, Liste der Namen in `js/ui.js`) |
| `css/kategorien.css`, `js/catColors.js` | Farben der Kategorien: Farbwerte hell/dunkel (`--c-…`, je Farbe Mitte und beide Enden des Verlaufs) sowie Namen, Vorbelegung und Vorschlag. Eine Kategorie speichert in `color` nur den Namen; Elemente mit `data-color` bekommen daraus `--c`, `--c-a`, `--c-b` |
| `css/tiefe.css` | Design „Tief“ (Standard): liegt als zweite Schicht über `app.css` und gilt nur mit `<html data-tief>`. Drei Höhen: eingelassen, erhaben, schwebend; Schatten immer neutral. Ohne das Attribut bleibt das flache Design |
| `js/app.js` | Start, Navigation, +-Knopf, Updates |
| `js/config.js` | App-Kennung (`APP_ID`), Version, Backup-Format |
| `js/db.js` | Datenbank im Browser (IndexedDB), Versionen und Umbauten |
| `js/data.js` | Buchungen, Kategorien, Überstunden, Einstellungen; Beträge immer in **Cent**, Stunden in **Sekunden** (ganze Zahlen) |
| `js/defaults.js` | Vorbelegte Kategorien und Einstellungen; Liste der Kästen der Übersicht (`OVERVIEW_CARDS`, gespeichert werden nur die ausgeblendeten in `overviewHidden`) |
| `js/recurring.js` | Daueraufträge: Zeitplan (Tag im Monat, Monatsende, Rhythmus, Anzahl), fällige Zahlungen buchen, ändern, beenden |
| `js/hours.js` | Überstunden: Rechnen in Sekunden (Stand, Jahre, fehlende Monate), Eingabe lesen (Std.:Min. bzw. Kommazahl `172,78`), Anzeige als Kommazahl |
| `js/yearReport.js`, `js/exports.js`, `js/pdf.js` | Auswertung je Monat/Jahr, CSV, PDF (auch für Überstunden) |
| `js/backup.js` | Backup erstellen, prüfen, zusammenführen |
| `js/notices.js` | Backup-Erinnerung und „seit dem Backup geändert“ (neu, geändert, gelöscht) |
| `js/motion.js`, `css/bewegung.css` | Bewegung: Seitenwechsel (`swap`), Fenster (`showSheet`, `hideSheet`), Listen (`resize`), Diagramme. Die alte Seite gleitet als Bild hinaus (`.ghost`), die neue ist sofort bedienbar; ändern sich nur Daten, bewegt sich nichts. Der Schieber der Umschalter steht in `css/app.css` |
| `js/views/*.js` | Die Bildschirme (`finances.js`: Reiter „Finanzen“ mit Buchungsliste `bookings.js` und Auswertung `report.js`; `recurringList.js`: Daueraufträge; `hours.js`: Überstunden und Formular „Monat erfassen“; `form.js`: Buchung und Dauerauftrag) |
| `js/views/saldoMotion.js` | Übersicht: Ziffern des Saldos rollen nach einer Buchung zum neuen Stand, Dauer je nach Betrag |
| `js/views/charts.js` | Diagramme (SVG, ohne Bibliothek; Farben in `css/app.css` als `--chart-…`) |
| `js/views/catIcons.js` | Kategorie-Symbole (Linien, Raster 24 × 24), Gruppen der Auswahl, Vorschlag nach Name. Eine Kategorie speichert ihr Symbol in `icon`; fehlt es, gilt das Standard-Symbol aus `js/defaults.js` bzw. ein passendes zum Namen |
| `sw.js` | Offline-Modus (Liste aller Dateien) |
| `icons/` | App-Symbol: Geldbörse auf Verlauf Blau → Lila. Vorlage ist `icon.svg`, daraus werden die PNG-Dateien in den Größen 512, 192, 180 und 32 erzeugt |
| `tests/` | Automatische Tests (Rechnen, alle Abläufe im Browser, Messungen der Gestaltung). Alle auf einmal: `node tests/run.js` – Anleitung und Übersicht in `tests/README.md` |

Überstunden werden je Monat mit fester ID `h-JJJJ-MM` gespeichert. So entsteht beim Zusammenführen zweier Geräte
nie ein Monat doppelt – es gilt der zuletzt geänderte. Ebenso bekommt jede Zahlung aus einem Dauerauftrag eine feste
ID aus Dauerauftrag und Datum (`b-<Dauerauftrag>-JJJJ-MM-TT`): Bucht dieselbe Zahlung auf zwei Geräten, ist sie nach
dem Zusammenführen trotzdem nur einmal da.

### Getrennt von anderen Apps

Alle Apps unter `schule11.github.io` laufen unter **derselben Web-Adresse (Origin)**. Der Browser gibt ihnen
deshalb denselben Speicher: dieselbe Datenbank (IndexedDB), dieselben Caches des Offline-Modus und denselben
`localStorage`. Damit sich die Apps nicht in die Quere kommen, trägt alles, was diese App speichert, die
Kennung **`haushaltsbuch`**:

| Was | Name in dieser App | Wo im Code |
|---|---|---|
| Datenbank (IndexedDB) | `haushaltsbuch` | `js/db.js` (aus `APP_ID` in `js/config.js`) |
| Caches (Offline-Modus) | `haushaltsbuch-<Version>` | `sw.js` (`PREFIX`) |
| localStorage / sessionStorage | `haushaltsbuch.theme`, `haushaltsbuch.design`, `haushaltsbuch.accent`, `haushaltsbuch.lastType`, … | `storageKey()` in `js/config.js`, `index.html` |
| Backup-Datei | `"app": "haushaltsbuch"`, `haushaltsbuch-backup-….json` | `js/backup.js` |

Der Service Worker löscht beim Aktualisieren nur **eigene** alte Caches (`haushaltsbuch-…`). Aus dem Cache der
Hundeschule-App entfernt er einmalig nur die Dateien, die die erste Kopie dieser App dort unter ihrer eigenen
Adresse (`/qwt45/`) abgelegt hatte – die Dateien der Hundeschule-App bleiben unangetastet.

**Neue App aus dieser kopieren?** Dann `APP_ID` in `js/config.js`, `PREFIX` in `sw.js`, den Theme-Schlüssel in
`index.html` sowie Name und Beschreibung in `manifest.webmanifest` und `index.html` ändern.

**Repository umbenennen?** Dann ändert sich die Adresse der App (`…github.io/<neuer-name>/`). Vorher ein Backup
machen, die App unter der neuen Adresse neu zum Home-Bildschirm hinzufügen und das Backup dort einspielen.

### Versionen

**Bei jeder Änderung** die Versionsnummer in `js/config.js` (`APP_VERSION`) **und** `sw.js` (`VERSION`) erhöhen,
damit Handys die neue Version laden. Neue Dateien in die Liste in `sw.js` eintragen.

Für neue Bereiche in der Datenbank `DB_VERSION` in `js/db.js` erhöhen und dort einen Block
`if (oldVersion < 2) { … }` ergänzen – vorhandene Daten bleiben erhalten. Ändert sich der Aufbau der
Backup-Datei, `BACKUP_FORMAT` in `js/config.js` erhöhen.
