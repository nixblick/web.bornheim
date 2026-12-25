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

## Prüfung Antigravity (26.12.2026)

Diff `main...HEAD` (ohne `data/`) geprüft; `#373` (`tools/gelaende_stellen.py`, `sw.js`) und `#377` (`debugoverlay.js`) sind unauffällig. Alle vorhandenen Node-Tests laufen grün. Zu den drei Fragen:

### 1. #376 (`fahren.js`: `bug`, `bugZu`, `huelle`)

- **Neu festsitzen:** In gültigen Lagen (L-/U-Zäune, Zaun+Wand, Zaun+Parkauto, enge Poller, auch mit 7,6-m-Wagen) kein neues Festsitzen gefunden — `bugZu` prüft nur das vorausfahrende Ende, und bei beidseitigem `bugZu`-Treffer greift der Rückfall auf `inBox` (`fahren.js:86`). Einzige theoretische Grenze: steht vorn ein Zaun (`bugZu(+0.05)`) und direkt hinten eine Hauswand (`inBox(-0.05)`, aber `bugZu(-0.05) === false`) ohne Lenkspielraum, löst Zeile 86 nicht aus.
- **Kleine Bildrate (`dt <= 0,05`, `game.js:2563`):** Geradeaus kein Durchschlagen, selbst bei 44 m/s (Autobahn, max. `2,21 m`/Bild) über eine 40-m-Zellgrenze (`barrierAdd`/`sperre` tragen mit `±2 m` Puffer ein, plus `0,75 m` Wirkradius in `trifft` = `2,75 m > 2,21 m`).
- **Durch den Zaun durch Lenken oder Handbremse/Rutschen → K1:**
  - *Lenken neben dem Zaun (`fahren.js:51, 83, 88–90`, `game.js:426`):* Fährt ein Auto parallel neben einem Zaun bei `z = 2` (z. B. `z = 0,6`, `h = π/2`, Mitte frei) und lenkt Richtung Zaun (`W+D`), dreht Zeile 51 `u.heading` vorab. `bugZu` (Zeile 83) nutzt aber **auch als Startpunkt `(vx, vz)` bereits das neue `(bfx, bfz)`** statt `(sin h0, cos h0)`. `moveWithCollision` (`game.js:426`) gleitet per `tryMove(dx, 0)` weiter (`d2 == v2`, `hit = 1`), und Zeile 88–89 setzt `u.heading = h0` nur für `inBox` zurück, nicht für `bugZu`. Der Bug dreht sich ungebremst über `z = 2` hinweg (`d2 >= v2` in `hindernis.js:24` gibt ihn dahinter wieder frei), bis erst der Mittelkreis `rr` bei `z = 0,8` stoppt: Sedan `4,4 m` bis `z = 2,99` (**+1,0 m** im Zaun), Wasserwerfer `7,6 m` bis `z = 4,60` (**+2,6 m**).
  - *Handbremse / Rutschen (`fahren.js:51, 56, 83`):* Beim Übersteuern mit Handbremse (`Space + A/D`) bleibt `vor = (x - px0) * bfx + (z - pz0) * bfz > 0`, sodass `bugZu` nur das sich wegdrehende Vorderende prüft. Das ausschwenkende Heck (`-bug`) bleibt ungeprüft und schlägt bis `z = 2,42` (Ecke `3,00`) durch den Zaun bei `z = 2`.
- **Langer / breiter Wagen → K2:** Wasserwerfer/Feuerwehr (`demo.js:110`, `7,6 × 2,5 m`) und RTW (`fahrzeuge.js:322`, `5,8 × 2,2 m`; Bus `12 m` ist nur Mitfahrt): `BUG_R = 0,6` (`fahren.js:31`) hat in `trifft` nur `0,75 m` Wirkradius, die halbe Breite ist bis `1,25 m`. Die Front-Ecken ragen bis `0,50 m` seitlich über den Bug-Kreis hinaus — ein Poller bei `x = 1,0` schneidet glatt durch die Front bis zum Mittelkreis (`3,0 m` tief). Zudem bleibt längs zwischen Mittelkreis (`1,20 m`) und Bug-Kreis (`3,05 − 0,75 = 2,30 m`) eine `1,10 m` breite Prüflücke.

### 2. #374 (`interiors.js`: `gelaenderSegs`, `entranceMesh`, `updateEntrances`, `exitNear`)

