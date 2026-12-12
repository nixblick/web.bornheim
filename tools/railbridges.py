"""Eisenbahnbrücken (#226): Gleise über Unterführungen anheben.

Das Geländemodell (DGM) kennt keine Brücken: wo eine Bahnstrecke auf dem Damm eine Straße überquert, sackt es
auf Straßenhöhe ab und die Gleise liefen mit hinunter. Die Kartendaten führen bei Gleisen keine Brücken, deshalb
kommt die Brücke aus dem Gelände: Quert ein Gleis (rail, light_rail) eine Straße ohne Brücke und liegt das Gelände
auf dem Gleis davor UND dahinter (8 bis 80 m) mehr als 3 m höher, ist das eine Unterführung. Das Deck ist die
obere Hüllgerade zwischen den beiden Schultern; die betroffenen Gleise bekommen ry/el wie Straßen.

lift_rails(rails, roads, TH) ändert die Gleise (p, ry, el) und liefert die Zahl der geänderten Stücke.
"""
import math

KINDS = ("rail", "light_rail")
REACH = 100.0   # so weit werden die Schultern je Seite gesucht (m entlang des Gleises)
DIP = 3.0       # Mindesttiefe der Senke
NEAR = 80.0     # so nah müssen die Schultern liegen (3 m auf 80 m: steiler fährt keine Bahn)
G = 50


def _k(p):
    return (p[0], p[1])


def _cross(a, b, c, d):
    rx, rz, sx, sz = b[0] - a[0], b[1] - a[1], d[0] - c[0], d[1] - c[1]
    den = rx * sz - rz * sx
    if abs(den) < 1e-9:
        return None
    t = ((c[0] - a[0]) * sz - (c[1] - a[1]) * sx) / den
    u = ((c[0] - a[0]) * rz - (c[1] - a[1]) * rx) / den
    return t if 0 <= t <= 1 and 0 <= u <= 1 else None


def _cells(a, b):
    for gx in range(math.floor(min(a[0], b[0]) / G), math.floor(max(a[0], b[0]) / G) + 1):
        for gz in range(math.floor(min(a[1], b[1]) / G), math.floor(max(a[1], b[1]) / G) + 1):
            yield (gx, gz)


def _walk(adj, prev, cur, dist):
    """Folgt dem geradesten Gleis ab cur (von prev kommend). Liefert [(Segment a, b, s am Anfang, s am Ende)]."""
    out = []
    while dist < REACH:
        hx, hz = cur[0] - prev[0], cur[1] - prev[1]
        best, bc = None, math.cos(math.radians(35))
        for n in adj[cur]:
            if n == prev:
                continue
            dx, dz = n[0] - cur[0], n[1] - cur[1]
            c = (hx * dx + hz * dz) / ((math.hypot(hx, hz) * math.hypot(dx, dz)) or 1)
            if c > bc:
                best, bc = n, c
        if best is None:
            break
        end = dist + math.dist(cur, best)
        out.append((cur, best, dist, end))
        prev, cur, dist = cur, best, end
    return out


def lift_rails(rails, roads, TH, dip=DIP):
    tracks = [r for r in rails if r.get("k") in KINDS]
    adj = {}
    for r in tracks:
        for a, b in zip(r["p"], r["p"][1:]):
            if _k(a) == _k(b):
                continue
            adj.setdefault(_k(a), set()).add(_k(b))
            adj.setdefault(_k(b), set()).add(_k(a))
    grid = {}
    for r in roads:
        if r.get("br"):
            continue
        for a, b in zip(r["p"], r["p"][1:]):
            for c in _cells(a, b):
                grid.setdefault(c, []).append((a, b))

    spans = []  # (Weg [(a, b, s_a, s_b)], s0, h0, s1, h1)
    for a in sorted(adj):
        for b in sorted(adj[a]):
            if b < a:
                continue
            L = math.dist(a, b)
            near = [q for c in _cells(a, b) for q in grid.get(c, ())]
            for t in sorted({t for t in (_cross(a, b, c, d) for c, d in near) if t is not None}):
                path = [(a, b, -t * L, (1 - t) * L)]
                path += _walk(adj, a, b, (1 - t) * L)
                path += [(q, p, -e, -s) for p, q, s, e in _walk(adj, b, a, t * L)]
                prof = {}
                for p, q, s0, s1 in path:
                    n = max(1, int((s1 - s0) / 2))
                    for i in range(n + 1):
                        s = s0 + (s1 - s0) * i / n
                        if abs(s) <= REACH:
                            prof[round(s, 2)] = TH(p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n)
                x, z = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
                h = TH(x, z)
                before = [(s, v) for s, v in prof.items() if s <= -8]
                after = [(s, v) for s, v in prof.items() if s >= 8]
                if not all(any(v - h > dip for s, v in side if abs(s) <= NEAR) for side in (before, after)):
                    continue
                # obere Hüllgerade über der Querung
                y, s0, h0, s1, h1 = max(((va * sb - vb * sa) / (sb - sa), sa, va, sb, vb) for sa, va in before for sb, vb in after)
                spans.append((path, s0, h0, s1, h1))

    # Schulterpunkte einfügen, damit das Deck dort beginnt und endet
    extra = {}  # Segment (kleiner, größer) -> {Punkt}
    for path, s0, _, s1, _ in spans:
        for s in (s0, s1):
            for p, q, a, b in path:
                if a + 0.5 < s < b - 0.5:
                    f = (s - a) / (b - a)
                    pt = (round(p[0] + (q[0] - p[0]) * f, 2), round(p[1] + (q[1] - p[1]) * f, 2))
                    extra.setdefault(tuple(sorted((p, q))), set()).add(pt)
                    break

    def chain(p, q):
        return [p] + sorted(extra.get(tuple(sorted((p, q))), ()), key=lambda m: math.dist(p, m)) + [q]

    H = {}
    for path, s0, h0, s1, h1 in spans:
        for p, q, a, _ in path:
            for m in chain(p, q):
                s = a + math.dist(p, m)
                if s0 - 0.5 <= s <= s1 + 0.5:
                    v = max(TH(*m), h0 + (h1 - h0) * (s - s0) / (s1 - s0))
                    H[m] = max(H.get(m, -1e9), v)

    changed = 0
    for r in tracks:
        pts = [r["p"][0]]
        for a, b in zip(r["p"], r["p"][1:]):
            pts += [list(m) for m in chain(_k(a), _k(b))[1:-1]] + [b]
        ry = [round(max(TH(*p), H.get(_k(p), -1e9)), 2) for p in pts]
        el = [1 if v > TH(*p) + 0.25 else 0 for v, p in zip(ry, pts)]
        if not any(el):
            continue
        r["p"], r["ry"], r["el"] = pts, ry, el
        changed += 1
    return changed
