"""Pack the cached OpenStreetMap downloads (tools/osm_fetch.py) into compact tiles for js/osmcity.js.

    python3 tools/osm_pack.py [city ...]

Output per city: assets/osm/<city>.bin (little-endian Int16 records) and assets/osm/<city>.json (tile index).
  * buildings: real footprints (outer rings, Douglas-Peucker simplified to 0.4 m, tiny ones dropped), with
    height / min_height / building:levels / roof:shape / building:material / building:colour. Where OSM has
    building:part volumes (setback tiers) the parts replace their outline. Missing heights are estimated from
    levels (3.2 m each) or from the building type and a per-city default.
  * streets (highway) as centre lines with a width class, split per tile; bridges and tunnels left out.
  * parks, grass, woods, water, squares and pitches as polygons.
Coordinates are metres east / north of the city origin, stored per 500 m tile relative to the tile centre in
decimetres (Int16). Record layouts are documented in js/osmcity.js.
Data (c) OpenStreetMap contributors, ODbL 1.0 — https://www.openstreetmap.org/copyright
"""
import json, math, os, re, struct, sys, time, glob
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from osm_cities import CITIES

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, "tools", "osm-cache")
OUT = os.path.join(ROOT, "assets", "osm")
TILE = 500.0
LEVEL = 3.2

ROOF = {"flat": 0, "gabled": 1, "hipped": 2, "half-hipped": 2, "pyramidal": 3, "dome": 4, "onion": 4, "skillion": 5, "round": 6, "gambrel": 1, "mansard": 2}
MAT = {"glass": 1, "brick": 2, "stone": 3, "limestone": 3, "sandstone": 3, "granite": 3, "marble": 3, "concrete": 4, "metal": 5,
       "steel": 5, "aluminium": 5, "plaster": 6, "wood": 6, "timber_framing": 6, "stucco": 6}
KIND = {"house": 1, "detached": 1, "terrace": 1, "semidetached_house": 1, "bungalow": 1, "residential": 2, "apartments": 2,
        "dormitory": 2, "commercial": 3, "office": 3, "retail": 3, "supermarket": 3, "industrial": 4, "warehouse": 4,
        "manufacture": 4, "church": 5, "cathedral": 5, "temple": 5, "mosque": 5, "shrine": 5, "chapel": 5, "civic": 5,
        "government": 5, "public": 5, "museum": 5, "train_station": 5, "garage": 6, "garages": 6, "shed": 6, "roof": 6,
        "carport": 6, "hut": 6, "kiosk": 6, "parking": 4, "school": 7, "university": 7, "college": 7, "hospital": 7, "hotel": 8}
KIND_H = {0: None, 1: 7.5, 2: 15.0, 3: 14.0, 4: 9.0, 5: 16.0, 6: 3.5, 7: 16.0, 8: 30.0}
ROAD = {"motorway": (1, 16), "trunk": (1, 14), "primary": (2, 13), "secondary": (3, 11), "tertiary": (4, 9), "unclassified": (5, 7),
        "residential": (5, 7), "living_street": (5, 6), "service": (6, 4.5), "pedestrian": (7, 7), "motorway_link": (1, 7),
        "trunk_link": (1, 7), "primary_link": (2, 7), "secondary_link": (3, 7), "tertiary_link": (4, 6)}
AREA = [("leisure", "park", 1), ("leisure", "garden", 1), ("leisure", "playground", 1), ("leisure", "golf_course", 1),
        ("landuse", "grass", 1), ("landuse", "recreation_ground", 1), ("landuse", "village_green", 1), ("landuse", "meadow", 1),
        ("landuse", "forest", 2), ("natural", "wood", 2), ("natural", "scrub", 2), ("natural", "water", 3),
        ("place", "square", 4), ("highway", "pedestrian", 4), ("leisure", "pitch", 5), ("leisure", "stadium", 5),
        ("natural", "beach", 6), ("natural", "sand", 6), ("landuse", "cemetery", 7)]
NUM = re.compile(r"-?\d+(?:[.,]\d+)?")

