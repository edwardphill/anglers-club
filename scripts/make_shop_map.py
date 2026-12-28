#!/usr/bin/env python3
"""Draws the base of the shops and guides map: data/shop-map.json, inlined by lib/outfitters.js. State lines, rivers and
lakes are Natural Earth 1:10m (public domain); the mountains are little hand-placed peaks. Pins are added in the browser.
    pip install shapely
    python3 scripts/make_shop_map.py <folder with ne_10m_*.geojson>
Needs admin_1_states_provinces, lakes, lakes_north_america, rivers_lake_centerlines and rivers_north_america."""
import json, math, os, random, sys
from collections import defaultdict
from shapely.geometry import box, shape
from shapely.ops import linemerge, transform, unary_union
NE = sys.argv[1]; ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
LON0, LAT0, KX, K = -88.0, 37.6, 100 * math.cos(math.radians(35.6)), 100   # the page uses the same four numbers
xy = lambda x, y, z=None: ((x - LON0) * KX, (LAT0 - y) * K)
FRAME = box(-90.5, 32.4, -78.6, 38.8)
def load(n): return [f for f in json.load(open(os.path.join(NE, n + ".geojson"), encoding="utf-8"))["features"] if f["geometry"]]
def geo(f): g = shape(f["geometry"]); return (g if g.is_valid else g.buffer(0)).intersection(FRAME)
parts = lambda g: [] if g.is_empty else [g] if not hasattr(g, "geoms") else [p for q in g.geoms for p in parts(q)]
def soften(pts, closed):   # one round of corner cutting: lines look drawn, not plotted
    out = [] if closed else [pts[0]]
    n = len(pts)
    for i in range(n - 1):
        (ax, ay), (bx, by) = pts[i][:2], pts[i + 1][:2]; out += [(ax * .75 + bx * .25, ay * .75 + by * .25), (ax * .25 + bx * .75, ay * .25 + by * .75)]
    return out if closed else out + [pts[-1]]
def d(pts, closed=False): return "M" + "L".join(f"{x:.1f},{y:.1f}" for x, y in soften([p[:2] for p in pts], closed)) + ("Z" if closed else "")
def area(g, eps): return "".join(d(r.coords, True) for p in parts(g) if p.geom_type == "Polygon" for r in [p.exterior, *p.interiors])
P = lambda g, eps: transform(xy, g).simplify(eps)

states = {f["properties"]["postal"]: geo(f) for f in load("ne_10m_admin_1_states_provinces") if f["properties"]["iso_a2"] == "US"}
states = {k: g for k, g in states.items() if not g.is_empty}
home = {k: area(P(states[k], .5), .5) for k in ("TN", "NC", "GA")}
others = "".join(area(P(g, .7), .7) for k, g in states.items() if k not in home)
lakes = "".join(area(P(g, .25), .25) for g in (geo(f) for n in ("ne_10m_lakes", "ne_10m_lakes_north_america") for f in load(n)) if not g.is_empty and g.area > .0006)

rivers = defaultdict(list)
for n in ("ne_10m_rivers_lake_centerlines", "ne_10m_rivers_north_america"):
    for f in load(n):
        g = geo(f); name = " ".join((f["properties"].get("name") or "").split())
        rivers[name] += [p for p in parts(g) if p.geom_type == "LineString"]
