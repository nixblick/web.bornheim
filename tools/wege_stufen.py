"""Wege ohne falsche Stufen und Plätze ohne Löcher (12.12.2026).

1. Plätze: Fußgängerflächen, die über eine Kachelgrenze reichen, zerschneidet build_tiles.py zu offenen Linien; das Spiel
   pflasterte davon nur den Rand. Die Ringe werden zusammengesetzt und je Kachel als Fläche abgelegt (Schlüssel "plaetze").
2. Fußgängerbrücken: "paths" kennen keine Brücken, der Weg lief durchs Tal oder über die Böschung. Wo die Brücke
   mindestens BR_MIN über dem Gelände liegt, wird sie ein Straßenstück mit Brückenhöhe (ped, br, fb = schmales Deck).
   Über Fahrbahnen und Gleisen bleiben FREI Meter; reicht der Anlauf dafür nicht, bleibt der Weg, wie er war.
3. Stufen: springt das Gelände unter einem Weg, wird es dort auf höchstens G Steigung geglättet. Echte Treppen,
   Brücken und Ufer bleiben. Rutscht eine Fahrbahn, ein Gleis, ein Haus oder eine Mauer mit, bleibt die Stelle, wie sie ist.

Treppen und Brücken kommen aus OpenStreetMap (data/raw/treppen.json, wird einmal geholt).
Nach einem Neubau der Kacheln nach road_cuts.py und gelaende_stellen.py laufen lassen. Mehrfach aufrufbar.

Aufruf im Repo: python3 -I tools/wege_stufen.py [--dry]
"""
import collections, glob, json, math, os, struct, sys, urllib.parse, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from road_cuts import DEM_N, STEP, Dem

TS = 500; Z = 20
LAT0, LON0, RE = 50.129441, 8.7096938, 6371000.0; COSL = math.cos(math.radians(LAT0))
BR_MIN = 0.8     # so hoch muss eine Wegbrücke über dem Gelände liegen (m)
FREI = 4.2       # Durchfahrtshöhe über Fahrbahn und Gleis (m)
KNICK = 1.2      # ab dieser Stufe wird geglättet (m, Abweichung von der Geraden über 2 x 4 m)
G = 0.35         # höchste Steigung danach
BREIT = 3.0      # halbe Breite des geglätteten Streifens
ZEUGE = 0.3      # so viel dürfen Straße, Gleis, Haus, Mauer höchstens mitgehen


class Gitter:
    """Strecken in Zellen zu Z m, für „ist etwas näher als r?“"""
    def __init__(self): self.g = collections.defaultdict(list)
    def linie(self, p, pad=10):
        for a, b in zip(p, p[1:]):
            for gx in range(math.floor((min(a[0], b[0]) - pad) / Z), math.floor((max(a[0], b[0]) + pad) / Z) + 1):
                for gz in range(math.floor((min(a[1], b[1]) - pad) / Z), math.floor((max(a[1], b[1]) + pad) / Z) + 1): self.g[gx, gz].append((a, b))
    def nah(self, x, z, r):
        for a, b in self.g.get((math.floor(x / Z), math.floor(z / Z)), ()):
            dx, dz = b[0] - a[0], b[1] - a[1]; t = min(1, max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz or 1)))
            if math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < r: return True
        return False


def osm(tiles):
    fn = "data/raw/treppen.json"
    if not os.path.exists(fn):
        xs = [k[0] for k in tiles]; zs = [k[1] for k in tiles]; lat = lambda z: LAT0 - math.degrees(z / RE); lon = lambda x: LON0 + math.degrees(x / (RE * COSL))
        bb = f"{lat((max(zs) + 1) * TS):.5f},{lon(min(xs) * TS):.5f},{lat(min(zs) * TS):.5f},{lon((max(xs) + 1) * TS):.5f}"
        q = f'[out:json][timeout:170];(way["highway"="steps"]({bb});way["highway"~"footway|path|cycleway|track"]["bridge"]["bridge"!="no"]({bb}););out tags geom;'
        raw = urllib.request.urlopen(urllib.request.Request("https://overpass-api.de/api/interpreter", data=urllib.parse.urlencode({"data": q}).encode(), headers={"User-Agent": "osm-steps-fetch/1.0"}), timeout=200).read()
        if len(json.loads(raw)["elements"]) < 1000: sys.exit("Overpass lieferte zu wenig Treppen")
        os.makedirs("data/raw", exist_ok=True); open(fn, "wb").write(raw)
    treppe, br = Gitter(), set()
    for e in json.load(open(fn, encoding="utf-8"))["elements"]:
        p = [(round(math.radians(g["lon"] - LON0) * RE * COSL, 2), round(-math.radians(g["lat"] - LAT0) * RE, 2)) for g in e.get("geometry", [])]
        if e["tags"].get("bridge", "no") not in ("no", "covered", "boardwalk"): br |= {frozenset(s) for s in zip(p, p[1:])}
        elif e["tags"].get("highway") == "steps": treppe.linie(p)
    return treppe, br


