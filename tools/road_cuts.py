"""Straßen unter Bahndämmen und Höcker im Geländemodell (12.12.2026).

Das Geländemodell kennt an vielen Unterführungen nur den Damm: die Straße sprang dort 5 bis 6 m hoch und dahinter wieder
hinunter (Mörfelder Landstraße, Idsteiner Straße). Dazu kommen kurze Höcker, etwa Reste unter Straßenbrücken.
Erkannt wird ein Höcker nur, wenn eine Autostraße auf BEIDEN Seiten steiler als 15 % ist und danach wieder auf die alte
Höhe zurückkommt. Das Gelände wird unter Fahrbahn und Gehweg auf die Gerade zwischen den beiden Fußpunkten abgesenkt,
nie angehoben. Uferwege, Treppen, Fußgängerzonen, Rampen und Tunnelgruben bleiben, wie sie sind.
Danach hebt railbridges.lift_rails die Gleise über dem Einschnitt an; bleibt ein Gleis im Einschnitt oder
sackte ein Haus, ein Brückenkopf, eine Autobahn oder eine Fußgängerzone mit ab, wird der Einschnitt
erst schmaler und zuletzt verworfen. Mehrfach aufrufbar: schon durchstochene Dämme findet es nicht mehr.

Aufruf im Repo: python3 -I tools/road_cuts.py [--dry]
"""
import array, copy, glob, json, math, os, struct, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from railbridges import lift_rails, _cross

TS = 500; DEM_N = 126; STEP = 4
REACH = 110.0    # so weit wird je Seite nach dem Fußpunkt gesucht (m)
STEEP = 0.15     # steiler fährt in Frankfurt keine Straße
MIN_H = 1.0      # Mindesthöhe des Höckers über der Geraden
MAX_H = 12.0     # höher ist kein Damm, sondern eine Lücke in den Höhendaten
CHORD = 0.08     # Steigung der neuen Fahrbahn höchstens
G = 50
RAND = (4.5, 2.5, 1.2)  # Streifen neben der Fahrbahn (m): sackt etwas mit ab, wird schmaler geschnitten, erst zuletzt verworfen
DIP = 1.0        # ab dieser Tiefe bekommt ein Gleis über einem Einschnitt eine Brücke


class Dem:
    def __init__(self):
        self.t = {}; self.dirty = set()
    def tile(self, k):
        if k not in self.t:
            fn = f"data/dem/{k[0]}_{k[1]}.bin"
            self.t[k] = array.array("H", struct.unpack(f"<{DEM_N * DEM_N}H", open(fn, "rb").read())) if os.path.exists(fn) else None
        return self.t[k]
    def TH(self, x, z):
        tx, tz = math.floor(x / TS), math.floor(z / TS); H = self.tile((tx, tz))
        if H is None: return 0.0
        fx = (x - tx * TS) / STEP; fz = (z - tz * TS) / STEP
        i = min(DEM_N - 2, int(fx)); j = min(DEM_N - 2, int(fz)); u = fx - i; v = fz - j; n = DEM_N
        return ((H[j * n + i] * (1 - u) + H[j * n + i + 1] * u) * (1 - v) + (H[(j + 1) * n + i] * (1 - u) + H[(j + 1) * n + i + 1] * u) * v) / 100 - 50
    def slots(self, gx, gz):  # Kachelränder liegen doppelt in den Nachbarkacheln
        m = DEM_N - 1; tx, i = divmod(gx, m); tz, j = divmod(gz, m)
        for a, ii in ((tx, i), (tx - 1, m)) if i == 0 else ((tx, i),):
            for b, jj in ((tz, j), (tz - 1, m)) if j == 0 else ((tz, j),):
                if self.tile((a, b)) is not None: yield (a, b), jj * DEM_N + ii
    def lower(self, gx, gz, y, undo):
        v = max(0, round((y + 50) * 100))
        for k, n in self.slots(gx, gz):
            if self.t[k][n] > v: undo.append((k, n, self.t[k][n])); self.t[k][n] = v; self.dirty.add(k)