def num(v, feet_ok=True):
    if v is None:
        return None
    m = NUM.search(str(v))
    if not m:
        return None
    x = float(m.group(0).replace(",", "."))
    s = str(v)
    if feet_ok and ("ft" in s or "'" in s):
        x *= 0.3048
    return x

def colour(v):
    if not v:
        return 0
    v = v.strip().lower()
    names = {"white": "#f2f2ee", "grey": "#8a8a88", "gray": "#8a8a88", "black": "#2a2a2a", "red": "#9a3a2c", "brown": "#7a5236",
             "beige": "#d8c8a6", "yellow": "#d8c060", "tan": "#c8a878", "blue": "#4a6a8a", "green": "#5a7a5a", "orange": "#d07a3a",
             "silver": "#b8bcc0", "pink": "#d8a0a0", "lightgrey": "#c0c0be", "darkgrey": "#555555", "cream": "#ece2c6"}
    v = names.get(v, v)
    if not re.fullmatch(r"#[0-9a-f]{6}", v):
        if re.fullmatch(r"#[0-9a-f]{3}", v):
            v = "#" + "".join(ch * 2 for ch in v[1:])
        else:
            return 0
    r, g, b = int(v[1:3], 16), int(v[3:5], 16), int(v[5:7], 16)
    c = ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3)
    return c or 1

def dp(pts, tol):
    """Douglas-Peucker on an open polyline."""
    if len(pts) < 3:
        return pts
    keep = [False] * len(pts); keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        ax, ay = pts[a]; bx, by = pts[b]; dx, dy = bx - ax, by - ay; L = math.hypot(dx, dy) or 1e-9
        best, bi = -1, -1
        for i in range(a + 1, b):
            px, py = pts[i]
            d = abs((px - ax) * dy - (py - ay) * dx) / L
            if d > best:
                best, bi = d, i
        if best > tol:
            keep[bi] = True; stack.append((a, bi)); stack.append((bi, b))
    return [p for p, k in zip(pts, keep) if k]

def area(r):
    s = 0.0
    for i in range(len(r)):
        x0, y0 = r[i]; x1, y1 = r[(i + 1) % len(r)]
        s += x0 * y1 - x1 * y0
    return s / 2

def simplify_ring(r, tol):
    if len(r) > 1 and r[0] == r[-1]:
        r = r[:-1]
    # dedupe
    out = []
    for p in r:
        if not out or math.hypot(p[0] - out[-1][0], p[1] - out[-1][1]) > 0.05:
            out.append(p)
    if len(out) > 1 and math.hypot(out[0][0] - out[-1][0], out[0][1] - out[-1][1]) < 0.05:
        out.pop()
    if len(out) < 3:
        return None
    # split at the vertex farthest from vertex 0 so DP has two open chains
    far = max(range(len(out)), key=lambda i: (out[i][0] - out[0][0]) ** 2 + (out[i][1] - out[0][1]) ** 2)
    a = dp(out[:far + 1], tol); b = dp(out[far:] + [out[0]], tol)
    s = a[:-1] + b[:-1]
    if len(s) < 3:
        return None
    if area(s) < 0:
        s.reverse()
    return s

def inside(pt, r):
    x, y = pt; c = False
    for i in range(len(r)):
        x0, y0 = r[i]; x1, y1 = r[i - 1]
        if (y0 > y) != (y1 > y) and x < (x1 - x0) * (y - y0) / (y1 - y0) + x0:
            c = not c
    return c

def centroid(r):
    a = area(r)
    if abs(a) < 1e-6:
        return (sum(p[0] for p in r) / len(r), sum(p[1] for p in r) / len(r))
    cx = cy = 0.0
    for i in range(len(r)):
        x0, y0 = r[i]; x1, y1 = r[(i + 1) % len(r)]
        k = x0 * y1 - x1 * y0
        cx += (x0 + x1) * k; cy += (y0 + y1) * k
    return (cx / (6 * a), cy / (6 * a))

