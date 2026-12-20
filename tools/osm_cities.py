"""City definitions shared by the OSM fetch and pack steps (tools/osm_fetch.py, tools/osm_pack.py).

bbox: (south, west, north, east) of the real city core that is downloaded and packed.
origin: the (lat, lon) that local metres are measured from, and mE / mN the metres per degree used to project.
NYC and SF use exactly the game's own projections (terrain-gen.js NY, world.sfGeo) so buildings land on the real
coastlines already in the game; the other cities are placed on the game's generated coast by js/osmcity.js.
sea: the real compass bearing (degrees clockwise from north) from the core toward open water, used to turn the
real city so its waterfront faces the game site's sea.
"""
import math

def _mE(lat):
    return 111320.0 * math.cos(math.radians(lat))

CITIES = {
    "nyc": dict(name="New York", bboxes=[(40.698, -74.022, 40.768, -73.955),   # Manhattan below ~60th St (+ LIC edge)
                                         (40.680, -74.000, 40.698, -73.975),   # Downtown Brooklyn, DUMBO, Brooklyn Heights
                                         (40.698, -74.048, 40.735, -74.022)],  # Jersey City / Hoboken waterfront
                origin=(40.7484, -73.9857), mE=84330.0, mN=111045.0, default_h=16.0),
    "sf": dict(name="San Francisco", bboxes=[(37.772, -122.427, 37.811, -122.386)],
               origin=(37.815, -122.44), mE=87942.19, mN=111000.0, default_h=12.0),  # = js/dem-sf.js RJ.DEM_SF
    "tokyo": dict(name="Tokyo", bboxes=[(35.652, -0.0 + 139.690, 35.697, 139.765)], origin=(35.6586, 139.7454), sea=125.0, default_h=10.0),
    "dubai": dict(name="Dubai", bboxes=[(25.180, 55.250, 25.232, 55.300)], origin=(25.1972, 55.2744), sea=315.0, default_h=14.0),
    "rio": dict(name="Rio de Janeiro", bboxes=[(-22.985, -43.200, -22.900, -43.165)], origin=(-22.9480, -43.1820), sea=150.0, default_h=12.0),
    "hk": dict(name="Hong Kong", bboxes=[(22.272, 114.148, 22.305, 114.190)], origin=(22.2830, 114.1590), sea=0.0, default_h=20.0),
    "chicago": dict(name="Chicago", bboxes=[(41.868, -87.645, 41.900, -87.612)], origin=(41.8789, -87.6359), sea=90.0, default_h=14.0),
    "tampa": dict(name="Tampa", bboxes=[(27.936, -82.470, 27.962, -82.447)], origin=(27.9506, -82.4572), sea=180.0, default_h=9.0),
}
for c in CITIES.values():
    if c.get("origin") and "mE" not in c:
        c["mE"] = _mE(c["origin"][0]); c["mN"] = 110950.0
