"""Einzelne falsche Stellen im Geländemodell begradigen (12.12.2026).

Stadien: das Modell steht flach auf der Höhe der Spielfeldmitte, im Geländemodell steckt aber noch der alte Wall; er
ragte durch die Tribünen. Innen eben, außen weicher Übergang (beim Waldstadion auch als begehbare Rampe zum Eingang).
Bahnen: Straßenstücke, unter denen das Geländemodell eine Grube oder eine Dachkante hat. tools/road_cuts.py findet sie
nicht: es senkt nur Höcker mit zwei steilen Flanken ab.
U-Bahn-Schächte (#373): Im Geländemodell steckt der echte Treppenschacht der Eingänge. Straßenbänder und Pflaster liegen
über dem Loch, Figuren liefen auf dessen Grund und versanken bis zur Hüfte. Die Schächte werden bis zur Umgebung gefüllt.
Nach einem Neubau der Höhenkacheln nach tools/road_cuts.py laufen lassen. Mehrfach aufrufbar.

Aufruf im Repo: python3 -I tools/gelaende_stellen.py [--dry]
"""
import glob, json, math, os, struct, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from road_cuts import DEM_N, STEP, Dem

# Mitte und Halbachsen wie markStadium in game.js; innen: ebener Teil (Anteil des Radius), aussen: Breite des Übergangs (m)
STADIEN = [("Waldstadion", -4581.8, 6765.9, 125, 122, 1.04, 40), ("FSV-Stadion", 960.9, 150.1, 76, 90, 1.0, 14)]
# Punkte, Höhe am Anfang und am Ende, halbe Breite
BAHNEN = [("Zufahrt unter der A661 am U-Bahn-Tunnelmund", [(1010.7, -200.5), (1016.2, -204.4), (1023.9, -210.0), (1039.6, -218.8), (1057.4, -226.0), (1072.6, -230.1)], 9.9, 10.1, 6.0),
          ("Zufahrt an der Gießener Straße", [(-990.54, -773.49), (-971.11, -780.58)], 55.6, 55.8, 5.0)]


def setze(dem, gx, gz, y):
    v = max(0, round((y + 50) * 100))
    for k, n in dem.slots(gx, gz):
        if dem.t[k][n] != v: dem.t[k][n] = v; dem.dirty.add(k)


def punkte(x0, x1, z0, z1):
    for gx in range(math.ceil(x0 / STEP), math.floor(x1 / STEP) + 1):
        for gz in range(math.ceil(z0 / STEP), math.floor(z1 / STEP) + 1): yield gx, gz


def stadion(dem, name, mx, mz, rx, rz, innen, aussen):
    y = dem.TH(mx, mz); neu = []; hub = 0
    for gx, gz in punkte(mx - rx * innen - aussen, mx + rx * innen + aussen, mz - rz * innen - aussen, mz + rz * innen + aussen):
        x, z = gx * STEP, gz * STEP; r = math.hypot((x - mx) / rx, (z - mz) / rz); h = dem.TH(x, z)
        d = (r - innen) * min(rx, rz) / aussen
        if d >= 1: continue
        if d <= 0: hub = max(hub, abs(h - y)); neu.append((gx, gz, y)); continue
        t = d * d * (3 - 2 * d); neu.append((gx, gz, y + (h - y) * t))
    if hub < 0.3: print(f"{name}: schon eben"); return  # der Übergang darf nicht bei jedem Aufruf weiterwandern
    for p in neu: setze(dem, *p)
    print(f"{name}: auf {y:.1f} m geebnet, vorher bis {hub:.1f} m daneben")


def bahn(dem, name, p, h0, h1, R):
    L = sum(math.dist(a, b) for a, b in zip(p, p[1:])); best = {}; s = 0
    for a, b in zip(p, p[1:]):
        l = math.dist(a, b)
        for gx, gz in punkte(min(a[0], b[0]) - R, max(a[0], b[0]) + R, min(a[1], b[1]) - R, max(a[1], b[1]) + R):
            x, z = gx * STEP, gz * STEP; t = min(1, max(0, ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / (l * l)))
            d = math.hypot(x - a[0] - (b[0] - a[0]) * t, z - a[1] - (b[1] - a[1]) * t)
            if d <= R and d < best.get((gx, gz), (9e9,))[0]: best[(gx, gz)] = (d, h0 + (h1 - h0) * (s + l * t) / L)
        s += l
    for (gx, gz), (_, y) in best.items(): setze(dem, gx, gz, y)
    print(f"{name}: {len(best)} Punkte auf {h0} bis {h1} m")


