"""Trauf- und Firsthöhe aus LoD2 Hessen in die Spielkacheln schreiben (#313, schlanke Fassung).

Das Spiel zeichnet Dächer weiter selbst (game.js, Dachbau in der Hausschleife und `roofHeight`): aus `h` (Traufhöhe über Grund),
`rh` (Firsthöhe minus Traufhöhe) und dem Grundriss leitet es Sattel- oder Walmdach ab. Dieses Werkzeug füllt
nur diese drei Felder (`h`, `rh`, `r`) mit amtlichen Höhen statt der Schätzung aus OSM-Geschosszahlen.

Aufruf (Python mit -I, die GML-Dateien sind fremde Daten):
    python3 -I tools/lod2_daecher.py index <ordner-mit-lod2-zips> <teile.json>   # einmal alle ZIPs lesen
    python3 -I tools/lod2_daecher.py apply <teile.json> <kachel> [<kachel> ...]  # Kacheln umschreiben
    python3 -I tools/lod2_daecher.py apply <teile.json> --alle

Regeln je OSM-Haus (Zuordnung: Mittelpunkt des LoD2-Teils im OSM-Umriss, Flächenverhältnis 0,5–2):
- Höhen kommen vom flächengrößten Teil; deckt er weniger als 60 % der zugeordneten Fläche, bleibt das Haus wie es ist.
- Flachdach (roofType 1000 oder First weniger als 1,5 m über Traufe): bleibt flach, `h` = Oberkante.
- Sattel- (roofType 3100), Walm- (3200) oder Krüppelwalmdach (3300) auf einem Grundriss, den das Spiel als Dach
  zeichnen kann: `h` = Traufe, `rh` = First - Traufe, `r` = gabled (3100) bzw. hipped.
- Sonst (Pult-, Mansard-, Mischformen oder verwinkelter Grundriss): flach auf halber Dachhöhe.
- Häuser ohne Treffer, mit eigener Unterkante (`mh`) oder mit Namen (Wahrzeichen, Turmhöhen aus #96) bleiben unverändert.

Quelle und Lizenz: siehe tools/lod2_messen.py, credits.html, CREDITS.md. Rohdaten nie ins Repo.
"""
import glob, importlib.util, json, math, os, sys, time, zipfile
import xml.etree.ElementTree as ET

_spec = importlib.util.spec_from_file_location("lod2_messen", os.path.join(os.path.dirname(os.path.abspath(__file__)), "lod2_messen.py"))
M = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(M)
B, G, TS = M.B, M.G, M.TS


def index(zdir, out):
    t0 = time.time(); teile = {}
    for fn in sorted(os.listdir(zdir)):
        if not fn.endswith(".zip"): continue
        with zipfile.ZipFile(os.path.join(zdir, fn)) as z:
            for name in z.namelist():
                if not name.endswith(".gml"): continue
                with z.open(name) as fh:
                    for ev, el in ET.iterparse(fh, events=("end",)):
                        if el.tag not in (B + "Building", B + "BuildingPart"): continue
                        rt = el.find(B + "roofType")
                        ground, rz = [], []
                        for child in el:
                            if child.tag != B + "boundedBy": continue
                            for s in child:
                                if s.tag == B + "GroundSurface": ground += M.polys(s)
                                elif s.tag == B + "RoofSurface": rz += [p[2] for g in M.polys(s) for p in g]
                        if ground and rz:
                            g = max(ground, key=len)
                            gp = [M.game_xz(p[0], p[1]) for p in g]
                            cx = sum(p[0] for p in gp) / len(gp); cz = sum(p[1] for p in gp) / len(gp)
                            z0 = min(p[2] for r in ground for p in r)
                            k = f"{math.floor(cx / TS)}_{math.floor(cz / TS)}"
                            teile.setdefault(k, []).append([round(cx, 2), round(cz, 2), round(M.area(gp), 1), round(z0, 2),
                                                            round(min(rz), 2), round(max(rz), 2), rt.text if rt is not None else ""])
                        if el.tag == B + "Building": el.clear()
        print(fn, sum(len(v) for v in teile.values()), f"{time.time() - t0:.0f} s", flush=True)
    json.dump(teile, open(out, "w"), separators=(",", ":"))


