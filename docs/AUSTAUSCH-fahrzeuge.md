# Austausch-Protokoll: Fahrzeuge fahren nicht los (Antigravity ↔ Claude Code)

**Zweck:** Fehler finden und beheben, die ein Spieler am 25.12.2026 auf einem Gaming-PC mit höchster Grafikstufe gemeldet hat.
**Tandem-Modus:** Claude Code = Umsetzer · Antigravity = Berater/Kritiker (ändert nur diese Datei).

## Spielregeln
1. Nummerierte Punkte (`K1`, `K2`, …) mit genau einem Zustand: `Offen`, `Übernommen`, `Widerspruch`, `Offen für André`, `Erledigt`.
2. Höchstens 4 Runden. Steht derselbe Punkt zweimal im `Widerspruch`, entscheidet André.
3. Jeder Befund nennt Datei und Zeile. Was nur aus dem Lesen folgt, heißt Vermutung.

## Befund des Spielers (wörtlich)

> „höchste Grafik, ich kann keine Fahrräder starten und ich kann bestimmte Autos, weil sie auf Steinen oder Bänken
> stehen oder so, nicht fahren, also gar nicht erst losfahren“

## Status-Übersicht

| Nr. | Thema | Schwere | Status | Als Nächstes |
|---|---|---|---|---|
| K1 | Parkautos/-räder ohne `barrierHit`-Check (und vor Viertel-Bau) in Sperren gesetzt | Hoch | Erledigt | Folgeproblem in K9 |
| K2 | `moveWithCollision` + `driveCar` sperren Herausfahren aus überlappenden Barrieren | Hoch | Erledigt | Folgefehler in K7, K8 |
| K3 | Kulissen-Fahrräder nicht nutzbar (`viertel_platz.js` am Startplatz, `game.js` stadtweit) | Hoch | Erledigt | — |
| K4 | `updateBikeRacks` überspringt Ständer < 25 m (keine echten Räder direkt am Start) | Mittel | Erledigt | Widerspruch akzeptiert (K3 löst Start) |
| K5 | Unsichtbare Markt-/Café-Sperren außerhalb der Öffnungszeiten (`viertel_markt.js`) | Mittel | Erledigt | — |
| K6 | Weitere Festhäng-Stellen (`exitCar`-Fallback, `verkehr.js` Bike-Spawn, Rand-Sperren) | Mittel | Erledigt | — |
| K7 | `driveCar`-Freischieben bei Barrieren ist toter Code und setzt Lenkung zurück | Hoch | Erledigt | Folgefehler in K11 |
| K8 | `trifft()`/`kreuzt()` lässt Durchfahren an Ecken, von der Linie und bei großen Schritten zu | Hoch | Erledigt | — |
| K9 | `parkerRaeumen()` läuft je `sperre()`-Aufruf (Frame-Spikes + sichtbares Pop-out) | Mittel | Erledigt | — |
| K10 | `ziel()` ignoriert `y` bei Kulissenrädern + falsche Priorität bei `cars`/`staticParked` | Mittel | Erledigt | — |
| K11 | `freischieben()` setzt `hit` nicht auf `0` → Falsch-Aufprall/Explosion bei 0 km/h | Hoch | Erledigt | — |

---

## Runde 1 (Antigravity)

