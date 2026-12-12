"""Wege ohne falsche Stufen und Plätze ohne Löcher (12.12.2026).

1. Plätze: Fußgängerflächen, die über eine Kachelgrenze reichen, zerschneidet build_tiles.py zu offenen Linien; das Spiel
   pflasterte davon nur den Rand. Die Ringe werden zusammengesetzt und je Kachel als Fläche abgelegt (Schlüssel "plaetze").
2. Fußgängerbrücken: "paths" kennen keine Brücken, der Weg lief durchs Tal oder über die Böschung. Wo die Brücke
   mindestens BR_MIN über dem Gelände liegt, wird sie ein Straßenstück mit Brückenhöhe (ped, br, fb = schmales Deck).
   Über Fahrbahnen und Gleisen bleiben FREI Meter; reicht der Anlauf dafür nicht, bleibt der Weg, wie er war.
3. Stufen: springt das Gelände unter einem Weg, wird es dort auf höchstens G Steigung geglättet. Echte Treppen,
   Brücken und Ufer bleiben. Rutscht eine Fahrbahn, ein Gleis, ein Haus oder eine Mauer mit, bleibt die Stelle, wie sie ist.
4. Treppen: Wege aus OpenStreetMap-Treppen bekommen "st" (Stufenzahl oder 0), "tb" (Breite), "hl" (Geländer); gezeichnet von treppen.js.
5. Stützmauern: wo Glätten die Straße, das Gleis oder ein Haus mitnähme, läuft der Weg auf einer eigenen Rampe über dem Gelände
   ("ry"/"el", "sm": seitlich Mauern bis zum Boden). Das Gelände bleibt.
6. Gehwege neben der Fahrbahn einer Straßenbrücke bekommen ein Deck auf Höhe der Straße.
7. Flache Treppen: der Höhenunterschied kommt aus dem 1-m-Raster (tools/treppen_dgm1.json), das obere Ende liegt entsprechend höher ("ry").
8. Emser Brücke: das Straßendeck läuft durch (strassenzug).

Treppen und Brücken kommen aus OpenStreetMap (data/raw/treppen.json, wird einmal geholt).
Nach einem Neubau der Kacheln nach road_cuts.py und gelaende_stellen.py laufen lassen. Mehrfach aufrufbar.

Aufruf im Repo: python3 -I tools/wege_stufen.py [--dry]
"""
import collections, glob, heapq, json, math, os, struct, sys, urllib.parse, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from road_cuts import DEM_N, STEP, Dem

TS = 500; Z = 20
LAT0, LON0, RE = 50.129441, 8.7096938, 6371000.0; COSL = math.cos(math.radians(LAT0))
BR_MIN = 0.8     # so hoch muss eine Wegbrücke über dem Gelände liegen (m)
FREI = 4.2       # Durchfahrtshöhe über Fahrbahn und Gleis (m)
KNICK = 1.2      # ab dieser Stufe wird geglättet (m, Abweichung von der Geraden über 2 x 4 m)
G = 0.35         # höchste Steigung danach
MAUER = 1.5      # ab dieser Stufe wird der Weg auf Stützmauern gelegt, wenn Glätten nicht ging (m)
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
    treppe, br = Gitter(), set(); treppe.teile = {}; treppe.auf = {}
    for e in json.load(open(fn, encoding="utf-8"))["elements"]:
        p = [(round(math.radians(g["lon"] - LON0) * RE * COSL, 2), round(-math.radians(g["lat"] - LAT0) * RE, 2)) for g in e.get("geometry", [])]
        if e["tags"].get("bridge", "no") not in ("no", "covered", "boardwalk"): br |= {frozenset(s) for s in zip(p, p[1:])}
        elif e["tags"].get("highway") == "steps":
            treppe.linie(p); t = e["tags"]
            if t.get("tunnel", "no") == "no" and t.get("indoor") != "yes" and t.get("location") != "underground" and not t.get("layer", "0").startswith("-"):
                for s in zip(p, p[1:]): treppe.teile[frozenset(s)] = t; treppe.auf[s] = {"up": 1, "down": -1}.get(t.get("incline"), 0)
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
            if math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < R and abs(ya + (yb - ya) * t - y) < 7: return True  # Gehweg der Alten Brücke läge sonst 3 m tiefer daneben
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
    an = collections.defaultdict(list); brueck = {id(r) for _, r in st}
    for d in tiles.values():
        for r in d.get("paths", []) + d.get("roads", []):
            if id(r) not in brueck:
                for i, q in enumerate(r["p"]): an[k2(q)].append((r, i))
    def aufgang(q0, H0):
        """Alle Wege am Brückenende q0 auf die Höhe H0 ziehen: Treppen bis zu ihrem Fuß, andere Wege mit 25 % Gefälle, auch über
        das nächste Wegstück hinweg. None, wenn es nicht passt (Straße am Ende, Weg hört oben auf, Rampe quert eine Fahrbahn)."""
        out = {}; offen = [(q0, H0)]; hoehe = {q0: H0}
        while offen:
            q, H = offen.pop()
            if len(out) > 8: return None
            for r, i in an.get(q, ()):
                if id(r) in out: continue
                if "w" in r or r.get("ry"): return None
                p = [k2(v) for v in r["p"]]; c = [0.0]
                for a, b in zip(p, p[1:]): c.append(c[-1] + math.dist(a, b))
                if "st" in r and i in (0, len(p) - 1):
                    e = p[-1] if i == 0 else p[0]; h = TH(*e); L = c[-1]
                    if L < 1: return None
                    if H - h > 0.7 * L: h = H - 0.7 * L  # zu kurz bis zum Boden: oben weiter
                    if h > H + 0.1: return None
                    N = [(s, v, H + (h - H) * (abs(s - c[i]) / L), 1) for s, v in zip(c, p)]
                else:
                    N = [(s, v) for s, v in zip(c, p)]
                    for k, (a, b) in enumerate(zip(p, p[1:])):
                        m = math.ceil((c[k + 1] - c[k]) / 2); N += [(c[k] + (c[k + 1] - c[k]) * e / m, (round(a[0] + (b[0] - a[0]) * e / m, 2), round(a[1] + (b[1] - a[1]) * e / m, 2))) for e in range(1, m)]
                    g = 0.7 if "st" in r else 0.25; N = [(s, v, H - g * abs(s - c[i])) for s, v in sorted(N)]; N = [(s, v, max(y, TH(*v)), 1 if y > TH(*v) else 0) for s, v, y in N]
                if any(0.15 < y - f < FREI for _, v, y, el in N if el for f in fahrbahn(*v)): return None
                neu = {"p": [list(n[1]) for n in N], "ry": [round(n[2], 2) for n in N], "el": [n[3] for n in N]}
                if "st" not in r: neu["sm"] = 1
                out[id(r)] = (r, neu)
                for _, v, y, el in N:
                    if v == q or not el or y < TH(*v) + 0.25 or (len(an[v]) < 2 and v not in (p[0], p[-1])): continue
                    if v in hoehe:
                        if abs(hoehe[v] - y) > 0.3: return None
                        continue
                    if len(an[v]) < 2 or v in ends: return None  # hört oben auf oder trifft eine andere Brücke
                    hoehe[v] = y; offen.append((v, y))
        out = list(out.values())
        return out or None
    def versuch(comp, term):
        a = verzweigt([st[i] for i in comp], term, ufer, fahrbahn, auf_deck, TH, aufgang)
        return a if not a.startswith("zu niedrig") else verzweigt([st[i] for i in comp], term, lambda q: (hoch.get(q, TH(*q)), []), fahrbahn, auf_deck, TH, aufgang)  # ohne Verlängerung, dafür mit Aufgang
    for s in range(len(st)):
        if s in seen: continue
        comp = []; stack = [s]; seen.add(s)
        while stack:
            i = stack.pop(); comp.append(i)
            for q in (st[i][1]["p"][0], st[i][1]["p"][-1]):
                for j in ends[k2(q)]:
                    if j not in seen: seen.add(j); stack.append(j)
        term = [q for i in comp for q in (k2(st[i][1]["p"][0]), k2(st[i][1]["p"][-1])) if len(ends[q]) == 1]
        if len(term) != 2 or any(len(ends[k2(q)]) > 2 for i in comp for q in (st[i][1]["p"][0], st[i][1]["p"][-1])): stat["verzweigt: " + versuch(comp, term)] += len(comp); continue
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
        if pr is None: stat["einfach: " + versuch(comp, term)] += len(comp); continue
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


