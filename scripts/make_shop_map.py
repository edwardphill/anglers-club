#!/usr/bin/env python3
"""Draws the land under the shops and guides map and the three trout stocking maps: data/map-base.json, which npm run build
puts in public/drawn-map.js. State lines, rivers and lakes are Natural Earth 1:10m (public domain); the mountains are drawn.
    pip install shapely
    python3 scripts/make_shop_map.py <folder with ne_10m_*.geojson>
Needs admin_1_states_provinces, lakes, lakes_north_america, rivers_lake_centerlines and rivers_north_america."""
import json, math, os, random, sys
from collections import defaultdict
import numpy as np, shapely
from shapely.geometry import Point, box, shape
from shapely.ops import linemerge, unary_union
NE = sys.argv[1]; ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
LON0, LAT0, KX, K = -88.0, 37.6, 100 * math.cos(math.radians(35.6)), 100   # src/drawn-map.js reads these back
FRAME = box(-92.2, 31.6, -78.2, 39.4)
xy = lambda x, y: ((x - LON0) * KX, (LAT0 - y) * K)
def hand(c):   # project, then lean every line the same slight, slow way, so nothing is ruler-straight and borders still meet
    x, y = (c[:, 0] - LON0) * KX, (LAT0 - c[:, 1]) * K
    return np.column_stack([x + .55 * np.sin(y * .19 + x * .05) + .3 * np.sin(y * .47 + 1.3), y + .55 * np.sin(x * .17 + y * .04) + .32 * np.sin(x * .41 + 2.1)])
def load(n): return [f for f in json.load(open(os.path.join(NE, n + ".geojson"), encoding="utf-8"))["features"] if f["geometry"]]
def geo(f, clip=FRAME): g = shape(f["geometry"]); return (g if g.is_valid else g.buffer(0)).intersection(clip)
parts = lambda g: [] if g.is_empty else [g] if not hasattr(g, "geoms") else [p for q in g.geoms for p in parts(q)]
def P(g, eps): return shapely.transform(shapely.segmentize(g, .06), hand).simplify(eps)
def soften(pts, closed):   # one round of corner cutting: lines look drawn, not plotted
    out = [] if closed else [pts[0]]
    for (ax, ay), (bx, by) in zip(pts, pts[1:]): out += [(ax * .75 + bx * .25, ay * .75 + by * .25), (ax * .25 + bx * .75, ay * .25 + by * .75)]
    return out if closed else out + [pts[-1]]
def d(pts, closed=False):
    pts = [(round(x * 10), round(y * 10)) for x, y in soften([p[:2] for p in pts], closed)]; o = [f"M{pts[0][0] / 10:g},{pts[0][1] / 10:g}l"]; run = []
    for (ax, ay), (bx, by) in zip(pts, pts[1:]):
        if (ax, ay) != (bx, by): run.append(f"{(bx - ax) / 10:g},{(by - ay) / 10:g}")
    return o[0] + " ".join(run) + ("z" if closed else "")
def area(g): return "".join(d(r.coords, True) for p in parts(g) if p.geom_type == "Polygon" for r in [p.exterior, *p.interiors] if len(r.coords) > 3)

states = {f["properties"]["postal"]: geo(f) for f in load("ne_10m_admin_1_states_provinces") if f["properties"]["iso_a2"] == "US"}
states = {k: g for k, g in states.items() if not g.is_empty}
HOME = ("TN", "NC", "GA"); ours = unary_union([states[k] for k in HOME]).buffer(.04)
home = {k: area(P(states[k], .35)) for k in HOME}; others = "".join(area(P(g, .6)) for k, g in states.items() if k not in HOME)
lakes = "".join(area(P(g, .2)) for g in (geo(f, ours.buffer(.1)) for n in ("ne_10m_lakes", "ne_10m_lakes_north_america") for f in load(n)) if not g.is_empty and g.area > .0009)

# Rivers: the big ones run on past the state lines; the rest stop near them, which keeps the neighbours quiet.
BIG = {"Tennessee", "Cumberland", "Chattahoochee", "Savannah", "Holston", "French Broad", "Clinch", "Mississippi"}
LABEL = ["Caney Fork", "Clinch", "Hiwassee", "Holston", "French Broad", "Chattahoochee", "Nolichucky", "Elk", "Duck", "Tennessee", "Cumberland", "Pigeon", "Chattooga", "Etowah", "Catawba", "Powell", "Obed", "Broad", "Yadkin", "New", "Coosawattee", "Mississippi"]
rivers = defaultdict(list)
for n in ("ne_10m_rivers_lake_centerlines", "ne_10m_rivers_north_america"):
    for f in load(n):
        name = " ".join((f["properties"].get("name") or "").split()); rivers[name] += [p for p in parts(geo(f, FRAME if name in BIG else ours)) if p.geom_type == "LineString"]