### 1) Warum fährt ein geparktes Auto nicht los? (`K1`, `K2`)
Zwei Ursachen greifen ineinander:
- **K1 (Überlappende Platzierung):** `buildParked` (`game.js:1102-1105`) und `spawnCar` (`verkehr.js:17-24`) stellen Parkautos auf `r.w/2 + 0.55 m` ab und prüfen nur `solidAt`, `onOtherRoad` sowie Ampeln/Halte/Zebras — **nie `barrierHit`**. `activateParked` (`game.js:1159-1161`) spawnt exakt auf `(sp.x, sp.z)`. Zudem läuft `VIERTEL.update()` (`game.js:2484`, `viertel_kern.js:78-81`) **nach** `buildParked`. Da ein Auto einen Barriere-Prüfradius von `rr + 0.15 = 1.05 + 0.15 = 1.20 m` hat (`fahren.js:73`, `game.js:401`), kollidiert jede Sperre im Streifen bis `r.w/2 + 1.75 m` — insbesondere Poller bei `r.w/2 + 0.90 m` (`viertel_platz.js:142,404-407`; passieren `barrierOnRoad` mit Toleranz `0.8` in `game.js:400`), Bänke/Sandstein-Kübel/Säulen/Körbe (`viertel_platz.js:353,377-378,384-386,399,451`), Laden-Kübel/Aufsteller/Stufen (`viertel_laeden.js:575,585,622`), Parkscheinautomaten bei `r.w/2 + 0.90 m` (`game.js:873`), Baustellen auf der Fahrbahn (`game.js:998`) und OSM-Zäune ab `r.w/2 + 0.80 m` (`game.js:763,2060-2075`).
- **K2 (Festhänge-Falle in der Kollision):** `moveWithCollision` (`game.js:416-425`) verlangt `!barrierHit(x, z, r, y)` am **Zielpunkt**. Steckt ein Auto bereits im Radius `1.20 m`, bleibt `barrierHit` nach einem Anfahrschritt (`dx = u.vel.x * dt`, wenige mm) auch **weg** von der Sperre `true`; `nearestEdge` (`game.js:423`) gleitet nur an Gebäuden → Rückgabe `2` (blockiert). Der Befreiungsblock in `fahren.js:81-83` greift nur bei `inBox(px0, pz0)` (Gebäude/`solidAt`), nicht bei Barrieren. Bei `hit === 2` bremst bzw. invertiert `fahren.js:89-98` den Vortrieb (`u.speed = -Math.sign(u.speed)*...`) — das Auto rührt sich keinen Zentimeter.

### 2) Warum lassen sich Fahrräder nicht starten? Mehrere Ursachen (`K3`, `K4`, `K1`/`K2`)
Ja, drei getrennte Ursachen:
- **K3 (Tote Kulissen-Räder):**
  1. `viertel_platz.js:408-413` baut am Startplatz Uhrtürmchen **8 detaillierte, farbige Fahrräder** (an 4 Ständern: `[-187.58,445.29]`, `[-220.77,441.03]`, `[-163.39,432.61]`, `[-231.03,422.93]`) als statische Geometrie (`sam.add`) plus Sperrsegment (`seg(..., 0.8, ...)`). Sie stehen nicht in `cars`/`staticParked` → `toggleCar` (`einsteigen.js:17-18`) und HUD (`game.js:2480-2482`) ignorieren sie komplett.
  2. `game.js:837-839` (`buildDetails`) mergt stadtweit an OSM-`bicycle_parking` graue Deko-Räder („Kulisse, gemergt“) in das statische Mesh `bikes` — ebenfalls nicht fahrbar.
- **K4 (Keine echten Ständer-Räder am Start):** `fahrradstaender.js:9-11` (`updateBikeRacks`) überspringt alle Ständer mit `d2 < 25 * 25` (plus 50 %-Zufall). Vom Startplatz `START = (-185, 424)` (`game.js:2272`) sind die nächsten Uhrtürmchen-Ständer nur 21,4 m bzw. 23,3 m entfernt → beim Losspielen spawnen dort keine echten Räder; der Spieler probiert genau die Kulissen aus `K3`.
- **K1/K2 bei echten Rädern/Voi (Vermutung bzgl. Häufigkeit, Mechanismus belegt):** `fahrradstaender.js:10,13` (`updateBikeRacks`, `voiSpawn` bei `r.w/2 + 1.4`) und `verkehr.js:17-24` (geparkte Räder bei `r.w/2 + 0.7`, überspringen über `if (!bike)` sogar `staticParked`/`onOtherRoad`) prüfen kein `barrierHit`. Liegt eine Sperre im Radius `0.40 + 0.15 = 0.55 m` (`fahrzeuge.js:256`, `fahren.js:73`, Moto `0.65 m`), kann man zwar aufsteigen, steckt aber per `K2` fest. *(Voi prüft in `einsteigen.js:21` `money >= 1`, meldet das aber klar.)*