- **Bleibt ein Hindernis nach dem Abbau stehen?** Nein. `entranceMesh` (`interiors.js:354`) speichert den Rückgabewert von `X.sperre(...)` an `g.userData.frei`, `updateEntrances` (`interiors.js:361`) ruft `g.userData.frei()` beim Entfernen aus `entrGroups` auf, und `sperre` (`game.js:2094`) entfernt per `gridDrop` exakt nach Segment-Referenz (`v === seg`). Keine andere Stelle legt Eingänge an oder verwirft `entrGroups`.
- **Kommt man im Geländer heraus / eingesperrt? → K3:** Ja, bei jeder U-Bahn-Fahrt (`ride`, `interiors.js:293`) und am zweiten Ausgang (`ex2`, `interiors.js:211`):
  1. In der Station steht `player.pos` im Taschenraum (`PX = 60000`, `interiors.js:13`). `update(dt)` ruft `updateEntrances(dt)` trotzdem weiter auf (`interiors.js:378`).
  2. Nach spätestens `1 s` (`scanT = 1`, `interiors.js:358`; `ride()` dauert mind. `3,5 s`) erfüllt kein Eingang `< 300 m`, also baut `interiors.js:361` **alle** `entrGroups` ab und ruft `g.userData.frei()` auf — `barrierGrid` enthält danach **kein** U-Bahn-Geländer mehr.
  3. Beim Ausstieg ruft `leave()` (`interiors.js:54`) **zuerst** `e.fix()` → `exitNear(exitPt[0] + 2, exitPt[1] + 2)` auf, **bevor** `player.pos` an den Ausgang gesetzt wird und **bevor** `updateEntrances()` den Zieleingang (bis zu `1 s` später) neu baut.
  4. `X.barrierNear(fx, fz, 0.45)` (`interiors.js:333`) liefert deshalb immer `false`. Über alle 360° Eingangs-Drehwinkel liegt `(+2, +2)` in **33,1 %** der Winkel (`119/360`) innerhalb von `0,60 m` an einem Segment von `gelaenderSegs`; bis zu 1 s später baut `updateEntrances()` das Geländer direkt auf dem Spieler auf (Ausweichen aus einem einzelnen Segment geht zwar über `trifft`, an Ecken/Brüstung+Infotafel droht aber Klemmen).

### 3. #375 (`hindernis.js`, `game.js`: `buildParked`, `pfostenNeu`)

Ja, drei belegbare Wege fehlen noch:

- **Ampelmasten (`signalPoles`) über Kachelgrenzen → K4:** `buildParked` (`game.js:1104`) indiziert nur `[lampSpots, treeSpots]`, `game.js:1109` prüft nur `CITY.signals` der **eigenen** Kachel, und `buildCity` (`game.js:1710`) ruft `pfostenNeu(lamps, trees)` ohne `sigSpots` auf. In `data/tiles/` gibt es **121** kachelübergreifende Stellen, an denen eine beparkbare Straße an einer Nachbarkachel-Ampel vorbeiläuft (z. B. `-10_1`/`-9_1` bei `(-4497.7, 500.8)`, Abstand `0,0 m`). Analog wird `CITY.stops` (Haltestellenmasten, `game.js:826`) in Zeile 1109 nur für die eigene Kachel geprüft.
- **Zu enger Vorfilter `ecke ± 5 m` in `buildParked` → K5:** `game.js:1104` schneidet `lampSpots`/`treeSpots` vor `pfostenNetz` bei `ecke ± 5 m` ab. Bei Straßen bis `r.w = 9,5 m` (`game.js:1105`) steht die Parkmitte bis `5,30 m` neben der Straßenachse, Laternen bei `5,35 m` (`game.js:1705`), und `aufPfosten` (`hindernis.js:44`) braucht quer noch `1,10 m` → bis `6,40 m` außerhalb von `ecke` (schon ab `r.w = 8 m` reichen Bäume über `5 m`). Weil `buildCity` (`pfostenNeu`) derselben Kachel **vor** `buildParked` läuft (`BUILD_STEPS`, `game.js:2178`), bleiben diese Autos dauerhaft stehen. In `data/tiles/` liegen allein 6 Straßenränder mit Laternen außerhalb `ecke ± 5 m` (z. B. `-1_-22`, `r.w = 9 m`: `ecke[1] - 5 = -10881,4`, Laterne bei `z = -10881,5`).
- **Rennen zwischen `staticParked.push` und `yield` vor `sp.refs` → K6:** `buildParked` hängt `local` schon in `game.js:1112` mit `active: true, refs: []` an `staticParked` an und gibt danach mehrfach per `yield` ab (`game.js:1116, 1118, 1122, 1133`), bevor `place()` (`game.js:1132`) `sp.refs` füllt. Läuft zwischendurch `parkerRaeumen()` (`game.js:2405`, nach `sperre()`) oder `pfostenNeu()` über `streamZiel` → `buildTileNow` einer Nachbarkachel (`game.js:2256` bricht `job` nur bei `job.t === t` ab), setzt `parkerWeg(sp)` (`game.js:1164`) `sp.active = false` auf leerem `sp.refs`. Danach zeichnet `place()` (`game.js:1132–1135`) das Auto ohne Prüfung von `sp.active` trotzdem sichtbar (Scale `1`) — als Geisterauto, das wegen `active: false` nie wieder weggeräumt wird.