def verzweigt(teile, term, ufer, fahrbahn, auf_deck, TH, aufgang):
    """Brücken mit Abzweigen: Höhen im Netz aller Stücke. Enden liegen auf dem Boden, dazwischen spannt sich das Deck wie ein Faden
    über die nötigen Durchfahrtshöhen."""
    term = sorted(set(term))
    if len(term) < 2: return "weniger als zwei Enden"
    k2 = lambda q: (q[0], q[1]); P = []; nb = collections.defaultdict(list); Y = {}; fest = {}
    anbau = {}
    for q in term: h, v = ufer(q); fest[q] = h; anbau[q] = v
    for d, r in teile:  # Enden bis dorthin verlängern, wo das Gelände die Höhe hat
        p = [k2(q) for q in r["p"]]
        for e in (0, -1):
            v = anbau.get(p[e])
            if v: h = fest.pop(p[e]); p = v[::-1] + p if e == 0 else p + v; fest[v[-1]] = h
        F = [p[0]]
        for a, b in zip(p, p[1:]): m = max(1, math.ceil(math.dist(a, b) / 2)); F += [(round(a[0] + (b[0] - a[0]) * e / m, 2), round(a[1] + (b[1] - a[1]) * e / m, 2)) for e in range(1, m)] + [b]
        P.append((d, r, set(p), F))
        for a, b in zip(F, F[1:]):
            l = math.dist(a, b)
            if l > 0.01: nb[a].append((b, l)); nb[b].append((a, l))
    Y = {q: fest.get(q, sum(fest.values()) / len(fest)) for q in nb}; unten = {}; frei = [q for q in Y if q not in fest]
    def spannen():
        for _ in range(4000):
            d = 0
            for q in frei: y = max(unten.get(q, -1e9), sum(Y[o] / l for o, l in nb[q]) / sum(1 / l for _, l in nb[q])); d = max(d, abs(y - Y[q])); Y[q] = y
            if d < 0.002: break
    def bahn(q):
        (o, l), = nb[q][:1]; nx, nz = -(o[1] - q[1]) / l, (o[0] - q[0]) / l; return [y for e in (-2.3, 0, 2.3) for y in fahrbahn(q[0] + nx * e, q[1] + nz * e)]
    B = {q: bahn(q) for q in Y}; spannen()
    if sum(auf_deck(*q, Y[q]) for q in Y) > 0.4 * len(Y): return "liegt auf oder an einer Straßenbrücke"
    auf = {}
    for _ in range(4):  # das gehobene Deck kann über eine weitere Fahrbahn geraten: noch einmal rechnen
        neu = False
        for q, f in B.items():
            for y in f:
                if 0.15 < Y[q] - y < FREI:
                    neu = True; unten[q] = max(unten.get(q, -1e9), y + FREI)
        if not neu: break
        if unten:  # Enden, von denen aus das Deck nicht mit 30 % auf die Höhe kommt, müssen selbst hoch: über Treppe oder Rampe
            N = dict(unten); st = [(-y, q) for q, y in N.items()]; heapq.heapify(st)
            while st:
                y, q = heapq.heappop(st); y = -y
                if y < N[q] - 1e-9: continue
                for o, l in nb[q]:
                    if y - 0.3 * l > N.get(o, -1e9) + 1e-9: N[o] = y - 0.3 * l; heapq.heappush(st, (-N[o], o))
            for q in fest:
                if N.get(q, -1e9) > fest[q] + 0.05:
                    a = aufgang(q, N[q]) if q in term else None
                    if a is None: return "zu niedrig über Straße oder Gleis"
                    auf.update({id(w): (w, n) for w, n in a}); fest[q] = Y[q] = N[q]; unten.pop(q, None)
            spannen()
    if any(0.15 < Y[q] - y < FREI - 0.05 for q, f in B.items() for y in f): return "zu niedrig über Straße oder Gleis"
    if max(Y[q] - TH(*q) for q in Y) < BR_MIN: return "flach"
    if any(abs(Y[a] - Y[b]) > 0.35 * l for a in Y for b, l in nb[a] if l > 0.5) or max(TH(*q) - Y[q] for q in Y) > 1: return "zu steil oder Gelände darüber"
    for w, n_ in auf.values(): w.update(n_)
    for d, alt, ecken, F in P:
        H = [Y[q] for q in F]; n = [i for i, q in enumerate(F) if i in (0, len(F) - 1) or q in ecken or q in unten or abs(H[i - 1] - 2 * H[i] + H[i + 1]) > 0.02]
        d["paths"] = [q for q in d["paths"] if q is not alt]
        d.setdefault("roads", []).append({"p": [list(F[i]) for i in n], "w": 4, "l": 1, "v": 50, "ped": 1, "br": 1, "fb": 1, "ry": [round(H[i], 2) for i in n], "el": [1] * len(n)})
    return "auf Brückenhöhe mit Aufgang" if auf else "auf Brückenhöhe"


