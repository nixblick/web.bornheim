#!/usr/bin/env bash
# verify.sh -- das eine Pruefkommando des Repos (creaVisions Hausregel 4). Nur leichte Pruefungen ohne
# Browser, also tagsueber erlaubt (CLAUDE.md "Spieltests nur nachts"):
#   1. node --check auf jede JS-Datei (Spiel und tools/)
#   2. python3 tools/podcast.py --pruefen (Folgen hoechstens 30 MB, #284)
#   3. node tools/streaming.test.mjs (Kachel-Streaming aus game.js mit Attrappen, #269)
#   4. node tools/gleisbruecke.test.mjs (Eisenbahnbruecke in den Kacheln, #226)
#   5. node tools/strassenhoehe.test.mjs (Straßen unter Bahndämmen, Stadien; tools/road_cuts.py, gelaende_stellen.py)
#   6. node tools/boden.test.mjs (Geländenetz am Mainufer, boden.js)
#   7. node tools/wege.test.mjs (Wegkappen, Plätze, Fußgängerbrücken, Stufen; tools/wege_stufen.py)
#   8. node tools/treppen.test.mjs (Treppenstufen, Wege auf Stützmauern; treppen.js)
#   9. node --test tools/strassennetz.test.mjs (Läufe nur über benannte Straßen, strassennetz.js, #278)
# ESLint/tsc und die Browser-Proben laufen im Workflow "Spieltest" auf GitHub.
# Letzte Zeile: VERIFY GRUEN oder VERIFY ROT, Rueckgabe 0 nur bei gruen.
set -uo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.." || exit 2

rot=0; n=0
for j in *.js tools/*.js tools/*.mjs; do
  [ -f "$j" ] || continue
  n=$((n+1))
  if ! out=$(node --check "$j" 2>&1); then
    echo "SYNTAX ROT: $j"; echo "$out" | head -n 5; rot=1
  fi
done
echo "node --check: $n Dateien"

python3 tools/podcast.py --pruefen || rot=1
node tools/streaming.test.mjs || rot=1
node tools/gleisbruecke.test.mjs || rot=1
node tools/strassenhoehe.test.mjs || rot=1
node tools/boden.test.mjs || rot=1
node tools/wege.test.mjs || rot=1
node tools/treppen.test.mjs || rot=1
node --test tools/strassennetz.test.mjs >/dev/null || { echo 'strassennetz.test ROT'; rot=1; }

if [ "$rot" = 0 ]; then echo "VERIFY GRUEN"; else echo "VERIFY ROT"; fi
exit $rot