BIG = {"Tennessee", "Cumberland", "Chattahoochee", "Savannah", "Holston", "French Broad", "Clinch"}
big, small, names = "", "", []
LABEL = {"Clinch", "Holston", "French Broad", "Hiwassee", "Tennessee", "Caney Fork", "Duck", "Elk", "Nolichucky", "Chattahoochee", "Cumberland", "Catawba", "Pigeon", "Powell", "Chattooga", "Etowah", "Broad", "Obed"}
for name, ls in rivers.items():
    if not ls: continue
    m = linemerge(ls) if len(ls) > 1 else ls[0]
    for l in parts(m):
        q = P(l, .45)
        if q.length < 6: continue
        if name in BIG: big += d(q.coords)
        else: small += d(q.coords)
    if name in LABEL:   # name each river along its straightest reach inside the map
        best = None
        view = box(*xy(-87.2, 36.7), *xy(-81.4, 34.3)); view = box(min(view.bounds[0], view.bounds[2]), view.bounds[1], view.bounds[2], view.bounds[3])
        for l in parts(m):
            q = P(l, 1.2); L = len(name) * 3.4 + 4
            for i in range(int(max(0, q.length - L) // 3) + 1):
                a, b, c = q.interpolate(i * 3), q.interpolate(i * 3 + L), q.interpolate(i * 3 + L / 2)
                if not (view.contains(a) and view.contains(b)): continue
                dx, dy = b.x - a.x, b.y - a.y; s = math.hypot(dx, dy) / L; ang = math.degrees(math.atan2(dy, dx)); ang = ang - 180 if ang > 90 else ang + 180 if ang < -90 else ang
                score = s - abs(ang) / 300
                if not best or score > best[0]: best = (score, round(c.x, 1), round(c.y, 1), round(ang))
        if best: names.append([name, *best[1:]])

# Mountains: rows of small peaks along the real ranges, larger where the country is higher.
random.seed(7)
RANGES = [((-84.15, 35.42), (-82.95, 35.78), 15, 1.0), ((-83.95, 35.28), (-83.1, 35.55), 9, .8), ((-82.75, 36.05), (-81.75, 36.42), 11, .9), ((-82.4, 35.72), (-81.95, 36.0), 6, 1.0), ((-83.05, 35.25), (-82.45, 35.5), 7, .85),
          ((-84.7, 34.75), (-83.75, 34.78), 9, .75), ((-83.9, 34.95), (-83.3, 35.05), 6, .8), ((-81.75, 36.15), (-81.35, 36.55), 5, .7), ((-85.35, 35.3), (-84.45, 36.4), 12, .5), ((-85.7, 34.75), (-85.35, 35.2), 5, .45)]
peaks, shade = "", ""
for (ax, ay), (bx, by), n, s in RANGES:
    for i in range(n):
        t = (i + .5) / n; x, y = xy(ax + (bx - ax) * t + random.uniform(-.05, .05), ay + (by - ay) * t + random.uniform(-.06, .06)); h = s * random.uniform(5.2, 8); w = h * random.uniform(.75, .95)
        peaks += f"M{x - w:.1f},{y:.1f}Q{x - w * .4:.1f},{y - h * .55:.1f} {x:.1f},{y - h:.1f}Q{x + w * .35:.1f},{y - h * .5:.1f} {x + w:.1f},{y:.1f}"
        shade += f"M{x + w * .08:.1f},{y - h * .8:.1f}L{x + w * .2:.1f},{y - h * .1:.1f}M{x + w * .36:.1f},{y - h * .5:.1f}L{x + w * .5:.1f},{y - h * .06:.1f}"
towns = [["Nashville", -86.78, 36.16, 1], ["Chattanooga", -85.31, 35.05, 1], ["Knoxville", -83.92, 35.96, 1], ["Asheville", -82.55, 35.6, 1], ["Bristol", -82.19, 36.6, 1], ["Boone", -81.67, 36.22, 1], ["Atlanta", -84.39, 33.75, 1], ["Blue Ridge", -84.32, 34.86, 2], ["Helen", -83.73, 34.7, 2], ["Bryson City", -83.45, 35.43, 2], ["Gatlinburg", -83.51, 35.71, 2], ["Brevard", -82.73, 35.23, 2], ["Johnson City", -82.35, 36.31, 2], ["Cookeville", -85.5, 36.16, 2], ["Cleveland", -84.88, 35.16, 2]]
out = dict(lon0=LON0, lat0=LAT0, kx=round(KX, 4), k=K, others=others, home=home, lakes=lakes, big=big, small=small, peaks=peaks, shade=shade, rivers=names,
           towns=[[n, *(round(v, 1) for v in xy(x, y)), r] for n, x, y, r in towns], states=[[n, *(round(v, 1) for v in xy(x, y))] for n, x, y in (("Tennessee", -86.2, 35.62), ("North Carolina", -81.0, 35.5), ("Georgia", -83.9, 33.95), ("Kentucky", -85.2, 37.05), ("Virginia", -81.2, 36.95), ("Alabama", -86.6, 34.3), ("South Carolina", -81.6, 34.55))])
FIRST = ["Caney Fork", "Clinch", "Hiwassee", "Holston", "French Broad", "Chattahoochee", "Nolichucky", "Elk", "Duck"]   # named first when space is short
names.sort(key=lambda r: FIRST.index(r[0]) if r[0] in FIRST else 99)
s = json.dumps(out, separators=(",", ":")); open(os.path.join(ROOT, "data/shop-map.json"), "w").write(s + "\n"); print(len(s) // 1024, "KB", {k: len(v) // 1024 for k, v in out.items() if isinstance(v, str)}, names)