def umgebung(tiles, TH):
    """Was Rampen brauchen: Wege je Punkt, Fahrbahnen und Gleise, Hausränder."""
    an = collections.defaultdict(list); bahn = Gitter(); haus = collections.defaultdict(list); R = {}
    for d in tiles.values():
        for k in ("paths", "roads"):
            for r in d.get(k, []):
                for i, q in enumerate(r["p"]): an[q[0], q[1]].append((r, i))
        for k in ("roads", "rails"):
            for r in d.get(k, []):
                if r.get("ped") or r.get("k") == "subway" or any(r.get("el", ())): continue
                bahn.linie(r["p"], 20)
                for a, b in zip(r["p"], r["p"][1:]): R[id(a)] = r["w"] / 2 if k == "roads" else 1.6
        for b in d.get("buildings", []):
            for a, c in zip(b["p"], b["p"][1:] + b["p"][:1]):
                n = max(1, math.ceil(math.dist(a, c) / 2))
                for e in range(n): x, z = a[0] + (c[0] - a[0]) * e / n, a[1] + (c[1] - a[1]) * e / n; haus[math.floor(x / Z), math.floor(z / Z)].append((x, z))
    def fahrbahn(x, z, mehr):
        for a, b in bahn.g.get((math.floor(x / Z), math.floor(z / Z)), ()):
            dx, dz = b[0] - a[0], b[1] - a[1]; t = min(1, max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz or 1)))
            if math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < R[id(a)] + mehr: return True
        return False
    def amhaus(q, r):
        c = (math.floor(q[0] / Z), math.floor(q[1] / Z)); return any(math.dist(q, h) < r for a in (-1, 0, 1) for b in (-1, 0, 1) for h in haus.get((c[0] + a, c[1] + b), ()))
    return an, fahrbahn, amhaus


def rampe(q0, H0, g, ohne, an, fahrbahn, TH, hoehen=None):
    """Alle Wege, die an q0 auf Höhe H0 hängen, fallen mit Gefälle g, bis das Gelände sie trägt. Liste (Weg, neue Werte) oder None.
    hoehen: bekommt die Höhe der Punkte, an denen noch eine Treppe aus ohne hängt (Treppenzug mit Absätzen)."""
    Y = {}; h = [(-H0, q0)]; wege = {}
    while h:
        y, q = heapq.heappop(h); y = -y
        if q in Y: continue
        Y[q] = y
        if y < TH(*q) + 0.05: continue
        nb = [(r, i) for r, i in an[q] if id(r) not in ohne]
        an_treppe = hoehen is not None and q != q0 and any(id(r) in ohne for r, _ in an[q])
        if an_treppe: hoehen[q] = y
        if len(Y) > 60 or (not nb and q != q0 and not an_treppe): return None
        if y > TH(*q) + 0.25 and (any("w" in r or r.get("ry") or "st" in r for r, _ in nb) or (len(nb) == 1 and nb[0][1] in (0, len(nb[0][0]["p"]) - 1) and q != q0 and not an_treppe)): return None  # Straße, Treppe, Brücke oder Wegende in der Luft
        for r, i in nb:
            if "w" in r or r.get("ry") or "st" in r: continue
            wege[id(r)] = r
            for j in (i - 1, i + 1):
                if 0 <= j < len(r["p"]): o = (r["p"][j][0], r["p"][j][1]); heapq.heappush(h, (-(y - g * math.dist(q, o)), o))
    out = []
    for r in wege.values():
        p = [(q[0], q[1]) for q in r["p"]]; N = []
        for a, b in zip(p, p[1:]):
            l = math.dist(a, b); m = max(1, math.ceil(l / 2)); ya, yb = Y.get(a, -1e9), Y.get(b, -1e9)
            for e in range(m):
                q = (round(a[0] + (b[0] - a[0]) * e / m, 2), round(a[1] + (b[1] - a[1]) * e / m, 2)) if e else a; N.append((q, max(ya - g * l * e / m, yb - g * l * (1 - e / m)), e == 0))
        N.append((p[-1], Y.get(p[-1], -1e9), True)); el = [y > TH(*q) + 0.02 for q, y, _ in N]
        if not any(el): continue
        if any(y > TH(*q) + 0.1 and fahrbahn(*q, 1.3) for q, y, _ in N): return None
        behalten = [i for i, n in enumerate(N) if n[2] or el[i] or (i and el[i - 1]) or (i + 1 < len(N) and el[i + 1])]
        out.append((r, {"p": [list(N[i][0]) for i in behalten], "ry": [round(max(N[i][1], TH(*N[i][0])), 2) for i in behalten], "el": [int(el[i]) for i in behalten], "sm": 1}))
    return out