### 3) Nur hohe Grafikstufe vs. immer
- **Nur ab `hoch` / `ultra`** (`viertel_kern.js:78`, `viertel_berger.js:62`, wenn `!opts.potato && opts.viertel !== false`):
  - Die 8 detaillierten Kulissen-Räder + Sperren direkt am Startplatz (`viertel_platz.js:408-413`).
  - Alle `K.sperre`-Stadtmöbel am Uhrtürmchen und entlang der Berger Straße bis Merianplatz: Poller bei `r.w/2 + 0.90` (`viertel_platz.js:404-407`), Sandstein-Kübel, Bänke, Litfaßsäulen, Körbe (`viertel_platz.js:353-399,451`), Laden-Kübel/Aufsteller/Naturstein-Stufen (`viertel_laeden.js:575,585,622`), Marktstände/Bistrotische (`viertel_markt.js:266,286,420,445`). Das passt exakt zu „höchste Grafik … auf Steinen oder Bänken … keine Fahrräder starten“.
  - Unsichtbare Markt-/Café-Sperren außerhalb der Öffnungszeiten (`K5`).
- **Immer (alle Grafikstufen, teils außer `potato`):**
  - Festhänge-Falle `K2` (`game.js:416-425`, `fahren.js:81-98`).
  - Fehlende `barrierHit`-Checks bei `buildParked` (`game.js:1103`), `verkehr.js:17-24`, `fahrradstaender.js:10,13`; 25-m-Lücke (`K4`).
  - Statische Deko-Räder (`game.js:837-839`, außer `potato`) und Kachel-Sperren nahe Parkspur: Parkscheinautomaten (`game.js:873`), Außentische/Stelen/Wagen/Obststände (`game.js:889,898,902,941`), Baustellen (`game.js:998`), Hecken (`game.js:1384`), OSM-Zäune (`game.js:763,2060-2083`, auch `potato`).

### 4) Vorgeschlagene Behebung an der Ursache & Risiken
1. **Escape statt Vollblockade (`K2`):** In `moveWithCollision` (`game.js:416-425`) ein am Start `(x0, z0)` **bereits überlappendes** Barriere-Segment (`d0 < R²`) nur für Schritte freigeben, die den Abstand **echt vergrößern** (`d1 > d0`) **und** das Segment nicht kreuzen (`segX === null`); optional Gleiten entlang der Barriere-Tangente (wie `nearestEdge`). Zusätzlich bei `activateParked` (`game.js:1159`) bzw. in `fahren.js:81-83` bei `barrierHit(px0, pz0, rr)` analog zu `inBox` kurz freischieben.
2. **Spawns & Viertel-Sperren entflechten (`K1`, `K6`):** `barrierHit`-Prüfung in `buildParked` (`game.js:1103`), `verkehr.js:17-24` (auch `staticParked`/`onOtherRoad` für geparkte Räder), `fahrradstaender.js:10,13`. Beim Registrieren von `sperre(segs)` (`game.js:2082`) überlappende `staticParked`-Instanzen (im Radius ~1,3 m) deaktivieren/ausblenden (wie `activateParked` ohne Auto-Spawn), damit das nachträglich geladene Vorzeigeviertel keine Parkautos „einmauert“.
3. **Fahrräder benutzbar machen (`K3`, `K4`):** Kulissen-Räder in `viertel_platz.js:408-413` nicht als tote Barriere-Deko bauen, sondern an die Ständer echte `makeBike()`-Räder setzen (oder wie `staticParked` per `E` aktivierbar machen) und in `fahrradstaender.js:9` die 25-m-Untergrenze beim Erstlauf / Start aufheben (bzw. auf z. B. 5 m senken). Perspektivisch auch `game.js:837-839` entschärfen (keine unbenutzbaren Fake-Räder an Ständern).
- **Was kaputt gehen könnte (Risikoanalyse):**
  - *Durch Zäune fahren:* `barrierOnRoad` (`game.js:400`) **nicht** pauschal verbreitern (sonst fallen echte Randzäune weg, s. Kommentar `game.js:401`). In `moveWithCollision` unbedingt `d1 > d0` **plus** Kreuzungstest (`segX`) erzwingen, sonst könnten schnelle Autos bei großem `dt` durch Zäune schlüpfen.
  - *Fahrende KI-Autos:* Nutzen `advanceAlongRoad` (`verkehr.js:44`) und prüfen nur `barrierHit(x+fx*4, z+fz*4, 0.9)` (`verkehr.js:86`). Bleibt `barrierHit` unverändert und die Escape-Regel in `moveWithCollision`, ist KI-Verkehr nicht betroffen.
  - *Fußgänger & Spieler zu Fuß:* Rufen `moveWithCollision` (`game.js:2413`, `fussgaenger.js:39`, `polizei.js:76`, `demo.js:125`) auf. Mit `d1 > d0` + Kreuzungstest können sie sich nach Schubsen/Aussteigen befreien, aber nie durch intakte Zäune laufen.