def join_rings(ways):
    """Join open member ways into closed rings."""
    ways = [list(w) for w in ways if len(w) >= 2]
    rings = []
    while ways:
        cur = ways.pop()
        changed = True
        while cur[0] != cur[-1] and changed:
            changed = False
            for i, w in enumerate(ways):
                if w[0] == cur[-1]:
                    cur += w[1:]
                elif w[-1] == cur[-1]:
                    cur += w[::-1][1:]
                elif w[-1] == cur[0]:
                    cur = w[:-1] + cur
                elif w[0] == cur[0]:
                    cur = w[::-1][:-1] + cur
                else:
                    continue
                ways.pop(i); changed = True
                break
        if cur[0] == cur[-1] and len(cur) >= 4:
            rings.append(cur)
    return rings

def main(ids):
    os.makedirs(OUT, exist_ok=True)
    summary = {}
    for cid in ids:
        C = CITIES[cid]
        lat0, lon0 = C["origin"]; mE, mN = C["mE"], C["mN"]
        P = lambda g: (round((g["lon"] - lon0) * mE, 2), round((g["lat"] - lat0) * mN, 2))
        seen = set(); els = []
        files = sorted(glob.glob(os.path.join(CACHE, cid + "_*.json")))
        if not files:
            print("no cache for", cid); continue
        stamp = None
        for fn in files:
            j = json.load(open(fn))
            stamp = stamp or (j.get("osm3s") or {}).get("timestamp_osm_base")
            for e in j["elements"]:
                k = (e["type"], e["id"])
                if k in seen:
                    continue
                seen.add(k); els.append(e)
        blds, parts, roads, areas = [], [], [], []
        for e in els:
            t = e.get("tags", {})
            rings = []
            if e["type"] == "way" and "geometry" in e:
                g = [P(p) for p in e["geometry"]]
                if len(g) >= 4 and g[0] == g[-1]:
                    rings = [g]
                line = g
            elif e["type"] == "relation":
                outers = [[P(p) for p in m["geometry"]] for m in e.get("members", []) if m.get("role") in ("outer", "") and m.get("geometry")]
                rings = join_rings(outers); line = None
            else:
                continue
            b = t.get("building"); bp = t.get("building:part")
            UNBUILT = ("no", "construction", "proposed", "demolished", "razed", "destroyed", "planned")
            if b in UNBUILT or bp in UNBUILT or "proposed" in t or "construction" in t and (b or bp) in ("yes", None):
                if (b and b not in UNBUILT) or (bp and bp not in UNBUILT):
                    pass  # built, merely tagged with what it was built as
                else:
                    continue
            if (b and b != "no") or (bp and bp != "no"):
                if t.get("location") == "underground" or (num(t.get("layer")) or 0) < 0:
                    continue
                for r in rings:
                    rr = simplify_ring(r, 0.4)
                    if not rr:
                        continue
                    a = area(rr)
                    if a < (6 if bp and not b else 18):
                        continue
                    if len(rr) > 120:
                        rr = simplify_ring(rr + [rr[0]], 1.5) or rr
                    rec = dict(r=rr, a=a, t=t, part=bool(bp and bp != "no" and not (b and b != "no")))
                    (parts if rec["part"] else blds).append(rec)
                continue
            if e["type"] == "way" and t.get("highway") in ROAD and t.get("area") != "yes":
                if t.get("bridge") not in (None, "no") or t.get("tunnel") not in (None, "no") or (num(t.get("layer")) or 0) != 0:
                    continue
                cls, w = ROAD[t["highway"]]
                lanes = num(t.get("lanes"), False)
                wd = num(t.get("width"), True)
                if wd and 2 < wd < 40:
                    w = wd
                elif lanes and cls <= 5:
                    w = max(w, min(lanes * 3.3 + 1, 30))
                if t.get("oneway") == "yes" and not lanes and cls >= 4:
                    w *= 0.8
                ln = dp(line, 0.6)
                if len(ln) >= 2:
                    roads.append((cls, w, ln))
                continue
            for k, v, ty in AREA:
                if t.get(k) == v:
                    if k == "highway" and t.get("area") != "yes":
                        break
                    for r in rings:
                        rr = simplify_ring(r, 0.8)
                        if rr and area(rr) > 60:
                            areas.append((ty, rr))
                    break
        # parts replace their outline where they cover most of it
        pc = [(centroid(p["r"]), p) for p in parts]
        grid = {}
        for i, (c, p) in enumerate(pc):
            grid.setdefault((int(c[0] // 50), int(c[1] // 50)), []).append(i)
        dropped = 0
        out_b = []
        for b in blds:
            r = b["r"]; xs = [p[0] for p in r]; ys = [p[1] for p in r]
            cov = 0.0; mine = []
            for gi in range(int(min(xs) // 50), int(max(xs) // 50) + 1):
                for gj in range(int(min(ys) // 50), int(max(ys) // 50) + 1):
                    for i in grid.get((gi, gj), []):
                        c, p = pc[i]
                        if inside(c, r):
                            cov += p["a"]; mine.append(p)
            b["hasparts"] = cov > 0.4 * b["a"]
            if b["hasparts"]:
                dropped += 1
                for p in mine:  # parts inherit the outline's look where they have none of their own
                    for k in ("building:material", "building:colour", "building"):
                        if k in b["t"] and k not in p["t"]:
                            p["t"] = dict(p["t"]); p["t"][k] = b["t"][k]
            else:
                out_b.append(b)
        allb = out_b + parts
        # heights
        est = 0
        recs = []
        for b in allb:
            t = b["t"]
            kind = KIND.get(t.get("building") or t.get("building:part") or "", 0)
            h = num(t.get("height")) or num(t.get("building:height")) or num(t.get("est_height"))
            lv = num(t.get("building:levels"), False)
            mh = num(t.get("min_height")) or 0.0
            mlv = num(t.get("building:min_level"), False)
            if not mh and mlv:
                mh = mlv * LEVEL
            rh = num(t.get("roof:height")) or 0.0
            rlv = num(t.get("roof:levels"), False) or 0
            e = False
            if not h:
                if lv:
                    h = lv * LEVEL + (rh or rlv * LEVEL * 0.8) + (1.0 if lv > 2 else 0.5)
                else:
                    e = True; est += 1
                    base = KIND_H.get(kind) or C["default_h"]
                    if b["part"]:
                        base = C["default_h"]
                    # bigger footprints in the cores are usually taller; a deterministic wobble per building
                    wob = ((hash((round(b["r"][0][0]), round(b["r"][0][1]))) % 1000) / 1000.0)
                    h = base * (0.8 + 0.5 * wob)
                    if kind in (0, 2, 3) and b["a"] > 900:
                        h *= 1.25
            h = max(2.5, min(h, 900.0))
            mh = max(0.0, mh)  # negative min levels are basements
            if mh >= h - 0.5:
                mh = 0.0 if not b["part"] else h - 1.0
            if rh > 0.35 * (h - mh):  # roof heights over a third of the volume are tagging slips (or in feet)
                rh = 0.35 * (h - mh)
            xs = [p[0] for p in b["r"]]; ys = [p[1] for p in b["r"]]
            ext = max(max(xs) - min(xs), max(ys) - min(ys))
            if ext > 600 or b["a"] < ext * 1.5:  # slivers from badly joined multipolygon rings
                continue
            levels = int(lv) if lv else 0
            roof = ROOF.get(t.get("roof:shape", ""), 0)
            if roof and not rh:
                rh = min(6.0, 0.35 * math.sqrt(b["a"])) if roof != 4 else min(20.0, 0.5 * math.sqrt(b["a"]))
            mat = MAT.get(t.get("building:material") or t.get("building:facade:material") or "", 0)
            col = colour(t.get("building:colour") or t.get("colour"))
            rcol = colour(t.get("roof:colour"))
            name = t.get("name") or ""
            recs.append(dict(r=b["r"], h=h, mh=mh, roof=roof, rh=rh, mat=mat, kind=kind, col=col, rcol=rcol, lv=levels, part=b["part"], est=e, name=name))
        # tiles
        tiles = {}
        def T(x, y):
            return (int(math.floor(x / TILE)), int(math.floor(y / TILE)))
        for b in recs:
            c = centroid(b["r"]); tiles.setdefault(T(*c), {"b": [], "r": [], "a": []})["b"].append(b)
        for cls, w, ln in roads:
            # split the line into runs per tile (by segment midpoint)
            run = [ln[0]]; cur = None
            for i in range(1, len(ln)):
                mx, my = (ln[i - 1][0] + ln[i][0]) / 2, (ln[i - 1][1] + ln[i][1]) / 2
                k = T(mx, my)
                if cur is None:
                    cur = k
                if k != cur:
                    tiles.setdefault(cur, {"b": [], "r": [], "a": []})["r"].append((cls, w, run))
                    run = [ln[i - 1]]; cur = k
                run.append(ln[i])
            if len(run) >= 2:
                tiles.setdefault(cur, {"b": [], "r": [], "a": []})["r"].append((cls, w, run))
        for ty, r in areas:
            c = centroid(r); tiles.setdefault(T(*c), {"b": [], "r": [], "a": []})["a"].append((ty, r))
        buf = []
        index = {}
        nb = nr = na = 0; hmax_all = 0
        landmarks = []
        def q(v, o):
            x = int(round((v - o) * 10))
            return max(-32767, min(32767, x))
        for (i, j), d in sorted(tiles.items()):
            ox, oy = (i + 0.5) * TILE, (j + 0.5) * TILE
            ent = [len(buf), len(d["b"])]
            hmax = 0
            for b in sorted(d["b"], key=lambda b: (b["mh"], -b["h"])):
                n = len(b["r"])
                meta = b["roof"] | (b["mat"] << 3) | (b["kind"] << 6) | (int(b["part"]) << 10) | (int(b["lv"] > 0) << 11) | (int(b["est"]) << 12)
                lvrh = min(b["lv"], 255) | (min(int(round(b["rh"])), 127) << 8)
                buf += [n, int(round(b["h"] * 10)), int(round(b["mh"] * 10)), meta, b["col"], lvrh, b["rcol"]]
                for x, y in b["r"]:
                    buf += [q(x, ox), q(y, oy)]
                hmax = max(hmax, b["h"])
                if b["h"] > 200 and b["name"]:
                    c = centroid(b["r"]); landmarks.append([b["name"], round(c[0]), round(c[1]), round(b["h"])])
            ent += [len(buf), len(d["r"])]
            for cls, w, ln in d["r"]:
                buf += [len(ln), (int(round(w * 2)) << 4) | cls]
                for x, y in ln:
                    buf += [q(x, ox), q(y, oy)]
            ent += [len(buf), len(d["a"])]
            for ty, r in d["a"]:
                buf += [len(r), ty]
                for x, y in r:
                    buf += [q(x, ox), q(y, oy)]
            ent.append(int(math.ceil(hmax)))
            index["%d,%d" % (i, j)] = ent
            nb += len(d["b"]); nr += len(d["r"]); na += len(d["a"]); hmax_all = max(hmax_all, hmax)
        data = struct.pack("<%dH" % len(buf), *[v & 0xFFFF for v in buf])
        with open(os.path.join(OUT, cid + ".bin"), "wb") as f:
            f.write(data)
        bb = C["bboxes"]
        meta = dict(v=1, city=cid, name=C["name"], source="OpenStreetMap", license="ODbL 1.0", attribution="Map data (c) OpenStreetMap contributors",
                    osm_timestamp=stamp, packed=time.strftime("%Y-%m-%d"), origin=[lat0, lon0], mE=mE, mN=mN, sea=C.get("sea"), tile=TILE,
                    bboxes=bb, buildings=nb, roads=nr, areas=na, words=len(buf), hmax=round(hmax_all), tallest=sorted(landmarks, key=lambda x: -x[3])[:40], tiles=index)
        with open(os.path.join(OUT, cid + ".json"), "w") as f:
            json.dump(meta, f, separators=(",", ":"))
        km2 = sum((n - s) * mN * (e - w) * mE for s, w, n, e in bb) / 1e6
        summary[cid] = dict(buildings=nb, parts_used=len(parts), outlines_replaced=dropped, estimated_h=est, roads=nr, areas=na, km2=round(km2, 1), MB=round(len(data) / 1e6, 2))
        print(cid, summary[cid], flush=True)
    return summary

if __name__ == "__main__":
    main(sys.argv[1:] or list(CITIES))
