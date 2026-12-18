"""LoD2 Hessen -> Dachformen je OSM-Haus einer Spielkachel messen (#313, Schritt 1, nur messen).

Aufruf (Python mit -I, die GML-Dateien sind fremde Daten):
    python3 -I tools/lod2_messen.py <ordner-mit-lod2-zips> <kachel> [<kachel> ...]
    NUR_HOEHEN=1 ...                                            # nur Trauf- und Firsthöhe, ohne Dachflächen
    python3 -I tools/lod2_messen.py <ordner> --haus <kachel> <name>  # LoD2-Teile im OSM-Umriss eines benannten Hauses
    python3 -I tools/lod2_messen.py <ordner> --suche <x> <z>     # LoD2-Häuser an einem Spielpunkt (Höhen)

Quelle: 3D-Gebäudemodelle LoD2, Hessische Verwaltung für Bodenmanagement und Geoinformation (HVBG),
gds.hessen.de Downloadcenter, ein ZIP je Stadtbezirk mit einer CityGML-1.0-Datei in ETRS89/UTM32 und
DHHN2016-Normalhöhen. Lizenz laut ISO-Metadaten des Anbieters (geoportal.hessen.de, Datensatz
d7997493-bdf2-4025-86e9-45c5432cdb4f): Datenlizenz Deutschland – Zero – Version 2.0; der Eintrag auf
opendata.hessen.de nennt Namensnennung 2.0. Quellenangabe in credits.html/CREDITS.md erfüllt beides.

Schreibt nichts ins Repo. Gibt je Kachel aus: Trefferquote, KB vorher/nachher (roh und gzip), Bauzeit.
"""
import gzip, json, math, os, sys, time, zipfile
import xml.etree.ElementTree as ET

lat0, lon0 = 50.129441, 8.7096938  # wie tools/build_city.py
R = 6371000.0
TS = 500
NS = {"gml": "http://www.opengis.net/gml", "bldg": "http://www.opengis.net/citygml/building/1.0"}
G = "{http://www.opengis.net/gml}"
B = "{http://www.opengis.net/citygml/building/1.0}"


def utm_to_ll(E, N, zone=32):
    """Inverse UTM (GRS80) nach Snyder/Krüger, Genauigkeit im cm-Bereich."""
    a, f = 6378137.0, 1 / 298.257222101
    k0, e2 = 0.9996, f * (2 - f)
    ep2 = e2 / (1 - e2)
    x, y = E - 500000.0, N
    M = y / k0
    mu = M / (a * (1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256))
    e1 = (1 - math.sqrt(1 - e2)) / (1 + math.sqrt(1 - e2))
    p1 = (mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * math.sin(2 * mu) + (21 * e1 ** 2 / 16 - 55 * e1 ** 4 / 32) * math.sin(4 * mu)
          + (151 * e1 ** 3 / 96) * math.sin(6 * mu) + (1097 * e1 ** 4 / 512) * math.sin(8 * mu))
    C1 = ep2 * math.cos(p1) ** 2
    T1 = math.tan(p1) ** 2
    N1 = a / math.sqrt(1 - e2 * math.sin(p1) ** 2)
    R1 = a * (1 - e2) / (1 - e2 * math.sin(p1) ** 2) ** 1.5
    D = x / (N1 * k0)
    lat = p1 - (N1 * math.tan(p1) / R1) * (D ** 2 / 2 - (5 + 3 * T1 + 10 * C1 - 4 * C1 ** 2 - 9 * ep2) * D ** 4 / 24
                                          + (61 + 90 * T1 + 298 * C1 + 45 * T1 ** 2 - 252 * ep2 - 3 * C1 ** 2) * D ** 6 / 720)
    lon = (D - (1 + 2 * T1 + C1) * D ** 3 / 6 + (5 - 2 * C1 + 28 * T1 - 3 * C1 ** 2 + 8 * ep2 + 24 * T1 ** 2) * D ** 5 / 120) / math.cos(p1)
    return math.degrees(lat), (zone - 1) * 6 - 180 + 3 + math.degrees(lon)


def game_xz(E, N):
    lat, lon = utm_to_ll(E, N)
    return (math.radians(lon - lon0) * R * math.cos(math.radians(lat0)), -math.radians(lat - lat0) * R)