big = small = ""; names, wet = [], []
for name, ls in rivers.items():
    if not ls: continue
    m = linemerge(ls) if len(ls) > 1 else ls[0]
    for l in parts(m):
        q = P(l, .35)
        if q.length < 6: continue
        wet.append(q)
        if name in BIG: big += d(q.coords)
        else: small += d(q.coords)
    if name not in LABEL: continue
    best = None; view = shapely.transform(ours, hand).buffer(-6)   # named along its straightest reach inside the three states
    for l in parts(m):
        q = P(l, 1.2); L = len(name) * 3.4 + 4
        for i in range(int(max(0, q.length - L) // 3) + 1):
            a, b, c = (q.interpolate(i * 3 + t * L) for t in (0, 1, .5))
            if not (view.contains(a) and view.contains(b)): continue
            dx, dy = b.x - a.x, b.y - a.y; s = math.hypot(dx, dy) / L; ang = math.degrees(math.atan2(dy, dx)); ang += -180 if ang > 90 else 180 if ang < -90 else 0
            score = s - abs(ang) / 300
            if not best or score > best[0]: best = (score, round(c.x, 1), round(c.y, 1), round(ang))
    if best: names.append([name, *best[1:]])
names.sort(key=lambda r: LABEL.index(r[0])); wet = unary_union(wet)

# Mountains: peaks along the real ranges, tallest where the country is highest. They keep off the rivers and each other, and are
# drawn north to south so a near one stands in front of a far one. Low rounded ones are the Cumberland Plateau.
random.seed(11)
RANGES = [((-84.15, 35.42), (-82.95, 35.8), 26, 1.0), ((-83.95, 35.2), (-83.0, 35.5), 16, .8), ((-82.75, 36.02), (-81.7, 36.42), 18, .85), ((-82.45, 35.68), (-81.95, 36.02), 10, 1.05), ((-83.05, 35.22), (-82.45, 35.5), 11, .85),
          ((-84.75, 34.72), (-83.75, 34.8), 14, .75), ((-83.95, 34.92), (-83.3, 35.05), 9, .8), ((-81.75, 36.12), (-81.2, 36.55), 8, .7), ((-85.4, 35.25), (-84.4, 36.5), 20, .5), ((-85.75, 34.7), (-85.35, 35.2), 6, .45)]
spots = []
for (ax, ay), (bx, by), n, s in RANGES:
    for i in range(n * 6):
        t = random.random(); x, y = xy(ax + (bx - ax) * t + random.gauss(0, .06), ay + (by - ay) * t + random.gauss(0, .06)); h = s * random.uniform(6.2, 9.4); w = h * random.uniform(.8, 1.0)
        if wet.distance(Point(x, y)) < w * .8 or any(abs(x - a) < (w + c) * .95 and abs(y - b) < 5.4 for a, b, _, c, _ in spots): continue
        spots.append((x, y, h, w, s))
        if sum(1 for q in spots if q[4] == s) > n * .95: break
peaks = []
for x, y, h, w, s in sorted(spots, key=lambda q: q[1]):
    f = lambda *p: " ".join(f"{v:.1f}" for v in p)
    if s < .6: peaks.append([f"M{f(x - w, y)}Q{f(x - w * .3, y - h * 1.05)} {f(x + w * .1, y - h * .8)}Q{f(x + w * .6, y - h * .5)} {f(x + w, y)}", f"M{f(x + w * .25, y - h * .55)}L{f(x + w * .4, y - h * .12)}"]); continue
    peaks.append([f"M{f(x - w, y)}Q{f(x - w * .45, y - h * .5)} {f(x - w * .08, y - h)}L{f(x + w * .12, y - h * .78)}Q{f(x + w * .4, y - h * .55)} {f(x + w, y)}",
                  "".join(f"M{f(x + w * (a + .02), y - h * b)}L{f(x + w * (a + .16), y - h * c)}" for a, b, c in ((-.02, .78, .34), (.2, .58, .2), (.42, .38, .1)))])
T1 = {"Memphis": (-90.049, 35.149), "Nashville": (-86.781, 36.162), "Chattanooga": (-85.309, 35.046), "Knoxville": (-83.921, 35.961), "Asheville": (-82.551, 35.595), "Bristol": (-82.19, 36.6), "Boone": (-81.675, 36.217), "Atlanta": (-84.39, 33.75), "Jackson": (-88.814, 35.615), "Cookeville": (-85.5, 36.163), "Charlotte": (-80.843, 35.227)}
T2 = {"Clarksville": (-87.36, 36.53), "Murfreesboro": (-86.39, 35.846), "Johnson City": (-82.353, 36.313), "Gatlinburg": (-83.51, 35.71), "Bryson City": (-83.447, 35.431), "Murphy": (-84.035, 35.087), "Brevard": (-82.734, 35.233), "Morganton": (-81.685, 35.745), "Mount Airy": (-80.607, 36.499), "Winston-Salem": (-80.244, 36.1), "Gainesville": (-83.824, 34.297), "Blue Ridge": (-84.32, 34.86), "Helen": (-83.73, 34.7), "Clayton": (-83.401, 34.878), "Ellijay": (-84.482, 34.695), "Cleveland": (-84.877, 35.16), "Crossville": (-85.027, 35.949), "Columbia": (-87.035, 35.615), "Tullahoma": (-86.209, 35.362), "Rome": (-85.165, 34.257)}
# The small towns, named only once the map is zoomed well in; where they sit comes from data/towns.json.
T3 = {
    "TN": "Tellico Plains,Madisonville,Etowah,Athens,Sweetwater,Ducktown,Benton,Townsend,Maryville,Erwin,Elizabethton,Mountain City,Roan Mountain,Newport,Greeneville,Rogersville,Kingsport,Morristown,Sevierville,Lenoir City,Coker Creek,Reliance,Oneida,Jamestown,Livingston,Celina,Smithville,McMinnville,Sparta,Spencer,Pikeville,Dunlap,South Pittsburg,Tracy City,Winchester,Fayetteville,Lynchburg,Shelbyville,Pulaski,Waynesboro,Lawrenceburg,Dickson,Waverly,Savannah,Paris,Dyersburg,Covington,Union City,Norris,Tazewell,Dayton,Gainesboro,Lafayette,Hartford,Cosby,Carthage,Lebanon,Franklin,Wartburg",
    "NC": "Robbinsville,Andrews,Franklin,Hayesville,Sylva,Cherokee,Waynesville,Hendersonville,Saluda,Hot Springs,Marshall,Burnsville,Spruce Pine,Bakersville,Marion,Lenoir,West Jefferson,Sparta,Elkin,Dobson,Wilkesboro,Banner Elk,Highlands,Old Fort",
    "GA": "Blairsville,Hiawassee,Dahlonega,Cleveland,Chatsworth,Suches,Jasper,Toccoa,Summerville,Calhoun,Dalton,Dawsonville",
}
STATE = {"Asheville": "NC", "Boone": "NC", "Charlotte": "NC", "Atlanta": "GA", "Bryson City": "NC", "Murphy": "NC", "Brevard": "NC", "Morganton": "NC", "Mount Airy": "NC", "Winston-Salem": "NC", "Gainesville": "GA", "Blue Ridge": "GA", "Helen": "GA", "Clayton": "GA", "Ellijay": "GA", "Rome": "GA"}   # the rest of T1 and T2 are in Tennessee
TOWN_AT = json.load(open(os.path.join(ROOT, "data/towns.json")))
towns = [[n, *(round(v, 1) for v in xy(*p)), r, STATE.get(n, "TN")] for r, T in ((1, T1), (2, T2)) for n, p in T.items()]
towns += [[n, *(round(v, 1) for v in xy(*TOWN_AT[s][n.lower()][::-1])), 3, s] for s, ns in T3.items() for n in ns.split(",")]
text = {"Tennessee": (-86.6, 35.62), "North Carolina": (-80.6, 35.62), "Georgia": (-83.6, 33.95), "Kentucky": (-85.6, 37.05), "Virginia": (-80.6, 36.95), "Alabama": (-86.7, 34.4), "South Carolina": (-81.7, 34.6), "Mississippi": (-89.4, 34.4), "Arkansas": (-91.2, 35.5)}
out = dict(lon0=LON0, lat0=LAT0, kx=round(KX, 4), k=K, others=others, home=home, lakes=lakes, big=big, small=small, peaks=peaks, rivers=names, towns=towns, states=[[n, *(round(v, 1) for v in xy(*p))] for n, p in text.items()])
s = json.dumps(out, separators=(",", ":")); open(os.path.join(ROOT, "data/map-base.json"), "w").write(s + "\n")
print(len(s) // 1024, "KB", {k: len(v) // 1024 for k, v in out.items() if isinstance(v, str)}, len(peaks), "peaks", [n[0] for n in names])