def clip(p, x0, z0, x1, z1):  # wie build_tiles.py
    for i, c, s in ((0, x0, 1), (0, x1, -1), (1, z0, 1), (1, z1, -1)):
        out = []
        for a in range(len(p)):
            P, Q = p[a - 1], p[a]; pi, qi = (P[i] - c) * s >= 0, (Q[i] - c) * s >= 0
            if pi != qi: t = (c - P[i]) / (Q[i] - P[i]); m = [round(P[0] + (Q[0] - P[0]) * t, 2), round(P[1] + (Q[1] - P[1]) * t, 2)]; m[i] = c; out.append(m)
            if qi: out.append(list(Q))
        p = out
        if len(p) < 3: return []
    return p


def plaetze(tiles):
    """Offene Fußgängerlinien, die an Kachelgrenzen geteilt wurden, wieder zu Ringen schließen."""
    for d in tiles.values(): d.pop("plaetze", None)
    st = [(k, r) for k, d in tiles.items() for r in d.get("roads", []) if r.get("ped") and not r.get("br") and tuple(r["p"][0]) != tuple(r["p"][-1])]
    ends = collections.defaultdict(list); used = set(); n = 0
    for i, (_, r) in enumerate(st):
        for q in (r["p"][0], r["p"][-1]): ends[tuple(q)].append(i)
    art = lambda i: (st[i][1].get("n"), st[i][1]["w"])
    for i in range(len(st)):
        if i in used: continue
        kette = [i]; p = [tuple(q) for q in st[i][1]["p"]]
        while p[0] != p[-1]:
            c = {j for j in ends[p[-1]] if j not in kette and art(j) == art(i)}
            if len(c) != 1: break
            j = c.pop(); q = [tuple(v) for v in st[j][1]["p"]]; p += (q if q[0] == p[-1] else q[::-1])[1:]; kette.append(j)
        if p[0] != p[-1] or len({st[j][0] for j in kette}) < 2: continue
        used |= set(kette); n += 1; xs = [q[0] for q in p]; zs = [q[1] for q in p]
        for tx in range(math.floor(min(xs) / TS), math.floor(max(xs) / TS) + 1):
            for tz in range(math.floor(min(zs) / TS), math.floor(max(zs) / TS) + 1):
                c = clip(p[:-1], tx * TS, tz * TS, (tx + 1) * TS, (tz + 1) * TS) if (tx, tz) in tiles else []
                if len(c) >= 3: tiles[tx, tz].setdefault("plaetze", []).append({"p": c})
    print(n, "Plätze über Kachelgrenzen gepflastert")


