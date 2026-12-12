"""Höhen flacher Treppen aus dem DGM1 Hessen in 1-m-Auflösung (HVBG, Datenlizenz Deutschland Zero 2.0), 13.12.2026.

Das Spielgelände hat 4 m Rasterweite, eine Treppe von 2 m Länge verschwindet darin. Für jede Treppe ohne Höhe im Spielgelände
wird ein kleiner Ausschnitt geholt und der Unterschied zwischen ihren Enden gemessen. Ergebnis: tools/treppen_dgm1.json
{"x,z,x,z": Höhe Ende minus Höhe Anfang in m}; gelesen von tools/wege_stufen.py (flache). Läuft weiter, wo es aufgehört hat.

Aufruf im Repo: python3 -I tools/treppen_dgm1.py   (braucht data/raw/treppen.json, holt wege_stufen.py)
"""
import collections, json, math, os, re, sys, time, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch_dgm_ffm import ll, utm32
URL = "https://inspire-hessen.de/raster/dgm1/ows?SERVICE=WCS&REQUEST=GetCoverage&VERSION=2.0.1&COVERAGEID=he_dgm1&SUBSET=E({},{})&SUBSET=N({},{})&FORMAT=application/gml%2Bxml"
ZIEL = "tools/treppen_dgm1.json"


def ausschnitt(e0, n0, e1, n1):
    """Höhen im Rechteck als Funktion h(E, N)"""
    for versuch in range(5):
        try: xml = urllib.request.urlopen(urllib.request.Request(URL.format(e0, e1, n0, n1), headers={"User-Agent": "dgm1-stairs/1.0"}), timeout=60).read().decode(); break
        except Exception as e: print("  Fehler", str(e)[:80], flush=True); time.sleep(5 + versuch * 15)
    else: raise SystemExit("WCS nicht erreichbar")
    zahl = lambda t: [float(v) for v in re.search(rf"<gml:{t}>([^<]*)</gml:{t}>", xml).group(1).split()]
    lo, hi = zahl("low"), zahl("high"); W, H = int(hi[0] - lo[0] + 1), int(hi[1] - lo[1] + 1)
    o = [float(v) for v in re.search(r"<gml:origin>.*?<gml:pos>([^<]*)</gml:pos>", xml, re.S).group(1).split()]
    v = [float(x) for x in re.search(r"<gml:tupleList[^>]*>([^<]*)</gml:tupleList>", xml).group(1).replace(",", " ").split()]; assert len(v) == W * H
    spalten = 'axisOrder="+2 +1"' in xml
    def h(E, N):
        x, y = E - o[0], o[1] - N; i, j = int(math.floor(x)), int(math.floor(y)); i, j = min(max(i, 0), W - 2), min(max(j, 0), H - 2); a, b = min(max(x - i, 0), 1), min(max(y - j, 0), 1)
        g = lambda i, j: v[i * H + j] if spalten else v[j * W + i]
        return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b
    return h


def ende(h, p, q, vor):
    """Median um einen Punkt, vor m hinter dem Treppenende p (von q aus gesehen)"""
    l = math.dist(p, q) or 1; dx, dz = (p[0] - q[0]) / l, (p[1] - q[1]) / l; w = []
    for a in (vor - 0.5, vor, vor + 0.5):
        for s in (-0.6, 0, 0.6): w.append(h(*utm32(*ll(p[0] + dx * a - dz * s, p[1] + dz * a + dx * s))))
    return sorted(w)[4]


def main():
    import glob
    from road_cuts import Dem
    from wege_stufen import osm, stationen
    tiles = {tuple(map(int, os.path.basename(f)[:-5].split("_"))): json.load(open(f, encoding="utf-8")) for f in glob.glob("data/tiles/*_*.json")}
    TH = Dem().TH; treppe, _ = osm(tiles); fertig = json.load(open(ZIEL)) if os.path.exists(ZIEL) else {}; offen = collections.defaultdict(list)
    for d in tiles.values():
        for r in d.get("paths", []):
            if "st" not in r: continue
            p = [(q[0], q[1]) for q in r["p"]]; hs = [TH(*q) for q in stationen(p, 1.0) + [p[-1]]]; k = ",".join(str(v) for q in (p[0], p[-1]) for v in q)
            if max(hs) - min(hs) < 0.3 and k not in fertig: offen[math.floor(p[0][0] / 60), math.floor(p[0][1] / 60)].append((k, p))
    print(sum(map(len, offen.values())), "Treppen in", len(offen), "Ausschnitten", flush=True)
    for n, g in enumerate(offen.values()):
        c = [utm32(*ll(*q)) for _, p in g for q in p]; h = ausschnitt(math.floor(min(q[0] for q in c)) - 6, math.floor(min(q[1] for q in c)) - 6, math.ceil(max(q[0] for q in c)) + 6, math.ceil(max(q[1] for q in c)) + 6)
        for k, p in g: fertig[k] = [round(ende(h, p[-1], p[-2], v) - ende(h, p[0], p[1], v), 2) for v in (0.5, 1.5)]
        if n % 50 == 49: open(ZIEL, "w").write(json.dumps(fertig, separators=(",", ":"))); print(n + 1, flush=True)
        time.sleep(0.1)
    open(ZIEL, "w").write(json.dumps(fertig, separators=(",", ":"), sort_keys=True))


if __name__ == "__main__": main()