def flache(tiles, TH):
    """Treppen, deren Höhe im 4-m-Raster verschwindet. Der Unterschied zwischen den Enden kommt aus dem 1-m-Raster (tools/treppen_dgm1.json,
    tools/treppen_dgm1.py): das obere Ende liegt um so viel über dem unteren, der Weg oben läuft flach aus, bis das Gelände ihn trägt.
    Endet die Treppe oben an einem Haus, kennt das Höhenmodell den Sockel nicht; dort gilt Stufenzahl x HUB in Richtung von incline.
    Widersprechen sich Messung und OpenStreetMap, bleibt der Weg."""
    HUB = 0.15; an, fahrbahn, amhaus = umgebung(tiles, TH); stat = collections.Counter(); DGM = json.load(open("tools/treppen_dgm1.json")); offen = []
    for d in tiles.values():
        for r in d.get("paths", []):
            auf = r.pop("_auf", None); lv = r.pop("_lv", 0)
            if "st" not in r or r.get("ry"): continue
            p = [(q[0], q[1]) for q in r["p"]]; L = sum(map(math.dist, p, p[1:])); hs = [TH(*q) for q in stationen(p, 1.0) + [p[-1]]]
            if max(hs) - min(hs) >= 0.3: continue
            m = DGM.get(",".join(str(v) for q in (p[0], p[-1]) for v in q)); m = m[1] if m else 0; haus = False
            if abs(m) < 0.32:
                o = p[-1] if (auf or 0) > 0 else p[0]; haus = bool(auf) and not lv and r["st"] > 2 and r["st"] * HUB <= 2.5 and not [x for x in an[o] if x[0] is not r] and amhaus(o, 2.5) and len(an[p[0] if auf > 0 else p[-1]]) > 1
                if not haus: stat["auch im 1-m-Raster eben"] += 1; continue
                m = auf * r["st"] * HUB
            elif auf and auf * m < 0: stat["Messung gegen OSM-Richtung"] += 1; continue
            if L < 0.5 or abs(m) > 0.8 * L or (r["st"] > 2 and abs(m) > 0.3 * r["st"]): stat["zu steil"] += 1; continue
            if any(fahrbahn(*q, 0.3) for q in stationen(p, 0.5)[1:]): stat["auf der Fahrbahn"] += 1; continue
            offen.append((r, p, L, m, haus))
    sperre = set(); alle = offen; undo = {}; basis = stat
    while True:  # scheitert eine Treppe an einem schon angehobenen Punkt, fallen ihre Nachbarn mit weg: zurück auf Anfang
        stat = collections.Counter(basis); offen = [x for x in alle if id(x[0]) not in sperre]; vorher = len(sperre); runde = 0
        stat["Treppenzug passt nicht"] += len(sperre)
        flach = {id(x[0]): x for x in offen}; fuss = {}; pech = []
        def merke(w): undo.setdefault(id(w), (w, dict(w)))
        def schlecht(r, u, o): pech.append((r, u, o))  # fuss: schon angehobene Punkte (Treppenzüge: erst die untere Treppe, dann die nächste)
        def unten(x): return x[1][0] if x[3] > 0 else x[1][-1]
        def oben(x): return x[1][-1] if x[3] > 0 else x[1][0]
        davor = collections.defaultdict(set)  # Treppe -> Treppen, deren oberes Ende höchstens 15 m Weg vor ihrem Fuß liegt
        fuesse = collections.defaultdict(list)
        for x in offen: fuesse[unten(x)].append(id(x[0]))
        for x in offen:
            st = [(oben(x), 0.0)]; seen = set()
            while st:
                q, c = st.pop()
                if q in seen or c > 15: continue
                seen.add(q)
                for z in fuesse.get(q, ()):
                    if z != id(x[0]): davor[z].add(id(x[0]))
                for w, i in an[q]:
                    if "st" in w or "w" in w: continue
                    for j in (i - 1, i + 1):
                        if 0 <= j < len(w["p"]): o = k2_(w["p"][j]); st.append((o, c + math.dist(q, o)))
        while offen and runde < 12:
            runde += 1; rest = []
            for x in offen:
                r, p, L, m, haus = x; u, o = unten(x), oben(x)
                if runde < 11 and any(z in davor[id(r)] for z in (id(y[0]) for y in offen)) and not all(id(r) in davor[z] for z in davor[id(r)]): rest.append(x); continue  # die Treppe darunter zuerst
                hu = fuss.get(u, TH(*u)); H = hu + abs(m); nachbar = [y for y, _ in an[o] if y is not r]
                if fuss.get(o) is not None:  # Nachbartreppe hat das obere Ende schon gelegt
                    if not 0.5 * abs(m) < fuss[o] - hu < 1.5 * abs(m): stat["passt nicht zur Nachbartreppe"] += 1; schlecht(r, u, o); continue
                    H = fuss[o]; a = []
                elif not nachbar:
                    if H - TH(*o) > 0.45 and not amhaus(o, 2.5): stat["oben kein Weg"] += 1; schlecht(r, u, o); continue
                    a = []
                else:
                    wartet = {id(y[0]) for y in offen if not y[0].get("ry")}; a = None
                    for teil, g in ((t, g) for t in (1, 0.75, 0.5) for g in (0.04, 0.08, 0.15)):  # passt die volle Höhe nicht ins gröbere Gelände, dann weniger
                        if teil < 1 and abs(m) * teil < 0.32: break
                        hh = {}; H = hu + abs(m) * teil; a = rampe(o, H, g, {id(r)} | wartet, an, fahrbahn, TH, hh)
                        if a is not None: stat["davon niedriger"] += teil < 1; break
                    if a is None and H - TH(*o) <= 0.25: a = []; hh = {}
                    if a is None: stat["oben Straße, Platz oder Treppe"] += 1; schlecht(r, u, o); continue
                    if any(id(y) in wartet for y in nachbar): fuss[o] = H
                    for q, y in hh.items():
                        if y > TH(*q) + 0.05: fuss.setdefault(q, y)
                c = 0.0; ry = []
                for i, q in enumerate(p): c += math.dist(p[i - 1], q) if i else 0; t = c / L if m > 0 else 1 - c / L; ry.append(round(hu + (H - hu) * t, 2))
                merke(r); r["ry"] = ry; r["el"] = [1] * len(p); stat["bekommen Stufen" + (" (am Haus)" if haus else "")] += 1
                for w, n in a:
                    merke(w); w.update(n)
                    for i, q in enumerate(w["p"]):
                        if not any(y is w for y, _ in an[q[0], q[1]]): an[q[0], q[1]].append((w, i))
            offen = rest
        for r, p, *_ in alle:  # Kante zwischen Treppe und Weg
            for q, y in zip(p, r.get("ry", ())):
                for w in {id(w): w for w, _ in an[q] if w is not r}.values():
                    if any(k2_(v) == q and abs((w["ry"][i] if w.get("ry") else TH(*q)) - y) > 0.3 for i, v in enumerate(w["p"])): sperre.add(id(r))
        for r, u, o in pech:
            if u in fuss or o in fuss: sperre |= {id(y) for q in (u, o) for y, _ in an[q] if id(y) in flach}
        if len(sperre) == vorher: break
        for w, alt in undo.values(): w.clear(); w.update(alt)
        undo.clear(); an, fahrbahn, amhaus = umgebung(tiles, TH)
    print("Flache Treppen:", dict(stat), "offen", len(offen))