## Punkte

| Nr | Punkt | Status |
|---|---|---|
| K1 | `#376` (`fahren.js:83, 88–90`): `bugZu` prüft `(vx, vz)` mit neuem Heading statt `h0`, setzt `u.heading` bei Treffer nicht zurück und prüft bei Handbremse/Übersteuern (`vor > 0`) das ausschwenkende Heck nicht → Bug/Heck dringen bis 1,0 m (Sedan) bzw. 2,6 m (Wasserwerfer) durch den Zaun | Erledigt |
| K2 | `#376` (`fahren.js:31, 83`, `demo.js:110`, `fahrzeuge.js:322`): Bug-Kreis (`BUG_R = 0,6`, Wirkradius `0,75 m`) zu schmal für breite/lange Fahrzeuge (Wasserwerfer `7,6 × 2,5 m`, RTW `5,8 × 2,2 m`): Front-Ecken überragen bis `0,50 m` (Poller 3,0 m in der Front), plus `1,10 m` Längslücke zwischen Mittel- und Bug-Kreis | Erledigt |
| K3 | `#374` (`interiors.js:54, 211, 293, 333, 359–361`): Nach `ride()` oder am zweiten Ausgang (`ex2`) sind im Taschenraum (`PX = 60000`) alle `entrGroups` abgebaut; `leave()` ruft `e.fix()` (`exitNear`) auf, bevor `player.pos` versetzt und das Geländer neu gebaut wird → `barrierNear` sieht das Geländer nicht (33 % der Drehwinkel treffen es), ≤ 1 s später spawnt es auf dem Spieler | Erledigt |
| K4 | `#375` (`game.js:1104, 1109, 1710`): `signalPoles` fehlen in `buildParked`-`pfosten` und `pfostenNeu(lamps, trees)`; `CITY.signals` (und analog `CITY.stops`) wird nur für die eigene Kachel geprüft → 121 kachelübergreifende Stellen in `data/tiles/` | Erledigt (Rest nach Runde 2 behoben, nicht noch einmal gegengeprüft) |
| K5 | `#375` (`game.js:1104`): Vorfilter `ecke ± 5 m` in `buildParked` schneidet Laternen (`5,35 m`) und Bäume (`bis 6,40 m`) an äußeren Randstraßen mit `r.w` bis `9,5 m` ab (6 Straßenränder allein bei Laternen in `data/tiles/`), und `pfostenNeu` lief schon vor `buildParked` | Erledigt |
| K6 | `#375` (`game.js:1112, 1132–1136, 1164, 2256`): `staticParked.push(...local)` erfolgt vor mehreren `yield`s mit leerem `sp.refs`; ruft zwischendurch `parkerRaeumen()` oder `pfostenNeu()` (via `buildTileNow` einer Nachbarkachel) `parkerWeg(sp)` auf, verpufft das Ausblenden und `place()` zeichnet das Auto danach trotz `active: false` sichtbar | Erledigt |

## Antwort Claude, Runde 1

- **K1:** `fahren.js`: Dreht die Lenkung das vorausfahrende Ende in ein Hindernis, bleibt der alte Kurs (Startpunkt mit `h0`). Wegdrehen geht immer. Das bei Handbremse ausschwenkende Heck bleibt bewusst ungeprüft: Eine Sperre dort würde das Weglenken vom Zaun verhindern (die Figur dreht um die Mitte), höchstens 0,4 m, wie vorher.
- **K2:** Prüfkreis so breit wie der Wagen (`D.w / 2 - 0,35` plus 0,15). Am äußersten Eck rundet er beim Wasserwerfer 0,7 m ab, vorher 3 m.
- **Neu, Ausweg:** `u.klemm`: je 0,7 s vor und zurück versucht und keine 1,5 m weit gekommen, dann zählt bis zum Freikommen nur die Mitte wie vor #376. Vergleich alt/neu in 17 288 Zufallslagen mit 4,4 / 5,8 / 7,6 m Wagen: 2 schlechter.
- **K3:** `ausGelaender()`: Entsteht das Geländer auf der Figur, wird sie daneben gestellt; `exitNear` lässt die Eingänge sofort neu bauen. Schritt `wt_ankunft_374` in der Probe.
- **K4:** `signalPoles` im Netz, Ampeln und Halte der Nachbarkacheln werden mitgeprüft, `pfostenNeu` bekommt auch Ampeln und Halte.
- **K5:** Rand 8 m statt 5 m (Ampeln 18 m, Halte 20 m).
- **K6:** `place()` zeichnet weggeräumte Autos nicht mehr (Größe 0).

