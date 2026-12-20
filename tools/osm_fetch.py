"""Download OpenStreetMap data for the Jet City cores from the Overpass API (cached, polite, few requests).

    python3 tools/osm_fetch.py [city ...]

Each city bbox is cut into cells of ~0.03 degrees; every cell is one Overpass request, cached as
tools/osm-cache/<city>_<n>.json (not committed). Re-running only fetches missing cells. Delete the cache to refresh.
Data (c) OpenStreetMap contributors, ODbL 1.0 — https://www.openstreetmap.org/copyright
"""
import json, os, sys, time, urllib.parse, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from osm_cities import CITIES

MIRRORS = ["https://overpass.openstreetmap.fr/api/interpreter", "https://overpass-api.de/api/interpreter",
           "https://overpass.openstreetmap.fr/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]
UA = "jetcity-osm-builder/1.0 (offline game asset build)"
CACHE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "osm-cache")
STEP = 0.03

QUERY = """[out:json][timeout:600][maxsize:1073741824];
(
  way["building"]({b});
  relation["building"]["type"="multipolygon"]({b});
  way["building:part"]({b});
  way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|pedestrian|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link)$"]({b});
  way["leisure"~"^(park|garden|pitch|playground|golf_course|stadium)$"]({b});
  way["landuse"~"^(grass|recreation_ground|cemetery|forest|village_green|meadow)$"]({b});
  way["natural"~"^(water|wood|scrub|beach|sand)$"]({b});
  way["place"="square"]({b});
  relation["leisure"="park"]({b});
);
out geom qt;"""

def cells(bb):
    s, w, n, e = bb
    la = s
    while la < n - 1e-9:
        lo = w
        while lo < e - 1e-9:
            yield (round(la, 5), round(lo, 5), round(min(n, la + STEP), 5), round(min(e, lo + STEP), 5))
            lo += STEP
        la += STEP

def fetch(q):
    last = None
    for attempt in range(8):
        url = MIRRORS[attempt % len(MIRRORS)]
        try:
            data = urllib.parse.urlencode({"data": q}).encode()
            req = urllib.request.Request(url, data=data, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=900) as r:
                body = r.read()
            j = json.loads(body)
            if "elements" not in j:
                raise ValueError("no elements")
            return j
        except Exception as ex:  # mirror busy / timeout: back off and try the next one
            last = ex
            print("   ", url.split("/")[2], "failed:", str(ex)[:120], flush=True)
            time.sleep(10 + attempt * 10)
    raise RuntimeError(last)

def main(ids):
    os.makedirs(CACHE, exist_ok=True)
    for cid in ids:
        k = 0
        for bb in CITIES[cid]["bboxes"]:
            for c in cells(bb):
                path = os.path.join(CACHE, "%s_%d.json" % (cid, k)); k += 1
                if os.path.exists(path):
                    continue
                t0 = time.time()
                j = fetch(QUERY.replace("{b}", "%f,%f,%f,%f" % c))
                j["bbox"] = c
                with open(path, "w") as f:
                    json.dump(j, f)
                print(cid, k - 1, c, len(j["elements"]), "elements", round(time.time() - t0), "s", flush=True)
                time.sleep(3)

if __name__ == "__main__":
    main(sys.argv[1:] or list(CITIES))