def strassenzug(tiles, TH, namen=("Emser Brücke",)):
    """Straßenbrücken, deren Deck zwischen zwei hohen Stücken auf den Boden fiel (tools/bridges.py hebt nur über Wasser und Kreuzungen an):
    alle zusammenhängenden Brückenstücke wie ein Faden zwischen den Enden spannen, nie tiefer als bisher."""
    br = [r for d in tiles.values() for r in d.get("roads", []) if r.get("br") and not r.get("fb")]; an = collections.defaultdict(list); fest = set(); n = 0
    for i, r in enumerate(br):
        for q in (r["p"][0], r["p"][-1]): an[k2_(q)].append(i)
    for d in tiles.values():
        for r in d.get("roads", []):
            if not r.get("br"): fest |= {k2_(q) for q in r["p"] if k2_(q) in an}
    zug = [i for i, r in enumerate(br) if r.get("n") in namen]; da = set(zug)
    while zug:
        for q in (br[(i := zug.pop())]["p"][0], br[i]["p"][-1]):
            if k2_(q) in fest: continue
            for j in an[k2_(q)]:
                if j not in da: da.add(j); zug.append(j)
    Y = {}; nb = collections.defaultdict(list)
    for i in da:
        p = [k2_(q) for q in br[i]["p"]]; y = br[i].get("ry") or [TH(*q) for q in p]
        for q, h in zip(p, y): Y[q] = max(Y.get(q, -1e9), h)
        for a, b in zip(p, p[1:]): l = max(0.1, math.dist(a, b)); nb[a].append((b, l)); nb[b].append((a, l))
    fest |= {q for q in nb if len(nb[q]) == 1}; unten = dict(Y); frei = [q for q in nb if q not in fest]
    for _ in range(40000):
        m = 0
        for q in frei: y = max(unten[q], sum(Y[o] / l for o, l in nb[q]) / sum(1 / l for _, l in nb[q])); m = max(m, abs(y - Y[q])); Y[q] = y
        if m < 0.0005: break
    for i in da:
        r = br[i]; r["ry"] = [round(Y[k2_(q)], 2) for q in r["p"]]; r["el"] = [int(Y[k2_(q)] > TH(*q) + 0.25) for q in r["p"]]; n += any(r["el"])
        if not any(r["el"]): del r["ry"], r["el"]
    steil = max((abs(Y[a] - Y[b]) / l for a in nb for b, l in nb[a] if l > 3), default=0); print(f"Straßenbrücken gespannt: {n} Stücke, größte Anhebung {max(Y[q] - unten[q] for q in Y):.1f} m, steilste Stelle {steil * 100:.0f} %")