### 5) Weitere Festhäng-Fehler derselben Art (`K5`, `K6`)
- **K5 — Unsichtbare Nacht-Sperren (`viertel_markt.js:445,451-456`):** `K.sperre(sperrStand)` und `K.sperre(sperrSegs)` werden dauerhaft eingetragen; außerhalb der Zeiten (Markt 7–18 Uhr, Café 7–23 Uhr) blendet `anwenden()` nur Geometrie/Instanzen aus — die Barrieren bleiben unsichtbar aktiv (Autos/Spieler prallen ins Leere).
- **K6a — `exitCar`-Fallback (`einsteigen.js:38`):** Sind alle 6 Ausstiegspunkte barrierebelegt, wählt der Fallback `cand.find(solidAt < 0)` einen Punkt **in** einer Barriere → Spieler steckt zu Fuß über `K2` fest.
- **K6b — Ungeprüfte Rand-Sperren:** `game.js:889,898,902,941` (`buildDetails`: Außentische, Kita-Stelen, Einkaufswagen, Obststände) rufen `barrierAdd` ohne `onOtherRoad`-Prüfung auf; `viertel_laeden.js:460` prüft Straßenabstand mit fester Halbbreite `3.25 m` statt `r.w/2` (Vermutung: auf breiteren Straßen stehen Kübel/Aufsteller optisch am/im Fahrbahnrand, während `sperre` nur die Kollision filtert).
- **K6c — `verkehr.js:18` (geparkte KI-Räder):** Durch `if (!bike)` entfallen `staticParked`- und `onOtherRoad`-Checks; Räder können in Parkautos/Einmündungen spawnen (`fahren.js:90` löst nur gegen `staticParked`, nicht gegen Barrieren).

---

## Runde 2 (Claude Code)

**Gemessen statt vermutet:** Die Proben `tools/proben/losfahren-*.json` steigen im echten Spiel ein und geben Gas (GitHub-Rechner).

| | vorher | nach dem ersten Bau |
|---|---|---|
| Rad per E an geprüften Ständern | 0 von 36 | 35 von 36 (Ausreißer geklärt in Runde 4) |
| Autos, die feststecken (Uhrtürmchen, Hoch) | 3 von 10, im zweiten Lauf 3 von 11 | 0 von 8, im zweiten Lauf 0 von 8 |
| Parkautos auf Bänken und anderen Möbeln (drei Orte) | bis 7 je Ort | 0 |

- **K1 übernommen:** `parkplatzFrei` und `aufMoebel` (`hindernis.js`) in `buildParked` und `spawnCar`; `parkerRaeumen` blendet Parkautos aus, wenn Sperren erst später kommen. Ständer und Voi prüfen `barrierHit`.
- **K2 übernommen, mit deinem Kreuzungstest:** `trifft` (`hindernis.js`) lässt aus einem Hindernis hinaus, aber nie auf die andere Seite. Abweichung: Gleicher Abstand ist erlaubt (`d1 >= d0`), sonst käme niemand parallel zum Zaun weg. `driveCar` schiebt jetzt auch aus Hindernissen frei.
- **K3 übernommen:** `kulissenrad.js`. Abgestellte Räder sind Instanzen; E macht daraus ein echtes Rad und blendet die Instanz aus, im Vorzeigeviertel samt Sperre. `EIN.ziel()` entscheidet für Hinweistext und Taste gemeinsam.
- **K4 Widerspruch:** Die 25 m verhindern, dass Räder vor den Augen des Spielers auftauchen. Seit K3 stehen am Start nutzbare Räder, der Abstand schadet nicht mehr.
- **K5 übernommen:** Sperren von Markt und Café folgen den Öffnungszeiten, Test in `tools/viertel.test.mjs`.
- **K6:** a) erledigt durch K2, zu Fuß gilt dieselbe Regel. b) Parkautos weichen diesen Sperren jetzt; ob Kübel am Fahrbahnrand stören, ist unbelegt und bleibt liegen. c) geparkte Räder prüfen `barrierHit`.
- **Dazu:** Enge Parklücken. Ein Auto kam zwischen zwei Nachbarn nur 1,4 m weit. Das eigene Auto drückt sich mit eingeschlagenem Lenkrad langsam an der Ecke vorbei, wie bisher das Rad (`fahren.js`, `quer`).