def polys(el):
    out = []
    for pl in el.iter(G + "posList"):
        v = [float(t) for t in pl.text.split()]
        out.append([(v[i], v[i + 1], v[i + 2]) for i in range(0, len(v) - 2, 3)])
    return out


def read_buildings(path, box):
    """Alle Gebäude/Gebäudeteile eines ZIPs, deren Bodenfläche in box (UTM) liegt."""
    res = []
    with zipfile.ZipFile(path) as z:
        for name in z.namelist():
            if not name.endswith(".gml"): continue
            with z.open(name) as fh:
                for ev, el in ET.iterparse(fh, events=("end",)):
                    if el.tag not in (B + "Building", B + "BuildingPart"): continue
                    gid = el.get(G + "id")
                    mh = el.find(B + "measuredHeight")
                    rt = el.find(B + "roofType")
                    ground, roof, wall = [], [], 0
                    for child in el:
                        if child.tag != B + "boundedBy": continue
                        for s in child:
                            if s.tag == B + "GroundSurface": ground += polys(s)
                            elif s.tag == B + "RoofSurface": roof += polys(s)
                    if ground:
                        cx = sum(p[0] for g in ground for p in g) / sum(len(g) for g in ground)
                        cy = sum(p[1] for g in ground for p in g) / sum(len(g) for g in ground)
                        if box[0] <= cx <= box[2] and box[1] <= cy <= box[3]:
                            res.append({"id": gid, "ground": ground, "roof": roof,
                                        "mh": float(mh.text) if mh is not None else None,
                                        "rt": rt.text if rt is not None else None})
                    if el.tag == B + "Building": el.clear()
    return res


def inside(pt, poly):
    x, z = pt
    c = False
    j = len(poly) - 1
    for i in range(len(poly)):
        xi, zi = poly[i]; xj, zj = poly[j]
        if (zi > z) != (zj > z) and x < (xj - xi) * (z - zi) / ((zj - zi) or 1e-12) + xi: c = not c
        j = i
    return c


def area(poly):
    return abs(sum(poly[i][0] * poly[i - 1][1] - poly[i - 1][0] * poly[i][1] for i in range(len(poly)))) / 2


def tile_box_utm(tx, tz, margin=60):
    # Spielkachel -> UTM-Rahmen über die Ecken (Rückrechnung per Newton-freier Näherung: Ecken numerisch suchen)
    ox, on = 479300.0, 5553300.0
    # Ursprung numerisch finden
    for _ in range(30):
        gx, gz = game_xz(ox, on)
        ox -= gx; on += gz
    x0, z0 = tx * TS, tz * TS
    return (ox + x0 - margin, on - (z0 + TS) - margin, ox + x0 + TS + margin, on - z0 + margin)


def measure(zdir, key):
    tx, tz = map(int, key.split("_"))
    t0 = time.time()
    box = tile_box_utm(tx, tz)
    blds = []
    for fn in sorted(os.listdir(zdir)):
        if fn.endswith(".zip"): blds += read_buildings(os.path.join(zdir, fn), box)
    tile = json.load(open(f"data/tiles/{key}.json"))
    osm = tile["buildings"]
    for b in blds:
        g = max(b["ground"], key=lambda r: len(r))
        gp = [game_xz(p[0], p[1]) for p in g]
        b["gp"] = gp
        b["c"] = (sum(p[0] for p in gp) / len(gp), sum(p[1] for p in gp) / len(gp))
        b["a"] = area(gp)
        b["z0"] = min(p[2] for r in b["ground"] for p in r)
    hits = 0
    new = json.loads(json.dumps(tile))
    for i, h in enumerate(osm):
        poly = [tuple(p) for p in h["p"]]
        a = area(poly) or 1
        m = [b for b in blds if b["roof"] and inside(b["c"], poly)]
        if not m: continue
        la = sum(b["a"] for b in m)
        if not (0.5 <= la / a <= 2.0): continue
        hits += 1
        z0 = min(b["z0"] for b in m)
        faces = []
        zs = []
        for b in m:
            for r in b["roof"]:
                pts = []
                for E, N, Z in r[:-1] if r[0] == r[-1] else r:
                    x, z = game_xz(E, N)
                    pts += [round(x, 1), round(z, 1), round(Z - z0, 1)]
                    zs.append(Z - z0)
                faces.append(pts)
        roofmin = min(zs)
        new["buildings"][i]["d"] = {"t": round(roofmin, 1), "f": round(max(zs), 1)} if os.environ.get("NUR_HOEHEN") else {"t": round(roofmin, 1), "f": round(max(zs), 1), "fl": faces}
    raw0 = json.dumps(tile, separators=(",", ":")).encode()
    raw1 = json.dumps(new, separators=(",", ":")).encode()
    dt = time.time() - t0
    on_disk = os.path.getsize(f"data/tiles/{key}.json")
    print(f"Kachel {key}: OSM-Häuser {len(osm)}, LoD2-Häuser/Teile im Rahmen {len(blds)}, Treffer {hits} "
          f"({100 * hits / max(1, len(osm)):.0f} %), Datei {on_disk / 1024:.0f} KB, kompakt {len(raw0) / 1024:.0f} KB -> {len(raw1) / 1024:.0f} KB "
          f"(+{100 * (len(raw1) - len(raw0)) / len(raw0):.0f} %), gzip {len(gzip.compress(raw0)) / 1024:.0f} KB -> "
          f"{len(gzip.compress(raw1)) / 1024:.0f} KB (+{100 * (len(gzip.compress(raw1)) - len(gzip.compress(raw0))) / len(gzip.compress(raw0)):.0f} %), "
          f"Bauzeit {dt:.1f} s")


