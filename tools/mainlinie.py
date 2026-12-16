"""Fahrlinie der Schiffe auf dem Main (#319) -> data/mainlinie.json.
Liest nur die Wasserflächen der Kacheln (data/tiles), sucht von Osten (Osthafen) nach Westen (Griesheim) die Flussmitte
des durchgehenden Hauptarms (Hafenbecken bleiben außen vor) und schreibt alle 15 m einen Punkt mit der Breite nach links
und rechts. Die Kacheln selbst bleiben unverändert. Aufruf: python3 tools/mainlinie.py"""
import glob, json, math

X_OST, X_WEST, Z0, Z1, SCHRITT = 1300, -4600, 1500, 4600, 15

polys = []
for f in glob.glob("data/tiles/*_*.json"):
    a, b = map(int, f.rsplit("/", 1)[1][:-5].split("_"))
    if not (X_WEST - 1000 <= a * 500 <= X_OST + 500 and Z0 - 500 <= b * 500 <= Z1):
        continue
    for w in json.load(open(f, encoding="utf-8")).get("water") or []:
        p = w["p"]
        polys.append((min(q[0] for q in p), max(q[0] for q in p), min(q[1] for q in p), max(q[1] for q in p), p))


def pip(x, z, p):
    c, j = False, len(p) - 1
    for i in range(len(p)):
        xi, zi = p[i]; xj, zj = p[j]
        if (zi > z) != (zj > z) and x < (xj - xi) * (z - zi) / (zj - zi) + xi:
            c = not c
        j = i
    return c


def nass(x, z):
    # Kachelnähte: geschnittene Flächen enden genau auf der Naht, deshalb dort ein halber Meter Versatz
    if abs(x / 500 - round(x / 500)) * 500 < 0.5: x += 0.5
    if abs(z / 500 - round(z / 500)) * 500 < 0.5: z += 0.5
    return any(b[0] <= x <= b[1] and b[2] <= z <= b[3] and pip(x, z, b[4]) for b in polys)


def ufer(x, z, nx, nz, maxd=200):
    """Abstand bis zum Ufer in Richtung (nx, nz), Schritt 1 m"""
    for d in range(1, maxd):
        if not nass(x + nx * d, z + nz * d):
            return d - 1
    return maxd


# 1. grobe Mitte je x-Spalte: der Lauf, der an die vorige Mitte anschließt
pts, prev = [], None
for x in range(X_OST, X_WEST - 1, -SCHRITT):
    runs, inw, s = [], False, 0
    for z in range(Z0, Z1, 2):
        w = nass(x, z)
        if w and not inw: s = z
        if not w and inw: runs.append((s, z))
        inw = w
    runs = [r for r in runs if r[1] - r[0] >= 60]
    if not runs: continue
    r = min(runs, key=lambda r: abs((r[0] + r[1]) / 2 - prev)) if prev is not None else max(runs, key=lambda r: r[1] - r[0])
    prev = (r[0] + r[1]) / 2
    pts.append([x, prev])

# 2. Glätten und quer zur Fahrtrichtung mitten zwischen die Ufer legen (zweimal)
def glatt(p, k=4):
    return [[sum(q[0] for q in p[max(0, i - k):i + k + 1]) / len(p[max(0, i - k):i + k + 1]),
             sum(q[1] for q in p[max(0, i - k):i + k + 1]) / len(p[max(0, i - k):i + k + 1])] for i in range(len(p))]

for _ in range(2):
    pts = glatt(pts)
    neu = []
    for i, (x, z) in enumerate(pts):
        a, b = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]
        tx, tz = b[0] - a[0], b[1] - a[1]; l = math.hypot(tx, tz) or 1
        nx, nz = -tz / l, tx / l
        l1, r1 = ufer(x, z, nx, nz), ufer(x, z, -nx, -nz)
        m = (l1 - r1) / 2
        neu.append([x + nx * m, z + nz * m])
    pts = glatt(neu, 6)

# 3. gleichmäßig alle SCHRITT Meter, mit Breite links/rechts
lang = [0.0]
for i in range(1, len(pts)):
    lang.append(lang[-1] + math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
out, s, j = [], 0.0, 0
while s <= lang[-1]:
    while lang[j + 1] < s: j += 1
    t = (s - lang[j]) / ((lang[j + 1] - lang[j]) or 1)
    x = pts[j][0] + (pts[j + 1][0] - pts[j][0]) * t; z = pts[j][1] + (pts[j + 1][1] - pts[j][1]) * t
    out.append([x, z]); s += SCHRITT
res = []
for i, (x, z) in enumerate(out):
    a, b = out[max(0, i - 1)], out[min(len(out) - 1, i + 1)]
    tx, tz = b[0] - a[0], b[1] - a[1]; l = math.hypot(tx, tz) or 1
    nx, nz = -tz / l, tx / l
    res.append([round(x, 1), round(z, 1), ufer(x, z, nx, nz), ufer(x, z, -nx, -nz)])

json.dump({"quelle": "OpenStreetMap (Wasserflächen der Kacheln), tools/mainlinie.py", "schritt": SCHRITT,
           "hinweis": "[x, z, Breite links, Breite rechts] in Fahrtrichtung Ost nach West, links = Normale (-tz, tx) zur Fahrtrichtung",
           "p": res}, open("data/mainlinie.json", "w", encoding="utf-8"), separators=(",", ":"))
print(len(res), "Punkte,", round(lang[-1]), "m, schmalste Stelle", min(min(r[2], r[3]) for r in res), "m")
