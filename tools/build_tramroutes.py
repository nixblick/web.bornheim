"""Straßenbahnlinien aus OpenStreetMap -> data/tramroutes.json (#279), im Format von data/busroutes.json:
ref (Linie), n (Ziel), p (Linienführung, Meter), s (Haltepunkte in Fahrtrichtung), sn (Haltestellennamen).
Quelle: Overpass, Relationen route=tram im Stadtgebiet. Koordinaten wie tools/build_city.py (gleicher Ursprung).
Aufruf: python3 -I tools/build_tramroutes.py   (Daten © OpenStreetMap-Mitwirkende, ODbL)"""
import json, math, sys, time, urllib.parse, urllib.request

lat0, lon0 = 50.129441, 8.7096938  # wie tools/build_city.py
R = 6371000.0
BBOX = "50.0,8.5,50.25,8.85"
SERVER = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]
Q = f'[out:json][timeout:120];rel["route"="tram"]({BBOX})->.r;.r out geom;node(r.r);out;'


def xy(lat, lon):
    x = math.radians(lon - lon0) * R * math.cos(math.radians(lat0))
    z = -math.radians(lat - lat0) * R
    return [round(x), round(z)]


def holen():
    body = urllib.parse.urlencode({"data": Q}).encode()
    for runde in range(4):
        for url in SERVER:
            if runde:
                time.sleep(10 * runde)
            try:
                req = urllib.request.Request(url, body, {"User-Agent": "bornheim-build/1.0"})
                return json.load(urllib.request.urlopen(req, timeout=180))
            except Exception as e:  # nächster Server, dann nächste Runde
                print("Server", url, "nicht erreichbar:", e, file=sys.stderr)
    sys.exit("kein Overpass-Server erreichbar")


def kette(wege):
    """Wege der Relation zu einer Linie verbinden, jeden Weg so drehen, dass er am Ende des vorigen anschließt."""
    out = []
    for i, w in enumerate(wege):
        if not w:
            continue
        if not out:
            if i + 1 < len(wege) and wege[i + 1] and min(math.dist(w[0], wege[i + 1][0]), math.dist(w[0], wege[i + 1][-1])) < min(math.dist(w[-1], wege[i + 1][0]), math.dist(w[-1], wege[i + 1][-1])):
                w = w[::-1]
            out += w
            continue
        if math.dist(out[-1], w[-1]) < math.dist(out[-1], w[0]):
            w = w[::-1]
        out += w[1:] if math.dist(out[-1], w[0]) < 1 else w
    return out


def main():
    d = holen()
    knoten = {e["id"]: e for e in d["elements"] if e["type"] == "node"}
    linien = []
    for r in (e for e in d["elements"] if e["type"] == "relation"):
        t = r.get("tags", {})
        wege, halte = [], []
        for m in r.get("members", []):
            if m["type"] == "way" and m.get("role", "") in ("", "forward", "backward") and m.get("geometry"):
                wege.append([xy(g["lat"], g["lon"]) for g in m["geometry"]])
            elif m["type"] == "node" and m.get("role", "").startswith("stop"):
                k = knoten.get(m["ref"], {})
                if "lat" in k:
                    halte.append((xy(k["lat"], k["lon"]), (k.get("tags", {}).get("name") or "").translate(str.maketrans("", "", '<>"'))))
        p = kette(wege)
        if not t.get("ref", "").isdigit() or len(p) < 2 or len(halte) < 2:  # ohne Sonderfahrten (Ebbelwei-Express)
            continue
        # Punkte unter 4 m Abstand auslassen (wie busroutes: grob genug für Fahrt und Karte)
        q = [p[0]]
        for a in p[1:]:
            if math.dist(a, q[-1]) >= 4:
                q.append(a)
        linien.append({"ref": t["ref"], "n": (t.get("to") or "")[:40], "p": q, "s": [h[0] for h in halte], "sn": [h[1] for h in halte]})
    linien.sort(key=lambda L: (int(L["ref"]) if L["ref"].isdigit() else 999, L["ref"], L["n"]))
    json.dump(linien, open("data/tramroutes.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print(len(linien), "Linien,", sum(len(L["s"]) for L in linien), "Halte")


if __name__ == "__main__":
    main()