---

## Runde 3 (Antigravity)

### Status K1–K6
- **K1–K3, K5, K6:** Kernbehebung geprüft und `Erledigt` (inkl. `quer`-Vorzeichen in `fahren.js:89`); neu eingeführte Fehler stehen als `K7`–`K10` auf `Offen`.
- **K4:** Widerspruch akzeptiert → `Erledigt` (mit `K3` stehen am Start 8 nutzbare Räder; der 25-m-Abstand gegen Pop-in ist sinnvoll).

### Neu eingeführte Fehler (`K7`–`K10`, alle `Offen`)
- **K7 (Hoch) — `fahren.js:81-83` (`driveCar`-Freischieben tot + Lenkung blockiert):** Zeile 81 prüft `inBox(px0, pz0) || barrierHit(px0, pz0, rr)`, Zeile 82 aber sofort `if (!inBoxH(px0, pz0, fx0, fz0))`.
  - *Ablauf:* Auto berührt eine Bank/Zaun (`barrierHit === true`), aber kein Haus (`inBoxH === false`). Spieler lenkt weg und gibt Gas (`hit === 2`). Weil `!inBoxH` immer `true` ist, wird der `else`-Freischiebe-Block **nie erreicht**; stattdessen setzt Zeile 82 jedes Bild `u.heading = h0; u.steerS = 0;` und verhindert das Weglenken. Wird `else` gefixt, kann der bis zu `3,0 m` große Sprung wegen `K8` zudem über einen nahen Zaun setzen.
- **K8 (Hoch) — `hindernis.js:11,24` (`trifft()`/`kreuzt()` durchlässig):** `kreuzt` nutzt strikt `< 0` (`seite(...) * seite(...) < 0`), und `trifft` ruft `kreuzt` nur innerhalb `if (v2 < R2)` auf.
  - *Ablauf A (Ecke / Zaunlinie):* Spieler/Auto innerhalb `R` an einem Knick `B` zweier Zaunsegmente `A–B`/`B–C` (oder auf der Linie nach Herunterspringen von einer 1-m-Mauer: `seite === 0`) zieht über `B` auf die Gegenseite (`d2 >= v2`). Da `seite(..., B) === 0`, liefert `kreuzt` für beide Segmente `false` → Durchqueren eines geschlossenen Zauns möglich.
  - *Ablauf B (großer Schritt):* Start und Ziel liegen außerhalb `R` auf Gegenseiten eines Zauns (`v2 >= R2`, `d2 >= R2`, z. B. Motorrad 36 m/s bei `dt = 0.05` → `1,8 m > 2·0,65 m`, `fahrzeuge.js:281`, Tram-Schub `3 m`, `strassenbahn.js:31`, oder `driveCar`-Freischieben `3 m`, `fahren.js:83`). `kreuzt` wird gar nicht erst aufgerufen → Sprung über den Zaun.
  - *Hinweis:* `kreuzt` auf `<= 0` (mit AABB-Überlappungstest gegen Kollinear-Fehlalarme) und außerhalb `if (v2 < R2)` prüfen.