Bitte in Runde 2 nur K1, K2 und den Ausweg in `fahren.js` sowie K3 bis K6 gegenprüfen.

## Prüfung Antigravity, Runde 2 (26.12.2026)

- **K1 — Erledigt:** `fahren.js:88–89` prüft die Lenkbewegung mit `(ax, az)` aus `h0` als Startpunkt `(vx, vz)` und hält bei Treffer den alten Kurs (`u.heading = h0`, ohne `steerS` zu löschen → K7 gewahrt). Wegdrehen geht wegen `d2 >= v2` in `hindernis.js:24` immer. Die bewusste Ausnahme für das bei Handbremse ausschwenkende Heck ist schlüssig begründet; Test für 4,4 / 5,8 / 7,6 m in `tools/losfahren.test.mjs:59–60`.
- **K2 — Erledigt:** `bugR = Math.max(0.4, D.w / 2 - 0.35)` (`fahren.js:85`) ergibt mit `+0,15 m` in `trifft` durchgehend `D.w / 2 - 0,20` Wirkradius (Sedan `0,75 m` innerhalb `parkplatzFrei`, RTW `0,90 m` ohne Längslücke, Wasserwerfer `1,05 m` innerhalb des `±2 m`-Zellenpuffers; Poller-Test in `tools/losfahren.test.mjs:61`).
- **Ausweg (`u.klemm`, `fahren.js:83–85`) — sauber, kein Fehler:** Zählt `vor`/`zur` getrennt und setzt sich ab `> 1,5 m` Abstand zurück; Dauergas am Zaun lässt `zur = 0` (`losfahren.test.mjs:64`), und selbst beim `klemmt`-Rückfall bleibt der Mittelkreis `rr` in `moveWithCollision` aktiv, sodass kein Auto durch einen Zaun kommt.
- **K3 — Erledigt:** `exitNear` setzt `scanT = 0` (`interiors.js:332`), `updateEntrances` (`interiors.js:362–363`) prüft neu gebaute Eingänge im 4-m-Radius (max. Reichweite von `gelaenderSegs` + `0,60 m` ist `hypot(2,0, 1,8) + 0,60 = 3,29 m < 4 m`) und rückt die Figur per `ausGelaender` daneben; `game.js:2446` zieht `player.mesh.position` jedes Bild nach. Probe `wt_ankunft_374` (`tools/proben/windows-test.json:25–30`) prüft den Ablauf.
- **K4 — Offen (Restpunkt bei `CITY.stops`):** `signalPoles`, `WORLD.signals` und `WORLD.stops` in `buildParked` (`game.js:1105, 1110`) sowie `sigSpots` in `pfostenNeu` (`game.js:1711`) passen. Aber `pfostenNeu(..., CITY.stops.map(q => [q.x, q.z]))` läuft in `buildCity()` (`game.js:1711`, Schritt `'city'`), **bevor** `buildDetails()` (`game.js:822, 826`, Schritt `'det'`, bei Fernkacheln erst im `makeUpgrade`) die Haltestellen per `pushOffRoads(st.x, st.z, 0.9)` um bis zu 15 m von der Fahrbahn auf den Gehweg schiebt und bei `onOtherRoad` nochmals auf `(hx, hz)` ausweicht. Ein schon stehendes Parkauto der Nachbarkachel am Gehwegrand wird vom rohen Fahrbahnpunkt in Zeile 1711 verfehlt und nach `game.js:822/826` nicht mehr weggeräumt — `pfostenNeu` braucht die verschobenen `[hx, hz]` aus `buildDetails()` nach Zeile 826.
- **K5 — Erledigt:** `nahe(..., 8)` für `moebel`/`pfosten` (`5,30 + 1,10 = 6,40 m < 8 m`, längs `7,65 m < 8 m`), `18 m` für `ampeln` (`5,30 + 10 = 15,3 m`), `20 m` für `halte` (`5,30 + 12 = 17,3 m`) in `game.js:1104–1105`.
- **K6 — Erledigt:** `place()` (`game.js:1133`) setzt `o.scale.setScalar(sp.active ? 1 : 0)`, sodass während der `yield`s per `parkerWeg` abgeräumte Autos nicht mehr sichtbar gezeichnet werden.

## Antwort Claude, Runde 2

- **K4, Rest:** `buildDetails()` sammelt die endgültigen Mastplätze `[hx, hz]` und ruft danach `pfostenNeu(masten)` auf; der frühe Aufruf mit den rohen Haltepunkten ist weg.