def gehwege(tiles, br, TH):
    """Gehwege neben der Fahrbahn einer Straßenbrücke: Das Straßendeck reicht im Spiel 2,5 m über die Fahrbahn hinaus. Was bis NEBEN m daneben
    liegt, bekommt ein eigenes Deck auf gleicher Höhe; was auf dem Straßendeck liegt, fällt weg (dort ist schon ein Gehweg)."""
    NEBEN = 9.0; D = collections.defaultdict(list); stat = collections.Counter(); an, fahrbahn, _ = umgebung(tiles, TH)
    for d in tiles.values():
        for r in d.get("roads", []):
            if not r.get("ry") or r.get("fb"): continue
            R = r["w"] / 2 + NEBEN
            for i, (a, b) in enumerate(zip(r["p"], r["p"][1:])):
                if not (r["el"][i] or r["el"][i + 1]): continue
                for gx in range(math.floor((min(a[0], b[0]) - R) / Z), math.floor((max(a[0], b[0]) + R) / Z) + 1):
                    for gz in range(math.floor((min(a[1], b[1]) - R) / Z), math.floor((max(a[1], b[1]) + R) / Z) + 1): D[gx, gz].append((a, b, r["ry"][i], r["ry"][i + 1], r["w"] / 2))
    def deck(q):  # (Abstand vom Fahrbahnrand, Höhe, Punkt auf dem Gehweg der Straße) aller Straßendecks daneben, nächstes zuerst
        out = []
        for a, b, ya, yb, w in D.get((math.floor(q[0] / Z), math.floor(q[1] / Z)), ()):
            dx, dz = b[0] - a[0], b[1] - a[1]; t = min(1, max(0, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dz) / (dx * dx + dz * dz or 1))); e = math.hypot(q[0] - a[0] - dx * t, q[1] - a[1] - dz * t) - w
            if e < NEBEN: f = (w + 1.5) / max(e + w, 0.1); X, Y_ = a[0] + dx * t, a[1] + dz * t; out.append((e, ya + (yb - ya) * t, round(X + (q[0] - X) * f, 2), round(Y_ + (q[1] - Y_) * f, 2)))
        return sorted(out)
    heim = {id(r): d for d in tiles.values() for r in d.get("paths", [])}; plan = {}
    def lage(r):
        """Stützpunkte alle 2 m mit Lage (b Boden, a auf dem Straßendeck, n daneben), Deckhöhe und Abstand"""
        p = [k2_(q) for q in r["p"]]; F = []
        for a, b in zip(p, p[1:]): m = max(1, math.ceil(math.dist(a, b) / 2)); F += [(round(a[0] + (b[0] - a[0]) * e / m, 2), round(a[1] + (b[1] - a[1]) * e / m, 2)) if e else a for e in range(m)]
        F.append(p[-1]); K = []
        for v in (deck(q) for q in F):  # liegen mehrere Decks daneben, gilt das in der bisherigen Höhe
            y = next((k[1] for k in reversed(K) if k), None); K.append(next((k for k in v if y is not None and abs(k[1] - y) < 0.8), v[0]) if v else None)
        return F, K, ["b" if k is None or k[1] < TH(*q) + 0.25 else "a" if k[0] <= 2.2 else "n" for q, k in zip(F, K)]
    def stuecke(r):
        """Teile des Wegs: (Lage, Punkte, Höhen, größter Abstand) oder None, wenn das Straßendeck daneben springt"""
        F, K, A = lage(r); laeufe = []; out = []
        if any(K[n] and K[n - 1] and A[n] != "b" != A[n - 1] and abs(K[n][1] - K[n - 1][1]) > 0.35 * math.dist(F[n], F[n - 1]) + 0.3 for n in range(1, len(F))): return None
        Y = [max(k[1], TH(*q)) if a != "b" else TH(*q) for q, k, a in zip(F, K, A)]; B = list(A)  # führt der Weg vom Deck weg, läuft er als Rampe aus
        for folge, s in ((range(1, len(F)), -1), (range(len(F) - 2, -1, -1), 1)):
            for n in folge:
                y = Y[n + s] - 0.2 * math.dist(F[n], F[n + s])
                if A[n] == "b" and B[n + s] == "n" and y > Y[n] + 0.02:
                    if y > TH(*F[n]) + 0.25 and fahrbahn(*F[n], 0): return None
                    Y[n] = y; B[n] = "n" if y > TH(*F[n]) + 0.1 else "b"
        A = B
        if any(a == "n" and 0.3 < y - TH(*q) < 3.4 and fahrbahn(*q, 0.5) for q, y, a in zip(F, Y, A)): return None  # Querstraße darunter hätte keinen Platz
        for n, x in enumerate(A):
            if laeufe and laeufe[-1][0] == x: laeufe[-1][2] = n
            else: laeufe.append([x, n, n])
        for k in range(1, len(laeufe) - 1):  # kurzes Stück über einer Deckfuge oder dicht an der Fahrbahn gehört dazu
            if laeufe[k - 1][0] == laeufe[k + 1][0] == "n" and laeufe[k][2] - laeufe[k][1] < 4 and all(K[n] for n in range(laeufe[k][1], laeufe[k][2] + 1)): laeufe[k][0] = "n"
        zus = []
        for l in laeufe:
            if zus and zus[-1][0] == l[0]: zus[-1][2] = l[2]
            else: zus.append(l)
        for art, i, j in zus:
            if art == "n": i = max(0, i - 1)
            j = min(len(F) - 1, j + 1); q = F[i:j + 1]
            if len(q) < 2: continue
            if art != "n": out.append((art, q, None, 0)); continue
            H = [Y[n] for n in range(i, j + 1)]
            out.append((art, q, H, max(K[n][0] for n in range(i, j + 1) if K[n] and A[n] == "n") if any(K[n] and A[n] == "n" for n in range(i, j + 1)) else 0))
        return out
    def enden(teile, r):  # Wegenden, die neben dem Straßendeck in der Luft liegen
        for art, q, H, _ in teile:
            if art != "n": continue
            for e, v in ((0, k2_(r["p"][0])), (-1, k2_(r["p"][-1]))):
                if q[e] == v and H[e] > TH(*v) + 0.3: yield v, H[e]
    offen = [r for d in tiles.values() for r in d.get("paths", []) if not r.get("ry") and "st" not in r and sum(frozenset((k2_(a), k2_(b))) in br for a, b in zip(r["p"], r["p"][1:])) * 2 > len(r["p"]) - 1]
    gesehen = {id(r) for r in offen}; brueckenweg = set(gesehen)
    while offen:  # hinter der Brücke folgt der Gehweg der Straße, bis sie den Boden erreicht
        r = offen.pop(); t = stuecke(r)
        if t is None: stat["Straßendeck springt"] += 1; continue
        if not any(x[0] == "n" for x in t): continue
        plan[id(r)] = (r, t)
        for v, h in enden(t, r):
            for x, i in an[v]:
                if id(x) in gesehen or "w" in x or x.get("ry") or "st" in x or i not in (0, len(x["p"]) - 1): continue
                F, K, A = lage(x); A, K = (A, K) if i == 0 else (A[::-1], K[::-1])
                if len(A) > 1 and A[1] != "b" and abs(K[1][1] - h) < 0.8: gesehen.add(id(x)); offen.append(x)
    while True:  # wer am Ende in der Luft hängt, bleibt unten; das kann Nachbarn mitnehmen
        weg = []; ramp = []; stat_ende = {}
        for k, (r, t) in plan.items():
            for v, h in enden(t, r):
                rest = [(x, i) for x, i in an[v] if id(x) not in plan]; ohne = set(plan)
                if any(x.get("fb") or (x.get("w") and x.get("ry") and x["el"][i] and abs(x["ry"][i] - h) < 0.6) for x, i in rest): continue
                if any(i in (0, len(x["p"]) - 1) and lage(x)[2][0 if i == 0 else -1] == "a" and lage(x)[2][1 if i == 0 else -2] == "a" for x, i in rest if not x.get("ry") and "w" not in x): continue  # weiter auf dem Straßendeck
                if len(an[v]) > 1 and not rest: continue
                gut = True; mit = []
                for x, i in rest:
                    if "st" not in x or x.get("ry"): continue
                    p = [k2_(q) for q in x["p"]]; p = p if i == 0 else p[::-1]; L = sum(map(math.dist, p, p[1:])); u = TH(*p[-1])
                    if i not in (0, len(p) - 1) or not 0 < h - u < 0.8 * L: gut = False; break
                    c = 0.0; ry = [h]
                    for a, b in zip(p, p[1:]): c += math.dist(a, b); ry.append(h + (u - h) * c / L)
                    mit.append((x, {"ry": [round(y, 2) for y in (ry if i == 0 else ry[::-1])], "el": [1] * len(p)})); ohne.add(id(x))
                rr = next((m for m in (rampe(v, h, g, ohne, an, fahrbahn, TH) for g in (0.08, 0.15, 0.25)) if m is not None), None) if gut and rest else None
                if rr is None:
                    if (k_ := next((k_ for k_ in deck(v) if abs(k_[1] - h) < 0.8), None)): stat_ende[v] = (h, k_)  # ein kurzer Steg führt aufs Straßendeck, dort geht es weiter
                    elif h > TH(*v) + 0.7: weg.append(k)
                else: ramp += mit + rr
        if not weg: break
        for k in set(weg): stat["Ende in der Luft"] += 1; del plan[k]
    stat["Enden am Straßendeck"] = len(stat_ende)
    for k, (r, t) in plan.items():
        d = heim[k]; d["paths"] = [x for x in d["paths"] if x is not r]; stat["auf Brückenhöhe" if k in brueckenweg else "daran anschließend"] += 1; ecken = {k2_(q) for q in r["p"]}
        for art, q, H, e in t:
            if art == "b": d["paths"].append({"p": [list(v) for v in q]})
            if art != "n": continue
            n_ = [n for n in range(len(q)) if n in (0, len(q) - 1) or q[n] in ecken or abs(H[n - 1] - 2 * H[n] + H[n + 1]) > 0.02]; stat["m Deck"] += round(sum(map(math.dist, q, q[1:])))
            d.setdefault("roads", []).append({"p": [list(q[n]) for n in n_], "w": round(min(6, max(4, 2 * (e - 2.4))), 1), "l": 1, "v": 50, "ped": 1, "br": 1, "fb": 1, "ry": [round(H[n], 2) for n in n_], "el": [1] * len(n_)})
    for v, (h, k_) in stat_ende.items():
        if k_[0] > 4.6 and not any(fahrbahn(v[0] + (k_[2] - v[0]) * t / 4, v[1] + (k_[3] - v[1]) * t / 4, 0.5) and h - TH(*v) < 4.5 for t in range(5)): tiles[math.floor(v[0] / TS), math.floor(v[1] / TS)].setdefault("roads", []).append({"p": [list(v), [k_[2], k_[3]]], "w": 4, "l": 1, "v": 50, "ped": 1, "br": 1, "fb": 1, "ry": [round(h, 2), round(k_[1], 2)], "el": [1, 1]}); stat["kurze Stege"] += 1
    for w, n in ramp: w.update(n); stat["Rampen"] += 1
    print("Gehwege an Straßenbrücken:", dict(stat))