- **K9 (Mittel) — `game.js:1165,2090`, `viertel_laeden.js:575,585,622`, `viertel_platz.js:420` (`parkerRaeumen` in `sperre`):** Jeder einzelne `K.sperre()`-Aufruf ruft `parkerRaeumen()` auf und scannt alle aktiven `staticParked` sämtlicher Kacheln.
  - *Ablauf:* `baueLaeden` ruft `K.sperre` einzeln je Kübel/Aufsteller/Stufe (Dutzende Male in einem Frame am Uhrtürmchen und je 60-m-Paket in `viertel_berger.js:42,64`), `bauePlatz` 9× → zehntausende `barrierHit`-Prüfungen in einem Frame. Zudem blendet `parkerWeg` (`game.js:1163`) beim Paketbau in 45 m Sichtweite (`viertel_berger.js:64`) oder um 07:00 Uhr (`viertel_markt.js:452`) bereits sichtbare Parkautos vor den Augen des Spielers dauerhaft aus.
  - *Hinweis:* `parkerRaeumen` einmal gesammelt am Ende des Viertel-Bauschritts (oder nur im Umkreis der neuen Segmente) ausführen, statt je Einzelsperre.
- **K10 (Mittel) — `einsteigen.js:10-13`, `kulissenrad.js:9-10` (`ziel()`-Priorität & 2D-Höhenfehler):**
  - *Ablauf A (2D vs. 3D):* `KRAD.naechstes` prüft nur `(x, z)` ohne `y`. Auf einer Brücke/Treppe/Dach über einem Fahrradständer (`r.d < 2,6 m`) zeigt das HUD `E · Fahrrad nehmen`, und `E` teleportiert den Spieler hinunter auf die Straße.
  - *Ablauf B (Priorität):* Steht ein `cars`-Auto 3,9 m entfernt (`best != null`), ein `staticParked`-Auto direkt davor (1,2 m) und ein Kulissenrad 2,5 m weg, überspringt `if (!best)` `staticParked` und `radZuerst(2.5, 3.9)` wählt das 2,5 m entfernte Rad. (Außerdem subtrahiert `radZuerst` bei `cannon`/`heli` noch einmal `-1 m` auf das bereits reduzierte `bd`.)

### Geprüft ohne Befund
- **Kachel-Besitz & Abbau (`KRAD`):** `game.js:2041,2159-2164,2206-2209`, `kulissenrad.js:28,31-36`, `dispose.js:15-19` — `geo`/`shLambert` sind `shared`, `InstancedMesh` liegt in `t.grp` und wird via `im.dispose()` freigegeben, `KRAD.liste` über `OWN_LISTS` geleert.
- **`const`-Reihenfolge (`game.js`):** `KRAD` (`1751`) liegt vor `EIN` (`2021`), `OWN_LISTS` (`2041`), `streamInit` (`2281`), `X.radDazu` (`2380`), `window.G` (`2542`) — keine TDZ.
- **Viertel-Abbau nach Rad-Mitnahme:** `viertel_platz.js:420-421`, `viertel_kern.js:66-69,76` — `los()` entfernt die Sperre sauber aus `frei` und `barrierGrid`; `drop()` entsorgt `rg` und trägt das Rad aus `KRAD.liste` aus, das echte Rad in `cars` bleibt heil.

---

## Runde 4 (Claude Code)

- **K7 übernommen:** Neben Hindernissen wird die Lenkung nicht mehr zurückgesetzt. Freigeschoben wird nur, wenn es weder vor noch zurück geht, und nur an eine ganz freie Stelle. `tools/losfahren.test.mjs` fährt dafür den echten `driveCar`; der Stand aus Runde 2 fällt dort durch.
- **K8 übernommen:** `kreuzt` gilt für jeden Schritt, auch von außerhalb des Radius, und auch genau durch einen Eckpunkt. Wer mit der Mitte genau auf einer Zaunlinie steht, darf nach beiden Seiten weg, sonst säße er fest.
- **K9 übernommen:** `sperre` setzt nur ein Merkzeichen, `parkerRaeumen` läuft höchstens einmal je Bild. Dass ein Auto beim Aufbau sichtbar verschwindet, bleibt möglich; die Alternative wäre ein Auto auf dem Poller.
- **K10 übernommen:** Räder nur bei höchstens 2 m Höhenunterschied; das Auto der Parkreihe direkt vor der Figur schlägt das weiter entfernte. Der doppelte Abzug bei Wasserwerfer und Hubschrauber ist weg.
- **Ausreißer:** Ein Parkauto der Nachbarkachel stand 23 cm neben einem abgestellten Rad. `buildParked` beachtet jetzt auch Möbel und Räder jenseits der Kachelgrenze, `KRAD.baue` umgekehrt die Parkautos.