def bruecken(tiles, br, TH):
    """Züge aus Wegbrücken: Höhe geradlinig zwischen den beiden Enden. Das Gelände sackt oft schon vor dem Brückenende ab;
    dann wird das Deck auf dem anschließenden Weg bis AUF m verlängert. Was nicht auf dem Boden aufsetzt, bleibt ein Weg."""
    AUF = 14; k2 = lambda q: (q[0], q[1]); st = []; fort = collections.defaultdict(list); hoch = {}
    for d in tiles.values():
        for r in d.get("roads", []):
            for q, y, e in zip(r["p"], r.get("ry", ()), r.get("el", ())):
                if e: hoch[k2(q)] = max(hoch.get(k2(q), -1e9), y)
        for r in d.get("paths", []):
            if sum(frozenset((k2(a), k2(b))) in br for a, b in zip(r["p"], r["p"][1:])) * 2 > len(r["p"]) - 1: st.append((d, r))
            else: fort[k2(r["p"][0])].append(r["p"]); fort[k2(r["p"][-1])].append(r["p"][::-1])
        for r in d.get("roads", []):
            if not r.get("ry") and not r.get("mw"): fort[k2(r["p"][0])].append(r["p"]); fort[k2(r["p"][-1])].append(r["p"][::-1])
    ends = collections.defaultdict(list); seen = set(); stat = collections.Counter()
    for i, (_, r) in enumerate(st):
        for q in (r["p"][0], r["p"][-1]): ends[k2(q)].append(i)
    decke = collections.defaultdict(list)  # vorhandene Straßenbrücken
    for d in tiles.values():
        for r in d.get("roads", []):
            if not r.get("ry") or r.get("fb"): continue
            for i, (a, b) in enumerate(zip(r["p"], r["p"][1:])):
                if not (r["el"][i] or r["el"][i + 1]): continue
                R = r["w"] / 2 + 5.4
                for gx in range(math.floor((min(a[0], b[0]) - R) / Z), math.floor((max(a[0], b[0]) + R) / Z) + 1):
                    for gz in range(math.floor((min(a[1], b[1]) - R) / Z), math.floor((max(a[1], b[1]) + R) / Z) + 1): decke[gx, gz].append((a, b, r["ry"][i], r["ry"][i + 1], R))
    def auf_deck(x, z, y):
        for a, b, ya, yb, R in decke.get((math.floor(x / Z), math.floor(z / Z)), ()):
            dx, dz = b[0] - a[0], b[1] - a[1]; t = min(1, max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz or 1)))
            if math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < R and abs(ya + (yb - ya) * t - y) < 2.5: return True
        return False
    bahn = collections.defaultdict(list)  # Fahrbahnen und Gleise, die frei bleiben müssen
    for d in tiles.values():
        for k in ("roads", "rails"):
            for r in d.get(k, []):
                if r.get("ped") or r.get("k") == "subway": continue
                R = r["w"] / 2 if k == "roads" else 1.6
                for i, (a, b) in enumerate(zip(r["p"], r["p"][1:])):
                    o = (r["ry"][i], r["ry"][i + 1]) if r.get("ry") and (r["el"][i] or r["el"][i + 1]) else None
                    for gx in range(math.floor((min(a[0], b[0]) - R) / Z), math.floor((max(a[0], b[0]) + R) / Z) + 1):
                        for gz in range(math.floor((min(a[1], b[1]) - R) / Z), math.floor((max(a[1], b[1]) + R) / Z) + 1): bahn[gx, gz].append((a, b, R, o))
    def fahrbahn(x, z):
        """Höhen aller Fahrbahnen und Gleise unter dem Punkt"""
        out = []
        for a, b, R, o in bahn.get((math.floor(x / Z), math.floor(z / Z)), ()):
            dx, dz = b[0] - a[0], b[1] - a[1]; t = min(1, max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz or 1)))
            if math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < R: out.append(max(TH(x, z), o[0] + (o[1] - o[0]) * t) if o else TH(x, z))
        return out
    def profil(p, h0, h1):
        """Deckhöhe entlang des Zugs p mit Durchfahrtshöhe: Liste (Weg, Punkt, Höhe) oder None, wenn der Anlauf nicht reicht"""
        S = []; c = 0.0
        for a, b in zip(p, p[1:]):
            l = math.dist(a, b); m = max(1, math.ceil(l / 2)); nx, nz = (-(b[1] - a[1]) / l, (b[0] - a[0]) / l) if l else (0, 0)
            for e in range(m): x, z = a[0] + (b[0] - a[0]) * e / m, a[1] + (b[1] - a[1]) * e / m; S.append((c + l * e / m, (x, z), [(x + nx * o, z + nz * o) for o in (-2.3, 0, 2.3)]))
            c += l
        S.append((c, p[-1], [p[-1]])); F = [[y for q in u for y in fahrbahn(*q)] for _, _, u in S]; Y = [h0 + (h1 - h0) * s / (c or 1) for s, _, _ in S]
        not_ = [(S[i][0], max(f) + FREI) for i, f in enumerate(F) if any(0.15 < Y[i] - y < FREI for y in f)]
        Y = [max([y] + [n - 0.2 * abs(S[i][0] - s) for s, n in not_]) for i, y in enumerate(Y)]
        if Y[0] > h0 + 0.05 or Y[-1] > h1 + 0.05: return None
        H = []  # obere Hülle über Enden und nötige Höhen: glatter Bogen statt Wellen, nie steiler als 20 %
        for q in [(0.0, h0)] + sorted(n for n in not_ if 0 < n[0] < c) + [(c, h1)]:
            while len(H) > 1 and (H[-1][1] - H[-2][1]) * (q[0] - H[-2][0]) <= (q[1] - H[-2][1]) * (H[-1][0] - H[-2][0]): H.pop()
            H.append(q)
        def y_(s): i = next((i for i in range(1, len(H) - 1) if H[i][0] >= s), len(H) - 1); (a, u), (b, v) = H[i - 1], H[i]; return u + (v - u) * (s - a) / ((b - a) or 1)
        Y = [y_(s) for s, _, _ in S]
        if any(0.15 < Y[i] - y < FREI - 0.05 for i, f in enumerate(F) for y in f): return None
        eck = {h[0] for h in H}; return [(s, q, y) for (s, q, _), y in zip(S, Y) if s in eck], y_, bool(not_)
    def ufer(q):
        """Höhe und Verlängerung am Brückenende q"""
        if q in hoch: return hoch[q], []
        h0 = TH(*q); best = (h0, [])
        for w in fort.get(q, ()):
            c = 0; pts = []
            for a, b in zip(w, w[1:]):
                l = math.dist(a, b); m = max(1, math.ceil(l / 2))
                for e in range(1, m + 1):
                    x = (round(a[0] + (b[0] - a[0]) * e / m, 2), round(a[1] + (b[1] - a[1]) * e / m, 2))
                    if c + l * e / m > AUF: break
                    if TH(*x) > best[0] + 0.3: best = (TH(*x), pts + [x])
                pts.append(k2(b)); c += l
                if c > AUF: break
        return best
    for s in range(len(st)):
        if s in seen: continue
        comp = []; stack = [s]; seen.add(s)
        while stack:
            i = stack.pop(); comp.append(i)
            for q in (st[i][1]["p"][0], st[i][1]["p"][-1]):
                for j in ends[k2(q)]:
                    if j not in seen: seen.add(j); stack.append(j)
        term = [q for i in comp for q in (k2(st[i][1]["p"][0]), k2(st[i][1]["p"][-1])) if len(ends[q]) == 1]
        if len(term) != 2 or any(len(ends[k2(q)]) > 2 for i in comp for q in (st[i][1]["p"][0], st[i][1]["p"][-1])): stat["verzweigt"] += len(comp); continue
        cur = term[0]; folge = []; rest = set(comp)  # Zug ordnen
        while rest:
            i = next(i for i in ends[cur] if i in rest); rest.discard(i); p = [k2(q) for q in st[i][1]["p"]]; p = p if p[0] == cur else p[::-1]; folge.append((i, p)); cur = p[-1]
        (ha, va), (hb, vb) = ufer(term[0]), ufer(term[1])
        if folge[0][0] == folge[-1][0] and len(folge) == 1: folge = [(folge[0][0], va[::-1] + folge[0][1] + vb)]
        else: folge[0] = (folge[0][0], va[::-1] + folge[0][1]); folge[-1] = (folge[-1][0], folge[-1][1] + vb)
        L = sum(math.dist(a, b) for _, p in folge for a, b in zip(p, p[1:])); c = 0; tief = 0; ber = 0; decks = []; mit = alle = 0
        for i, p in folge:
            ry = [ha + (hb - ha) * c / L]
            for a, b in zip(p, p[1:]):
                l = math.dist(a, b); m = max(1, math.ceil(l / 2))
                for e in range(m + 1): y = ha + (hb - ha) * (c + l * e / m) / L - TH(a[0] + (b[0] - a[0]) * e / m, a[1] + (b[1] - a[1]) * e / m); tief = max(tief, y); ber = max(ber, -y); alle += 1; mit += auf_deck(a[0] + (b[0] - a[0]) * e / m, a[1] + (b[1] - a[1]) * e / m, ha + (hb - ha) * (c + l * e / m) / L)
                c += l; ry.append(ha + (hb - ha) * c / L)
            decks.append((i, p, ry))
        if tief < BR_MIN: stat["flach"] += len(comp); continue
        if mit > 0.4 * alle: stat["liegt auf oder an einer Straßenbrücke"] += len(comp); continue
        if abs(hb - ha) > 0.35 * L or ber > 1.0: stat["zu steil oder Gelände darüber"] += len(comp); continue
        zug = [q for n, (_, p, _) in enumerate(decks) for q in (p if n == 0 else p[1:])]; pr = profil(zug, ha, hb)
        if pr is None: stat["zu niedrig über Straße oder Gleis"] += len(comp); continue
        if pr[2]:  # angehoben: Eckpunkte des Bogens mitgeben
            c = 0.0; neu = []
            for i, p, _ in decks:
                W = [c]
                for a, b in zip(p, p[1:]): W.append(W[-1] + math.dist(a, b))
                Q = sorted([(s_, q) for s_, q in zip(W, p)] + [(s_, (round(q[0], 2), round(q[1], 2))) for s_, q, _ in pr[0] if c < s_ < W[-1] and min(abs(s_ - w) for w in W) > 0.05])
                neu.append((i, [q for _, q in Q], [pr[1](s_) for s_, _ in Q])); c = W[-1]
            decks = neu; stat["davon angehoben"] += len(comp)
        for i, p, ry in decks:
            d, alt = st[i]; d["paths"] = [q for q in d["paths"] if q is not alt]; stat["auf Brückenhöhe"] += 1
            d.setdefault("roads", []).append({"p": [list(q) for q in p], "w": 4, "l": 1, "v": 50, "ped": 1, "br": 1, "fb": 1, "ry": [round(y, 2) for y in ry], "el": [1] * len(p)})
    print(len(st), "Wegbrücken:", dict(stat))


