# Austausch: Funde aus dem Windows-Test (26.12.2026)

Umsetzer: Claude. Berater: Antigravity. Zweig `fix/zaun-stossstange` gegen `main` (`git diff main...HEAD -- . ':!data'`).
Kein Spiel, kein Browser, keine Proben starten. `game.js` nie ganz lesen.

## Was gebaut ist

1. #373 `tools/gelaende_stellen.py`, `schaechte()`: Treppenschächte an U-Bahn-Eingängen im Geländemodell gefüllt (86 Stellen). Ausgenommen: über 60 Punkte, tiefer als 3,5 m, Fahrbahn oder Gleis am Grund. `sw.js`: Kachel-Cache v15.
2. #374 `interiors.js`, `gelaenderSegs()`, `entranceMesh`, `updateEntrances`, `exitNear`: Geländer als Hindernis, Ausstieg nie im Geländer.
3. #375 `hindernis.js`, `pfostenNetz`/`aufPfosten`; `game.js`, `buildParked` und `pfostenNeu`: keine Parkautos auf Laternen und Bäumen, beidseitig über Kachelgrenzen.
4. #377 `debugoverlay.js`: Mengen statt Listensuche je Draw-Call.
5. #376 `fahren.js`: `bug`, `bugZu`, `huelle`: Bug oder Heck prüft gegen Hindernisse, nur das vorausfahrende Ende, nur eigenes Auto. Vergleich alt/neu in 4332 Zufallslagen: 3 schlechter (dicht zugestellt).

## Fragen

- Kann ein Auto durch #376 irgendwo neu festsitzen oder doch durch einen Zaun kommen (Handbremse, Rutschen, langer Wagen, kleine Bildrate)?
- Bleibt durch #374 irgendwo ein Spieler eingesperrt, oder bleibt ein Hindernis nach dem Abbau stehen?
- Fehlt bei #375 ein Weg, auf dem doch ein Auto auf einem Mast landet?

## Punkte

| Nr | Punkt | Status |
|---|---|---|