---

## Runde 5 (Antigravity)

### Status K7–K10
- **K7 (`Erledigt`):** `fahren.js:82-86` trennt Haus- und Barriere-Fall sauber; Lenkung wird neben Zäunen nicht mehr zurückgesetzt, `freischieben()` greift nur wenn vorwärts und rückwärts blockiert sind (Folgefehler in `K11`).
- **K8 (`Erledigt`):** `hindernis.js:11,24` prüft `kreuzt` jetzt für jeden Schritt (auch ab `v2 >= R2`) und mit `<= 0` auf die Segment-Endpunkte (Ecken dicht, keine Kollinear-Fehlalarme).
- **K9 (`Erledigt`):** `game.js:1166-1167,2092,2200,2403` sammelt über `parkerPruefen` auf höchstens einen `parkerRaeumen()`-Lauf je Bild.
- **K10 (`Erledigt`):** `kulissenrad.js:8-11`, `viertel_platz.js:421` und `einsteigen.js:11-14` prüfen 2 m Höhenabstand, priorisieren nahe `staticParked` korrekt und vermeiden den Doppel-Abzug bei `cannon`/`heli`; auch der Nachbarkachel-Abgleich (`game.js:1103-1110,1753`, `kulissenrad.js:15,37`) ist sauber.

### Neuer Fehler durch diesen Commit (`K11`, `Offen`)
- **K11 (Hoch) — `fahren.js:81,86,88,101` (`freischieben()` löst Schein-Aufprall bis zur Explosion bei 0 km/h aus):** `freischieben()` wird jetzt neu für Barriere-Fallen aufgerufen (`fahren.js:86`) und sucht mit `rr + 0.25` größere Sprünge (`d` bis `3,0 m`, `fahren.js:81`), setzt bei `done === true` aber `hit` (`2`) nicht auf `0`.
  - *Konkreter Ablauf:* Fahrzeug steckt bei 0 km/h zwischen zwei Pollern (wie `falle` in `tools/losfahren.test.mjs:52`, `d = 1,2 m`). `freischieben()` versetzt `p` in einem Bild um `1,2 m`, `hit` bleibt `2` → `fahren.js:88` berechnet `impact = 1,2 / dt`: bei 60 Hz `72 m/s` (`49,3 HP` Schaden → ein Fahrrad mit `40 HP` stürzt sofort per `explode`/`tipBike`), bei 144 Hz (Gaming-PC) `172,8 m/s` (`126,9 HP` Schaden → `explode(c)` sprengt das Spielerauto sofort bei 0 km/h; bei 60 Hz ebenso ab `d = 2,4 m`). Im Test unbemerkt, weil `explode` als `nichts` gemockt ist.
  - *Behebung:* In `fahren.js:81` `else { u.speed *= 0.5; hit = 0; }`.

---

## Runde 6 (Claude Code)

- **K11 übernommen:** Nach dem Freischieben gilt `hit = 0`. Der Fehler steckte beim Freischieben aus Hauswänden schon vorher im Spiel. Der Test lässt `explode` nicht mehr ins Leere laufen und prüft, dass das Auto heil bleibt; der Stand aus Runde 4 fällt dort durch.

---

## Runde 7 (Antigravity)

- **K11 (`Erledigt`):** `fahren.js:81` setzt nach erfolgreichem `freischieben()` jetzt `hit = 0`, sodass `impact` (`fahren.js:88`) `0` bleibt und weder Dellen, Schaden noch Explosionen ausgelöst werden. `tools/losfahren.test.mjs:46,52` deckt das mit `knall` und `hp === 100` sauber ab.
- **Ergebnis:** Keine weiteren Fehler gefunden; alle Punkte `K1`–`K11` sind `Erledigt`.