def cells(a, b, pad=0):
    for gx in range(math.floor((min(a[0], b[0]) - pad) / G), math.floor((max(a[0], b[0]) + pad) / G) + 1):
        for gz in range(math.floor((min(a[1], b[1]) - pad) / G), math.floor((max(a[1], b[1]) + pad) / G) + 1):
            yield gx, gz


def walk(adj, prev, cur, dist):
    """Folgt der geradesten Straße. [(a, b, s am Anfang, s am Ende)]"""
    out = []; seen = {prev, cur}
    while dist < REACH:
        hx, hz = cur[0] - prev[0], cur[1] - prev[1]; best, bc = None, math.cos(math.radians(50))
        for n in adj.get(cur, ()):
            if n in seen: continue
            dx, dz = n[0] - cur[0], n[1] - cur[1]; c = (hx * dx + hz * dz) / ((math.hypot(hx, hz) * math.hypot(dx, dz)) or 1)
            if c > bc: best, bc = n, c
        if best is None: break
        e = dist + math.dist(cur, best); out.append((cur, best, dist, e)); seen.add(best); prev, cur, dist = cur, best, e
    return out


def find(lines, quer, TH, nur_unter=None):
    """lines: Straßen oder Wege; quer: Straßen, die oben auf einem echten Hügel queren könnten; nur_unter: Gleise und
    Brücken, von denen mindestens eine über dem Höcker queren muss (für Wege, sonst träfe es echte Treppen).
    Liefert die Höcker als (Höhe, [(a, b, s0, s1)], s0, h0, s1, h1), höchste zuerst."""
    adj = {}; width = {}
    high = {}  # Querungen auf Dammhöhe: Straßen ohne Brücke und Wege
    for kind, ls in (("quer", quer), ("line", lines)):
        for r in ls:
            p = [tuple(q) for q in r["p"]]
            for i, (a, b) in enumerate(zip(p, p[1:])):
                if a == b: continue
                deck = r.get("ry") and (r["el"][i] or r["el"][i + 1])
                if deck or r.get("br"): continue
                if kind == "quer":
                    for c in cells(a, b): high.setdefault(c, []).append((a, b))
                elif not r.get("ped") and not r.get("mw"):
                    adj.setdefault(a, set()).add(b); adj.setdefault(b, set()).add(a)
                    k = (min(a, b), max(a, b)); width[k] = max(width.get(k, 0), r.get("w", -1))
    drueber = {}
    for r in nur_unter or ():
        for a, b in zip(r["p"], r["p"][1:]):
            for c in cells(a, b): drueber.setdefault(c, set()).add((tuple(a), tuple(b)))
    found = {}
    for a in sorted(adj):
        for b in sorted(adj[a]):
            if b < a: continue
            L = math.dist(a, b); n = max(1, math.ceil(L / 2)); h = [TH(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for i in range(n + 1)]
            if L < 1 or max(abs(x - y) for x, y in zip(h, h[1:])) < STEEP * L / n: continue
            way = [(q, p, -e, -s) for p, q, s, e in walk(adj, b, a, 0)][::-1] + [(a, b, 0, L)] + walk(adj, a, b, L)
            prof = []
            for p, q, s0, s1 in way:
                m = max(1, math.ceil((s1 - s0) / 2))
                prof += [(s0 + (s1 - s0) * i / m, p[0] + (q[0] - p[0]) * i / m, p[1] + (q[1] - p[1]) * i / m) for i in range(m)]
            prof.append((way[-1][3], *way[-1][1])); H = [TH(x, z) for _, x, z in prof]; S = [q[0] for q in prof]
            # steile Flanken: hinauf vor dem Scheitel, hinunter danach (Anstieg über 4 m gemessen)
            up = [i for i in range(len(S) - 2) if H[i + 2] - H[i] > STEEP * (S[i + 2] - S[i]) and H[i + 2] - H[i] > 0.4]
            dn = [i for i in range(len(S) - 2) if H[i] - H[i + 2] > STEEP * (S[i + 2] - S[i]) and H[i] - H[i + 2] > 0.4]
            for u in up:
                d = [i for i in dn if i >= u and S[i] - S[u] <= REACH]
                if not d: continue
                best = None
                for e in d:  # Fußpunkte: tiefster Punkt bis 14 m vor bzw. hinter den Flanken
                    i0 = min((i for i in range(u + 1) if S[u] - S[i] <= 14), key=lambda i: H[i]); i1 = min((i for i in range(e + 2, len(S)) if S[i] - S[e] <= 18), key=lambda i: H[i], default=None)
                    if i1 is None or S[i1] - S[i0] < 4 or S[i1] - S[i0] > REACH: continue
                    g = (H[i1] - H[i0]) / (S[i1] - S[i0])
                    if abs(g) > CHORD: continue
                    ex = [H[i] - H[i0] - g * (S[i] - S[i0]) for i in range(i0, i1 + 1)]
                    if not MIN_H <= max(ex) <= MAX_H or min(ex) < -0.6: continue
                    if best is None or max(ex) > best[0] + 0.3: best = (max(ex), i0, i1)
                if not best: continue
                ex, i0, i1 = best; part = [(p, q, s0, s1) for p, q, s0, s1 in way if s1 > S[i0] and s0 < S[i1]]
                nodes = {p for p, *_ in part} | {q for _, q, *_ in part}; y = lambda s: H[i0] + (H[i1] - H[i0]) * (s - S[i0]) / (S[i1] - S[i0]); frei = True
                selbst = {frozenset((p, q)) for p, q, *_ in way}
                for p, q, s0, s1 in part:  # liegt oben eine andere Straße ohne Brücke im selben Niveau, ist es ein echter Hügel
                    for c, d2 in {o for k in cells(p, q) for o in high.get(k, ())}:
                        if frozenset((c, d2)) in selbst: continue
                        for e, o in ((c, d2), (d2, c)):
                            if e in nodes:  # Einmündung oben auf dem Höcker
                                s = next((s0 if e == p else s1 for p, q, s0, s1 in part if e in (p, q)));
                                if S[i0] < s < S[i1] and TH(*e) - y(s) > 1.2: frei = False
                                break
                        else:
                            t = _cross(p, q, c, d2)
                            if t is not None:
                                s = s0 + (s1 - s0) * t
                                if S[i0] < s < S[i1] and TH(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t) - y(s) > 1.2: frei = False
                if not frei: continue
                if nur_unter is not None and not any(_cross(p, q, c, d2) is not None for p, q, *_ in part for c, d2 in {o for k in cells(p, q) for o in drueber.get(k, ())}): continue
                key = frozenset(p[:2] for p in part)
                if key not in found or ex > found[key][0] + 0.01:
                    found[key] = (ex, [(p, q, s0, s1, width[(min(p, q), max(p, q))]) for p, q, s0, s1 in part], S[i0], H[i0], S[i1], H[i1])
    return sorted(found.values(), key=lambda f: -f[0])


def cut(dem, f, rand=RAND[0]):
    """Senkt das Gelände unter Fahrbahn und Gehweg auf die Gerade. Liefert die alten Werte; rand: Streifen neben der Fahrbahn."""
    _, part, s0, h0, s1, h1 = f; undo = []
    for p, q, a, b, w in part:
        # Wege mindestens 3 m: unter der halben Rasterdiagonale (2,83 m) entstünde ein Sägezahn
        R = w / 2 + rand if w > 0 else min(4.0, max(3.0, 1 + rand)); L = math.dist(p, q)
        for gx in range(math.ceil((min(p[0], q[0]) - R) / STEP), math.floor((max(p[0], q[0]) + R) / STEP) + 1):
            for gz in range(math.ceil((min(p[1], q[1]) - R) / STEP), math.floor((max(p[1], q[1]) + R) / STEP) + 1):
                x, z = gx * STEP, gz * STEP; t = min(1, max(0, ((x - p[0]) * (q[0] - p[0]) + (z - p[1]) * (q[1] - p[1])) / (L * L)))
                s = a + t * L
                if math.hypot(x - p[0] - (q[0] - p[0]) * t, z - p[1] - (q[1] - p[1]) * t) > R or not s0 <= s <= s1: continue
                dem.lower(gx, gz, h0 + (h1 - h0) * (s - s0) / (s1 - s0), undo)
    return undo


class Dem2(Dem):
    """Wegwerf-Sicht auf ein Geländemodell: merkt sich, welche Rasterpunkte ein Einschnitt senken würde, ändert nichts."""
    def __init__(self, dem): self.d = dem; self.dirty = set()
    def tile(self, k): return self.d.tile(k)
    def lower(self, gx, gz, y, undo):
        v = max(0, round((y + 50) * 100))
        for k, n in self.slots(gx, gz):
            if self.tile(k)[n] > v: undo.append((k, n, None))


def rail_h(r, i, t, TH, x, z):
    return max(TH(x, z), r["ry"][i] + (r["ry"][i + 1] - r["ry"][i]) * t) if r.get("ry") and (r["el"][i] or r["el"][i + 1]) else TH(x, z)


def rail_samples(rails):
    for k, r in enumerate(rails):
        if r.get("k") == "subway": continue
        for i, (a, b) in enumerate(zip(r["p"], r["p"][1:])):
            n = max(1, math.ceil(math.dist(a, b) / 4))
            for j in range(n):
                t = (j + 0.5) / n; yield k, r, i, t, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t


def zeugen(tiles):
    """Punkte, die ein Einschnitt nicht mitnehmen darf: Hausecken, Brückenköpfe, Autobahnen, Fußgängerzonen."""
    for d in tiles.values():
        for b in d.get("buildings", []):
            for x, z in b["p"]: yield x, z
        for r in d.get("roads", []):
            for i, (a, b) in enumerate(zip(r["p"], r["p"][1:])):
                el = r.get("ry") and (r["el"][i], r["el"][i + 1])
                if el and any(el): yield from (p for p, e in ((a, el[0]), (b, el[1])) if not e)
                elif r.get("ped") or r.get("mw"):
                    n = max(1, math.ceil(math.dist(a, b) / 4))
                    for q in range(n + 1): yield a[0] + (b[0] - a[0]) * q / n, a[1] + (b[1] - a[1]) * q / n


def main(dry):
    files = sorted(glob.glob("data/tiles/*_*.json")); tiles = {f: json.load(open(f, encoding="utf-8")) for f in files}
    get = lambda k: [r for d in tiles.values() for r in d.get(k, [])]
    roads, paths, rails = get("roads"), get("paths"), get("rails"); autos = [r for r in roads if not r.get("ped")]; before = {f: json.dumps(d.get("rails")) for f, d in tiles.items()}
    old = Dem(); dem = Dem(); alt = {}
    for _, r, i, t, x, z in rail_samples(rails): alt[(round(x, 1), round(z, 1))] = rail_h(r, i, t, old.TH, x, z)
    ref = lambda x, z: alt.get((round(x, 1), round(z, 1)), old.TH(x, z))  # bisherige Gleishöhe, auch auf vorhandenen Brücken
    saved = [(r, copy.deepcopy(r)) for r in rails]; fest = list(zeugen(tiles)); bruecken = [r for r in rails if r.get("k") != "subway"] + [r for r in roads if r.get("br")]
    # Straßenbahnen fahren mit der Straße unter der Eisenbahn durch (Lyoner Straße) und brauchen denselben Einschnitt
    trams = [dict(r, w=3) for r in rails if r.get("k") == "tram"]; bahn = [r for r in bruecken if r.get("k") in ("rail", "light_rail")]
    tf = find(trams, autos, old.TH, bahn); todo = find(autos, autos, old.TH) + find(paths, autos, old.TH, bruecken) + tf
    unten = {frozenset((p, q)) for f in tf for p, q, *_ in f[1]}; quer = roads + trams; lift_rails(rails, quer, old.TH, DIP); basis = [json.dumps(r) for r in rails]; print(len(todo), "Höcker erkannt")
    kid = lambda f: (f[1][0][:2], f[1][-1][:2])
    stufe = {}; wegk = {kid(f) for f in todo if all(q[4] <= 0 for q in f[1])} - {kid(f) for f in todo if any(q[4] > 0 for q in f[1])}; bahnen = []
    for r in autos:
        if r.get("br"): continue
        for i, (a, b) in enumerate(zip(r["p"], r["p"][1:])):
            if r.get("ry") and (r["el"][i] or r["el"][i + 1]): continue
            n = max(1, math.ceil(math.dist(a, b) / 4)); bahnen += [(a[0] + (b[0] - a[0]) * q / n, a[1] + (b[1] - a[1]) * q / n) for q in range(n + 1)]
    for runde in range(40):
        for r, c in saved: r.clear(); r.update(copy.deepcopy(c))
        dem = Dem(); fs = [f for f in todo if stufe.get(kid(f), 0) < len(RAND)]; wer = {}
        for f in fs:
            for k, n, _ in cut(Dem2(old), f, RAND[stufe.get(kid(f), 0)]): wer.setdefault((k, n), set()).add(kid(f))
            cut(dem, f, RAND[stufe.get(kid(f), 0)])
        lift_rails(rails, quer, dem.TH, DIP)
        for (r, c), b in zip(saved, basis):  # lift_rails ändert auch ohne Einschnitt Einzelnes: nur Neues übernehmen
            if json.dumps(r) == b: r.clear(); r.update(copy.deepcopy(c))
        # Vergleich mit dem alten Gelände: Gleis, Haus, Brückenkopf usw. dürfen durch den Einschnitt nicht tiefer liegen
        sackt = [(x, z) for _, r, i, t, x, z in rail_samples(rails) if ref(x, z) - rail_h(r, i, t, dem.TH, x, z) >= 0.6 and frozenset((tuple(r["p"][i]), tuple(r["p"][i + 1]))) not in unten]
        sackt += [(x, z) for x, z in fest if (math.floor(x / TS), math.floor(z / TS)) in dem.dirty and old.TH(x, z) - dem.TH(x, z) >= 0.6]
        schlecht = set()
        for x, z in sackt:  # schuld ist nur, wer einen der vier Rasterpunkte um die Stelle abgesenkt hat
            gx, gz = math.floor(x / STEP), math.floor(z / STEP)
            for a in (0, 1):
                for b in (0, 1):
                    for sl in old.slots(gx + a, gz + b): schlecht |= wer.get(sl, set())
        for x, z in bahnen:  # ein Wegeinschnitt darf keine Fahrbahn daneben aufreißen (Straßeneinschnitte senken sie absichtlich)
            if (math.floor(x / TS), math.floor(z / TS)) not in dem.dirty or old.TH(x, z) - dem.TH(x, z) < 0.6: continue
            gx, gz = math.floor(x / STEP), math.floor(z / STEP)
            schlecht |= {k for a in (0, 1) for b in (0, 1) for sl in old.slots(gx + a, gz + b) for k in wer.get(sl, ()) if k in wegk}
        print(f"Runde {runde + 1}: {len(fs)} Einschnitte, {len(schlecht)} schmaler oder verworfen (Gleis, Haus oder Brückenkopf würde absacken)")
        if not schlecht: break
        for k in schlecht: stufe[k] = stufe.get(k, 0) + 1
    else: sys.exit("keine stabile Lösung")
    rd = [f for f, d in tiles.items() if json.dumps(d.get("rails")) != before[f]]
    for f in fs[:40]: p = f[1][len(f[1]) // 2][0]; print(f"  {f[0]:.1f} m bei {p[0]:.0f},{p[1]:.0f}, Länge {f[4] - f[2]:.0f} m")
    print(len(fs), "Einschnitte,", len(dem.dirty), "Höhenkacheln,", len(rd), "Kacheln mit geänderten Gleisen")
    if dry: return
    for k in dem.dirty: open(f"data/dem/{k[0]}_{k[1]}.bin", "wb").write(struct.pack(f"<{DEM_N * DEM_N}H", *dem.t[k]))
    for f in rd: open(f, "w", encoding="utf-8").write(json.dumps(tiles[f], separators=(",", ":"), ensure_ascii=False))


if __name__ == "__main__": main("--dry" in sys.argv)