def stationen(p, s=2.0):
    out = []; c = 0.0
    for a, b in zip(p, p[1:]):
        l = math.dist(a, b)
        if l < 1e-6: continue
        while c <= l: out.append((a[0] + (b[0] - a[0]) * c / l, a[1] + (b[1] - a[1]) * c / l)); c += s
        c -= l
    return out


def knicke(S, TH):
    h = [TH(*q) for q in S]; return h, [abs(h[i - 2] - 2 * h[i] + h[i + 2]) if 2 <= i < len(S) - 2 else 0 for i in range(len(S))]


def zeugen(tiles):
    """Punkte, die nicht mitgehen dürfen, in Zellen: Fahrbahnen, Gleise, Hausecken, Mauern."""
    g = collections.defaultdict(list)
    def add(x, z): g[math.floor(x / Z), math.floor(z / Z)].append((x, z))
    for d in tiles.values():
        for b in d.get("buildings", []):
            for q in b["p"]: add(*q)
        for k, rand in (("roads", True), ("rails", False)):
            for r in d.get(k, []):
                if r.get("ped") or r.get("k") == "subway": continue
                for i, (a, b) in enumerate(zip(r["p"], r["p"][1:])):
                    if r.get("ry") and (r["el"][i] or r["el"][i + 1]): continue
                    l = math.dist(a, b) or 1; n = max(1, math.ceil(l / 3)); nx, nz = -(b[1] - a[1]) / l, (b[0] - a[0]) / l
                    for q in range(n + 1):
                        x, z = a[0] + (b[0] - a[0]) * q / n, a[1] + (b[1] - a[1]) * q / n
                        for o in ((0, r["w"] / 2, -r["w"] / 2) if rand else (0,)): add(x + nx * o, z + nz * o)
    return g