def schacht_ausnahmen():
    """Mittellinien, die wirklich tief liegen dürfen: Fahrbahnen in Unterführungen und Gleise an der Oberfläche. Rasterzelle -> Punkte (x, z)."""
    netz = {}
    for f in glob.glob("data/tiles/*_*.json"):
        d = json.load(open(f, encoding="utf-8"))
        for r in [r for r in d.get("roads", []) if not r.get("ped")] + [r for r in d.get("rails", []) if r.get("k") != "subway"]:
            for a, b in zip(r["p"], r["p"][1:]):
                n = max(1, math.ceil(math.dist(a, b) / 2))
                for i in range(n + 1):
                    x, z = a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n; netz.setdefault((math.floor(x / STEP), math.floor(z / STEP)), []).append((x, z))
    return netz


def schaechte(dem, tief=0.3, hoechstens=3.5, nah=12, r=2):
    """Füllt schmale Gruben (Fenster 5 x 5 Rasterpunkte) an U-Bahn-Eingängen bis zur Umgebung auf."""
    alt = {}; H = lambda x, z: alt.setdefault((x, z), dem.TH(x * STEP, z * STEP)); hoch = {}; voll = {}; F = range(-r, r + 1)
    def dil(x, z):
        if (x, z) not in hoch: hoch[(x, z)] = max(H(x + a, z + b) for a in F for b in F)
        return hoch[(x, z)]
    def soll(x, z):
        if (x, z) not in voll: voll[(x, z)] = min(dil(x + a, z + b) for a in F for b in F)
        return voll[(x, z)]
    grube = lambda x, z: soll(x, z) - H(x, z)
    def unten(teil, t):
        """Liegt eine Fahrbahn- oder Gleismitte selbst am Grund (mindestens 60 % der Tiefe)? Neben einem Schacht vorbei zählt nicht."""
        for zx, zz in {(x + a, z + b) for x, z in teil for a in (-1, 0) for b in (-1, 0)}:
            for x, z in fest.get((zx, zz), ()):
                u, v = x / STEP - zx, z / STEP - zz
                if (grube(zx, zz) * (1 - u) + grube(zx + 1, zz) * u) * (1 - v) + (grube(zx, zz + 1) * (1 - u) + grube(zx + 1, zz + 1) * u) * v > 0.6 * t: return True
        return False
    fest = schacht_ausnahmen(); fertig = set(); neu = []; n = 0; lassen = []
    for s in json.load(open("data/metro.json", encoding="utf-8"))["stations"]:
        for ex, ez in s["entr"]:
            for start in punkte(ex - nah, ex + nah, ez - nah, ez + nah):
                if start in fertig or math.dist((start[0] * STEP, start[1] * STEP), (ex, ez)) > nah or grube(*start) < tief: continue
                teil, offen = {start}, [start]  # zusammenhängende Grube
                while offen and len(teil) <= 60:
                    x, z = offen.pop()
                    for q in ((x + 1, z), (x - 1, z), (x, z + 1), (x, z - 1)):
                        if q not in teil and grube(*q) > 0.2: teil.add(q); offen.append(q)
                fertig |= teil; t = max(grube(*q) for q in teil)
                grund = "zu groß" if len(teil) > 60 else "zu tief" if t > hoechstens else "Fahrbahn oder Gleis am Grund" if unten(teil, t) else ""
                if grund: lassen.append(f"{s['name']} ({start[0] * STEP}, {start[1] * STEP}) {t:.1f} m, {len(teil)} Punkte: {grund}"); continue
                rand = {(x + a, z + b) for x, z in teil for a in (-1, 0, 1) for b in (-1, 0, 1)}  # flacher Rand, sonst bleibt eine Rinne
                n += 1; neu += [(x, z, soll(x, z)) for x, z in rand if grube(x, z) > 0.02]
    for p in neu: setze(dem, *p)
    print(f"U-Bahn-Schächte: {n} gefüllt, {len(neu)} Punkte; gelassen (Fahrbahn, Gleis, zu groß oder zu tief): {len(lassen)}"); return lassen


def main(dry):
    dem = Dem()
    for s in STADIEN: stadion(dem, *s)
    for b in BAHNEN: bahn(dem, *b)
    for g in schaechte(dem): print("  gelassen:", g)
    print(len(dem.dirty), "Höhenkacheln geändert:", *sorted(f"{a}_{b}" for a, b in dem.dirty))
    if dry: return
    for k in dem.dirty: open(f"data/dem/{k[0]}_{k[1]}.bin", "wb").write(struct.pack(f"<{DEM_N * DEM_N}H", *dem.t[k]))


if __name__ == "__main__": main("--dry" in sys.argv)
