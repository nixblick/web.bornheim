# web.bornheim – Regeln für Claude

## Spieltests nur nachts (22:00–06:00)

André, 12.11.2026: Das Notebook ist abgestürzt, weil mehrere Sitzungen gleichzeitig liefen und
eine davon das Spiel im Browser getestet hat (Headless-Chrome mit WebGL, hohe CPU/GPU-Last).

- Alles, was das Spiel startet, läuft **nur zwischen 22:00 und 06:00 Uhr Ortszeit**:
  Headless- und sichtbarer Chrome, `T.checks()`, `T.fahren()`, `T.laufen()`, `T.physik()`,
  Bildschirmfotos, Bildvergleiche, Leistungsmessungen.
- Vorher `date +%H` prüfen. Liegt die Zeit außerhalb des Fensters: nicht testen. Die Änderung wird
  trotzdem fertig gebaut und committet, im CHANGELOG steht dann „ungetestet, Test im Nachtfenster“,
  und André bekommt in der Antwort den fertigen Testbefehl für die Nacht.
- Erlaubt sind tagsüber nur leichte Prüfungen ohne Browser: `node --check`, Python-Skripte unter
  `tools/` ohne Chrome, `grep`.
- Auch nachts läuft immer nur **ein** Browser-Test zur selben Zeit. Am Ende alle Browser und
  Server dieses Laufs beenden.
- Ausnahme nur auf Andrés ausdrückliches Wort in der laufenden Sitzung („teste jetzt“).

## Tagsüber: Spieltest auf GitHub

Seit 13.11.2026 fährt der Workflow „Spieltest“ (`.github/workflows/spieltest.yml`) `tools/probe.mjs` auf einem
GitHub-Rechner. Er belastet das Notebook nicht und ist deshalb jederzeit erlaubt:

```
gh workflow run spieltest.yml -R nixblick/web.bornheim -f ref=<zweig> -f proben="wahrzeichen bugs ausstieg"   # Proben von main, Code vom Zweig; neue Proben testen: --ref <probenzweig>
gh run list -R nixblick/web.bornheim -w spieltest.yml -L 1
gh run download -R nixblick/web.bornheim <run-id> -D <ordner>
```

Seit 15.11.2026 wird der Lauf durch rote Proben **nicht mehr rot** (jeder rote Lauf schickt André eine Mail). Rot wird er nur
noch bei Fehlern in eslint oder tsc; die laufen vor jedem Push lokal. Deshalb vor jedem Merge den Befund lesen, ein grüner
Haken allein sagt nichts über die Proben:

```
gh run view <run-id> -R nixblick/web.bornheim --log | grep BEFUND     # „BEFUND: GRUEN (55 Proben gelaufen)“ oder „BEFUND: ROT …: clips zuhause“
```

Bei „ROT“ nicht mergen: Ursache klären (Spielfehler oder Probe zu knapp getaktet), beheben, neu laufen lassen.

Seit 18.12.2026 ist `Spieltest-Befund` Pflichtprüfung für `main` (Ruleset „main: Spieltest-Befund“, #271): Änderungen
kommen nur per PR hinein, gemergt wird erst bei grünem Status (reine Doku: sofort grün, ohne Proben). Ein Teillauf
(`-f proben=…`) zählt dafür nicht.

## Werkzeug für gezielte Proben: `tools/probe.mjs`

13.11.2026: Eine Nachtrunde hat die ganze Nacht ihr eigenes Testskript gebaut und nichts getestet.
Deshalb gibt es ein fertiges Werkzeug; eine Runde schreibt nur eine Schrittdatei unter `tools/proben/`.

```
node tools/probe.mjs tools/proben/ausstieg.json <ausgabeordner> "$(command -v chromium-browser || command -v google-chrome)"
```

Es startet selbst Webserver und Chrome auf freien Ports, beendet beides, schreibt `stand.txt` (eine Zeile je
Schritt) und bricht nach 20 min hart ab. Exit 0 = grün, 1 = rot, 2 = Zeit um. Fehlt dem Werkzeug etwas:
Befund melden und erweitern ist eine eigene, kurze Runde, kein Umbau mitten in einer Testrunde.

## Sparsam lesen (Token)

14.11.2026: `game.js` hat über 500 KB (rund 150 000 Token), `CHANGELOG.md` über 100 KB. Wer sie ganz liest, verbraucht
das halbe Kontextfenster für nichts.

- Zuerst `python tools/codekarte.py` (Module mit Zweck, Abschnitte von `game.js` mit Zeilen; `-f` zeigt Funktionsnamen).
- `game.js` nie ganz lesen. Gezielt: `grep -n -o -E '.{0,200}NAME.{0,300}' game.js` oder `sed -n 'A,Bp' game.js | cut -c1-600`.
  Ein `grep` ohne `-o` gibt Zeilen mit über 2000 Zeichen zurück.
- `CHANGELOG.md`: nur der Kopf (`head -20`), neue Einträge oben unter dem Tagesdatum.
- Neue Funktionen kommen in ein eigenes Modul (`initXyz(X)`), nicht in `game.js`. Module importieren kein `three`.
- Agenten und Workflows: Prüfen und Suchen mit dem kleineren Modell, Bauen mit dem großen. Agenten ändern `CHANGELOG.md` nicht.