def glaetten(tiles, dem, treppe):
    wasser = Gitter(); Zg = zeugen(tiles); wege = []
    for d in tiles.values():
        for w in d.get("water", []): wasser.linie(w["p"] + [w["p"][0]])
        wege += [r["p"] for r in d.get("paths", [])] + [r["p"] for r in d.get("roads", []) if r.get("ped") and not r.get("ry")]
    stat = collections.Counter(); da = lambda q: dem.tile((math.floor(q[0] / TS), math.floor(q[1] / TS))) is not None
    W = [S for S in (stationen(p) for p in wege) if len(S) >= 5 and all(da(q) for q in S)]
    nah = collections.defaultdict(list)  # alle Stationen, um Verschlechterungen an Nachbarwegen zu sehen
    for w, S in enumerate(W):
        for i, q in enumerate(S): nah[math.floor(q[0] / Z), math.floor(q[1] / Z)].append((w, i))
    def umfeld(x, z):
        c = (math.floor(x / Z), math.floor(z / Z)); return {o for a in (-1, 0, 1) for b in (-1, 0, 1) for o in nah.get((c[0] + a, c[1] + b), ())}
    def rauh(o):
        s = 0
        for w, i in o:
            if 2 <= i < len(W[w]) - 2: h = [dem.TH(*W[w][i + e]) for e in (-2, 0, 2)]; s += max(0, abs(h[0] - 2 * h[1] + h[2]) - 0.5)
        return s
    for S in W:
        for _ in range(6):
            h, k = knicke(S, dem.TH); i = max(range(len(S)), key=k.__getitem__)
            if k[i] < KNICK: break
            x, z = S[i]
            if treppe.nah(x, z, 5): stat["Treppe bleibt"] += 1; break
            if wasser.nah(x, z, 8): stat["Ufer bleibt"] += 1; break
            a, b = max(0, i - 10), min(len(S), i + 11); n = range(a, b)
            ziel = {j: (min(h[q] + G * 2 * abs(q - j) for q in n) + max(h[q] - G * 2 * abs(q - j) for q in n)) / 2 for j in n}
            undo = []; o = umfeld(x, z); vor = rauh(o); punkte = {}
            for j in n:
                if abs(ziel[j] - h[j]) < 0.1: continue
                X, Y = S[j]
                for gx in range(math.ceil((X - BREIT) / STEP), math.floor((X + BREIT) / STEP) + 1):
                    for gz in range(math.ceil((Y - BREIT) / STEP), math.floor((Y + BREIT) / STEP) + 1):
                        e = math.hypot(gx * STEP - X, gz * STEP - Y)
                        if e <= BREIT and e < punkte.get((gx, gz), (9,))[0]: punkte[gx, gz] = (e, ziel[j])
            zs = [(q, dem.TH(*q)) for c in {(math.floor((gx * STEP + e) / Z), math.floor((gz * STEP + f) / Z)) for gx, gz in punkte for e in (-4, 4) for f in (-4, 4)} for q in Zg.get(c, ())]
            for (gx, gz), (_, y) in punkte.items():
                v = max(0, round((y + 50) * 100))
                for key, m in dem.slots(gx, gz): undo.append((key, m, dem.t[key][m])); dem.t[key][m] = v
            if any(abs(dem.TH(*q) - y) > ZEUGE for q, y in zs): grund = "Straße, Gleis oder Haus ginge mit"
            elif knicke(S, dem.TH)[1][i] > k[i] * 0.6 or rauh(o) > vor: grund = "kein Gewinn"
            else: stat["geglättet"] += 1; dem.dirty |= {u[0] for u in undo}; continue
            for key, m, v in reversed(undo): dem.t[key][m] = v
            stat[grund] += 1; break
    print("Stufen:", dict(stat))


def main(dry):
    files = {tuple(map(int, os.path.basename(f)[:-5].split("_"))): f for f in sorted(glob.glob("data/tiles/*_*.json"))}
    tiles = {k: json.load(open(f, encoding="utf-8")) for k, f in files.items()}; vor = {k: json.dumps(d) for k, d in tiles.items()}
    dem = Dem(); treppe, br = osm(tiles)
    plaetze(tiles); bruecken(tiles, br, dem.TH); glaetten(tiles, dem, treppe)
    neu = [k for k, d in tiles.items() if json.dumps(d) != vor[k]]; print(len(neu), "Kacheln,", len(dem.dirty), "Höhenkacheln geändert")
    if dry: return
    for k in neu: open(files[k], "w", encoding="utf-8").write(json.dumps(tiles[k], separators=(",", ":"), ensure_ascii=False))
    for k in dem.dirty: open(f"data/dem/{k[0]}_{k[1]}.bin", "wb").write(struct.pack(f"<{DEM_N * DEM_N}H", *dem.t[k]))


if __name__ == "__main__": main("--dry" in sys.argv)