def suche(zdir, x, z, r=40):
    ox, on = 479300.0, 5553300.0
    for _ in range(30):
        gx, gz = game_xz(ox, on)
        ox -= gx; on += gz
    E, N = ox + x, on - z
    box = (E - r, N - r, E + r, N + r)
    for fn in sorted(os.listdir(zdir)):
        if not fn.endswith(".zip"): continue
        for b in read_buildings(os.path.join(zdir, fn), box):
            z0 = min(p[2] for g in b["ground"] for p in g)
            top = max((p[2] for g in b["roof"] for p in g), default=z0)
            print(f"{fn} {b['id']} Dachtyp {b['rt']} measuredHeight {b['mh']} Boden {z0:.1f} m NHN, höchster Dachpunkt {top:.1f} m NHN "
                  f"= {top - z0:.1f} m über Boden")


def haus(zdir, key, name):
    """LoD2-Teile, deren Mittelpunkt im OSM-Umriss des benannten Hauses liegt, mit Höhe über Boden."""
    ox, on = 479300.0, 5553300.0
    for _ in range(30):
        gx, gz = game_xz(ox, on)
        ox -= gx; on += gz
    for h in json.load(open(f"data/tiles/{key}.json"))["buildings"]:
        if h.get("n") != name: continue
        poly = [tuple(p) for p in h["p"]]
        xs = [p[0] for p in poly]; zs = [p[1] for p in poly]
        box = (ox + min(xs) - 80, on - max(zs) - 80, ox + max(xs) + 80, on - min(zs) + 80)  # UTM-Gitter ist gegen Spielnorden gedreht
        print(f"{name} ({key}): OSM-Fläche {area(poly):.0f} m², Kachelhöhe {h.get('h')}")
        for fn in sorted(os.listdir(zdir)):
            if not fn.endswith(".zip"): continue
            for b in read_buildings(os.path.join(zdir, fn), box):
                gp = [game_xz(q[0], q[1]) for g in b["ground"] for q in g]
                c = (sum(q[0] for q in gp) / len(gp), sum(q[1] for q in gp) / len(gp))
                if not inside(c, poly): continue
                z0 = min(q[2] for g in b["ground"] for q in g)
                top = max((q[2] for g in b["roof"] for q in g), default=z0)
                print(f"  {fn} {b['id']} Dachtyp {b['rt']} measuredHeight {b['mh']} -> {top - z0:.1f} m über Boden")


if __name__ == "__main__":
    zdir = sys.argv[1]
    if sys.argv[2] == "--haus":
        haus(zdir, sys.argv[3], sys.argv[4])
    elif sys.argv[2] == "--suche":
        suche(zdir, float(sys.argv[3]), float(sys.argv[4]))
    else:
        for k in sys.argv[2:]: measure(zdir, k)