def oriented_ok(p):
    """Wie orientedBox() in game.js: zeichnet das Spiel auf diesem Grundriss ein Sattel-/Walmdach?"""
    if len(p) > 12: return False
    best, ux, uz = 0, 1, 0
    for i in range(len(p)):
        q = p[(i + 1) % len(p)]; dx, dz = q[0] - p[i][0], q[1] - p[i][1]; l = dx * dx + dz * dz
        if l > best: best = l; ux, uz = dx / math.sqrt(l), dz / math.sqrt(l)
    vx, vz = -uz, ux
    us = [x * ux + z * uz for x, z in p]; vs = [x * vx + z * vz for x, z in p]
    box = (max(us) - min(us)) * (max(vs) - min(vs)) or 1
    return M.area(p) / box > 0.6 and (max(vs) - min(vs)) < 24


def apply(teile, key, stat):
    path = f"data/tiles/{key}.json"
    if not os.path.exists(path): return
    raw = open(path).read(); tile = json.loads(raw)
    tx, tz = map(int, key.split("_"))
    near = [t for dx in (-1, 0, 1) for dz in (-1, 0, 1) for t in teile.get(f"{tx + dx}_{tz + dz}", [])]
    if not near or not tile.get("buildings"): return
    for b in tile["buildings"]:
        stat["osm"] += 1
        if "mh" in b or "n" in b or "base" in b: continue
        poly = [tuple(q) for q in b["p"]]
        xs = [q[0] for q in poly]; zs = [q[1] for q in poly]
        m = [t for t in near if min(xs) <= t[0] <= max(xs) and min(zs) <= t[1] <= max(zs) and M.inside((t[0], t[1]), poly)]
        if not m: continue
        la = sum(t[2] for t in m); a = M.area(poly) or 1
        if not (0.5 <= la / a <= 2.0): continue
        g = max(m, key=lambda t: t[2])
        if g[2] < 0.6 * la: stat["komplex"] += 1; continue
        _, _, _, z0, t, f, rt = g
        trauf, first = t - z0, f - z0
        if trauf < 2 or first > 150: continue
        stat["treffer"] += 1
        if rt == "1000" or first - trauf < 1.5:
            b["h"] = round(first, 1); b["rh"] = 0; b.pop("r", None); stat["flach"] += 1
        elif rt in ("3100", "3200", "3300") and oriented_ok(poly):
            b["h"] = round(trauf, 1); b["rh"] = round(first - trauf, 1)
            b["r"] = "gabled" if rt == "3100" else "hipped"
            stat["geneigt"] += 1
        else:
            b["h"] = round((trauf + first) / 2, 1); b["rh"] = 0; b.pop("r", None); stat["halb"] += 1
    new = json.dumps(tile, separators=(",", ":"), ensure_ascii=False)
    stat["kb0"] += len(raw.encode()); stat["kb1"] += len(new.encode())
    if new != raw: open(path, "w").write(new)


if __name__ == "__main__":
    if sys.argv[1] == "index": index(sys.argv[2], sys.argv[3]); sys.exit()
    teile = json.load(open(sys.argv[2]))
    keys = [os.path.basename(p)[:-5] for p in glob.glob("data/tiles/*_*.json")] if sys.argv[3] == "--alle" else sys.argv[3:]
    stat = dict(osm=0, treffer=0, flach=0, geneigt=0, halb=0, komplex=0, kb0=0, kb1=0); t0 = time.time()
    for k in sorted(keys): apply(teile, k, stat)
    print(json.dumps(stat), f"Groesse {100 * (stat['kb1'] - stat['kb0']) / max(1, stat['kb0']):+.1f} %", f"{time.time() - t0:.0f} s")
