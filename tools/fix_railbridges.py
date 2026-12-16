"""Einmalig (#226): Eisenbahnbrücken in den fertigen Kacheln nachziehen, ohne Rohdaten.
Aufruf im Repo: python3 -I tools/fix_railbridges.py [--dry]"""
import array, glob, json, math, os, struct, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from railbridges import lift_rails

TS = 500; DEM_N = 126; DEM_STEP = 4
_dem = {}
def dem_tile(tx, tz):
    k = (tx, tz)
    if k not in _dem:
        fn = f"data/dem/{tx}_{tz}.bin"
        if os.path.exists(fn):
            b = open(fn, "rb").read(); _dem[k] = array.array("f", (v / 100 - 50 for v in struct.unpack(f"<{DEM_N * DEM_N}H", b)))
        else: _dem[k] = None
    return _dem[k]
def TH(x, z):  # Gelände wie in build_tiles.py
    tx, tz = math.floor(x / TS), math.floor(z / TS); H = dem_tile(tx, tz)
    if H is None: return 0.0
    fx = (x - tx * TS) / DEM_STEP; fz = (z - tz * TS) / DEM_STEP
    ix = min(DEM_N - 2, max(0, int(fx))); iz = min(DEM_N - 2, max(0, int(fz))); u = min(1, max(0, fx - ix)); v = min(1, max(0, fz - iz))
    n = DEM_N; h00 = H[iz * n + ix]; h10 = H[iz * n + ix + 1]; h01 = H[(iz + 1) * n + ix]; h11 = H[(iz + 1) * n + ix + 1]
    return (h00 * (1 - u) + h10 * u) * (1 - v) + (h01 * (1 - u) + h11 * u) * v

files = sorted(f for f in glob.glob("data/tiles/*_*.json"))
tiles = {f: json.load(open(f, encoding="utf-8")) for f in files}
before = {f: json.dumps(d.get("rails")) for f, d in tiles.items()}
rails = [r for d in tiles.values() for r in d.get("rails", [])]
roads = [r for d in tiles.values() for r in d.get("roads", [])]
n = lift_rails(rails, roads, TH)
dirty = [f for f, d in tiles.items() if json.dumps(d.get("rails")) != before[f]]
lift = max((y - TH(*p) for r in rails if "ry" in r for y, p in zip(r["ry"], r["p"])), default=0)
print(n, "Gleisstücke angehoben,", len(dirty), "Kacheln, größte Höhe über Gelände", round(lift, 1), "m")
if "--dry" not in sys.argv:
    for f in dirty: open(f, "w", encoding="utf-8").write(json.dumps(tiles[f], separators=(",", ":"), ensure_ascii=False))