def k2_(q): return (q[0], q[1])


def treppen(tiles, treppe):
    n = 0
    for d in tiles.values():
        for r in d.get("paths", []):
            if "st" in r and r.get("ry"): continue  # schon als Brückenaufgang gebaut
            for k in ("st", "tb", "hl"): r.pop(k, None)
            t = [treppe.teile.get(frozenset(((a[0], a[1]), (b[0], b[1])))) for a, b in zip(r["p"], r["p"][1:])]
            if not t or None in t: continue
            s = (k2_(r["p"][0]), k2_(r["p"][1])); r["_auf"] = treppe.auf.get(s) or -treppe.auf.get(s[::-1], 0); r["_lv"] = int("-" in t[0].get("level", ""))  # nur für flache()
            t = t[0]; n += 1; r["st"] = int(t["step_count"]) if t.get("step_count", "").isdigit() and int(t["step_count"]) < 300 else 0
            try: b = float(t.get("width", "").replace("m", "").strip())
            except ValueError: b = 0
            if 0.8 <= b <= 12: r["tb"] = round(b, 1)
            if t.get("handrail", "no") != "no": r["hl"] = 1
    print(n, "Treppen gekennzeichnet")


def mauern(tiles, dem, treppe):
    """Weg auf eigener Rampe: kleinste Kurve über dem Gelände mit höchstens 30 % Steigung und runder Kuppe."""
    TH = dem.TH; Zg = zeugen(tiles); wasser = Gitter(); bahnen = collections.defaultdict(list); stat = collections.Counter(); knoten = collections.Counter()
    for d in tiles.values():
        for w in d.get("water", []): wasser.linie(w["p"] + [w["p"][0]])
        for r in d.get("paths", []) + d.get("roads", []):
            for q in {(q[0], q[1]) for q in r["p"]}: knoten[q] += 1
        for k in ("roads", "rails"):
            for r in d.get(k, []):
                if r.get("ped") or r.get("k") == "subway" or r.get("ry"): continue
                R = r["w"] / 2 + 1.3 if k == "roads" else 2.8
                for a, b in zip(r["p"], r["p"][1:]):
                    for gx in range(math.floor((min(a[0], b[0]) - R - 8) / Z), math.floor((max(a[0], b[0]) + R + 8) / Z) + 1):
                        for gz in range(math.floor((min(a[1], b[1]) - R - 8) / Z), math.floor((max(a[1], b[1]) + R + 8) / Z) + 1): bahnen[gx, gz].append((a, b, R))
    def bahn(x, z, mehr=0):
        for a, b, R in bahnen.get((math.floor(x / Z), math.floor(z / Z)), ()):
            dx, dz = b[0] - a[0], b[1] - a[1]; t = min(1, max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz or 1)))
            if math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < R + mehr: return True
        return False
    phi = lambda e: 0.031 * e * e if e < 4.8 else 0.714 + 0.3 * (e - 4.8)
    haus = collections.defaultdict(list)
    for d in tiles.values():
        for b in d.get("buildings", []):
            xs = [q[0] for q in b["p"]]; zs = [q[1] for q in b["p"]]
            for gx in range(math.floor(min(xs) / Z), math.floor(max(xs) / Z) + 1):
                for gz in range(math.floor(min(zs) / Z), math.floor(max(zs) / Z) + 1): haus[gx, gz].append(b["p"])
    def drin(x, z):
        for p in haus.get((math.floor(x / Z), math.floor(z / Z)), ()):
            c = False
            for i in range(len(p)):
                a, b = p[i - 1], p[i]
                if (a[1] > z) != (b[1] > z) and x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]: c = not c
            if c: return True
        return False
    k2 = lambda q: (q[0], q[1]); W = [r for d in tiles.values() for r in d.get("paths", []) if not (r.get("ry") or "st" in r)]; ends = collections.defaultdict(list); seen = set()
    for i, r in enumerate(W):
        for q in (r["p"][0], r["p"][-1]): ends[k2(q)].append(i)
    def weiter(i, q):  # nächstes Stück, wenn an q nur zwei Wegenden zusammenkommen
        return next((j for j in ends[q] if j != i and j not in seen), None) if knoten[q] == 2 and len(ends[q]) == 2 else None
    for start in range(len(W)):
        if start in seen: continue
        seen.add(start); kette = [(W[start], False)]
        for vorn in (False, True):
            i = start; q = k2(W[i]["p"][0 if vorn else -1])
            while (j := weiter(i, q)) is not None:
                seen.add(j); p = W[j]["p"]; kopf = k2(p[0]) == q  # kopf: Stück beginnt an q
                kette.insert(0, (W[j], kopf)) if vorn else kette.append((W[j], not kopf)); q = k2(p[-1] if kopf else p[0]); i = j
        P = []
        for r, um in kette: p = r["p"][::-1] if um else r["p"]; P += p[1:] if P else p
        S = stationen(P, 1.0)
        if len(S) < 9 or any(dem.tile((math.floor(q[0] / TS), math.floor(q[1] / TS))) is None for q in S): continue
        h = [TH(*q) for q in S]; k = [abs(h[i - 4] - 2 * h[i] + h[i + 4]) if 4 <= i < len(S) - 4 else 0 for i in range(len(S))]
        if max(k) < MAUER: continue
        M = [max(h[j] - phi(abs(i - j)) for j in range(max(0, i - 40), min(len(S), i + 41))) for i in range(len(S))]
        ry = {}; fertig = set()
        for i in sorted(range(len(S)), key=lambda i: -k[i]):
            if k[i] < MAUER: break
            if i in fertig: continue
            a = b = i
            while a > 0 and (M[a] - h[a] > 0.08 or i - a < 4): a -= 1
            while b < len(S) - 1 and (M[b] - h[b] > 0.08 or b - i < 4): b += 1
            fertig |= set(range(a, b + 1)); hub = max(M[j] - h[j] for j in range(a, b + 1)); x, z = S[i]
            if treppe.nah(x, z, 5): stat["Treppe bleibt"] += 1
            elif not bahn(x, z, 8): stat["nicht neben Straße oder Gleis"] += 1
            elif wasser.nah(x, z, 8): stat["Ufer bleibt"] += 1
            elif M[a] - h[a] > 0.25 or M[b] - h[b] > 0.25: stat["Weg zu kurz für die Rampe"] += 1
            elif hub > 4: stat["höher als 4 m"] += 1
            elif any(M[j] - h[j] > 0.3 and bahn(*S[j]) for j in range(a, b + 1)): stat["Fahrbahn oder Gleis im Weg"] += 1
            elif any(M[j] - h[j] > 0.3 and drin(*S[j]) for j in range(a, b + 1)): stat["Haus im Weg"] += 1
            elif any(knoten[k2(q)] > 1 and not (knoten[k2(q)] == 2 and len(ends[k2(q)]) == 2) and max((M[j] - h[j] for j in range(a, b + 1) if math.dist(q, S[j]) < 1.5), default=0) > 0.45 for q in P): stat["Kreuzung mit anderem Weg"] += 1
            else: ry.update({j: M[j] for j in range(a, b + 1)}); stat["auf Stützmauern"] += 1
        if not ry: continue
        c0 = 0.0
        for r, um in kette:
            p = r["p"][::-1] if um else r["p"]; c = c0; N = []
            for n, q in enumerate(p):
                if n: c += math.dist(p[n - 1], q)
                j = min(len(S) - 1, int(c)); y = ry.get(round(c)); N.append((c, q, y if y is None or j not in ry or j + 1 not in ry else ry[j] + (ry[j + 1] - ry[j]) * (c - j)))
            for j, y in ry.items():
                if c0 < j < c and (j % 2 == 0 or j - 1 not in ry or j + 1 not in ry) and min(abs(j - n[0]) for n in N) > 0.3: N.append((float(j), [round(S[j][0], 2), round(S[j][1], 2)], y))
            c0 = c
            if not any(n[2] is not None for n in N): continue
            N.sort(key=lambda n: n[0])
            if um: N.reverse()
            r["p"] = [n[1] for n in N]; r["ry"] = [round(TH(*n[1]) if n[2] is None else max(n[2], TH(*n[1])), 2) for n in N]; r["el"] = [0 if n[2] is None else 1 for n in N]; r["sm"] = 1
    print("Stützmauern:", dict(stat))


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
        wege += [r["p"] for r in d.get("paths", []) if not r.get("ry")] + [r["p"] for r in d.get("roads", []) if r.get("ped") and not r.get("ry")]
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
    plaetze(tiles); strassenzug(tiles, dem.TH); treppen(tiles, treppe); bruecken(tiles, br, dem.TH); glaetten(tiles, dem, treppe); gehwege(tiles, br, dem.TH); mauern(tiles, dem, treppe); flache(tiles, dem.TH)
    neu = [k for k, d in tiles.items() if json.dumps(d) != vor[k]]; print(len(neu), "Kacheln,", len(dem.dirty), "Höhenkacheln geändert")
    if dry: return
    for k in neu: open(files[k], "w", encoding="utf-8").write(json.dumps(tiles[k], separators=(",", ":"), ensure_ascii=False))
    for k in dem.dirty: open(f"data/dem/{k[0]}_{k[1]}.bin", "wb").write(struct.pack(f"<{DEM_N * DEM_N}H", *dem.t[k]))


if __name__ == "__main__": main("--dry" in sys.argv)
