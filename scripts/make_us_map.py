#!/usr/bin/env python3
"""Draws the country under the US Cast Map (data/us-map.json, which npm run build puts in public/us-map.js) and lists the rivers
someone can pick on it (data/us-waters.json, read by lib/us-waters.js).
    pip install shapely
    python3 -I scripts/make_us_map.py <folder> <DomesticNames_National.txt>
<folder> holds Natural Earth 1:10m (public domain): ne_10m_admin_1_states_provinces_lakes, rivers_lake_centerlines, rivers_north_america
and lakes, as .geojson. The names file is the US Geological Survey's Geographic Names (public domain):
https://prd-tnm.s3.amazonaws.com/StagedProducts/GeographicNames/DomesticNames/DomesticNames_National_Text.zip
A unit is 4.6 km; the lower 48 are about 1000 across. usXY() in lib/us-proj.js is the same projection as xy() here."""
import csv, json, math, os, random, re, sys
from collections import defaultdict
import numpy as np, shapely
from shapely.geometry import Point, box, shape
from shapely.ops import linemerge, unary_union
from shapely.prepared import prep
NE, GN = sys.argv[1:3]; ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
rad = np.radians
# Albers equal-area: [first parallel, second, middle latitude, middle longitude, scale, x, y]. Alaska (drawn small) and Hawaii sit below the Southwest.
FRAMES = {"": (29.5, 45.5, 37.5, -96, 1385, 520, 335), "AK": (55, 65, 62, -153, 400, 128, 585), "HI": (19, 22, 20.6, -157.4, 1385, 305, 605)}
def xy(lon, lat, st=""):
    p1, p2, p0, l0, k, X, Y = FRAMES.get(st, FRAMES[""]); n = (np.sin(rad(p1)) + np.sin(rad(p2))) / 2; c = np.cos(rad(p1)) ** 2 + 2 * n * np.sin(rad(p1))
    r = lambda p: np.sqrt(c - 2 * n * np.sin(rad(p))) / n; dl = (np.asarray(lon) - l0 + 540) % 360 - 180; t = n * rad(dl)
    return X + k * r(np.asarray(lat)) * np.sin(t), Y - k * (r(p0) - r(np.asarray(lat)) * np.cos(t))
def load(n): return [f for f in json.load(open(os.path.join(NE, n + ".geojson"), encoding="utf-8"))["features"] if f["geometry"]]
def ok(g): return g if g.is_valid else g.buffer(0)
parts = lambda g: [] if g.is_empty else [g] if not hasattr(g, "geoms") else [p for q in g.geoms for p in parts(q)]
def P(g, st, eps): return shapely.transform(shapely.segmentize(g, .5), lambda c: np.column_stack(xy(c[:, 0], c[:, 1], st))).simplify(eps)
def d(pts, closed=False):
    pts = [(round(x * 10), round(y * 10)) for x, y in [p[:2] for p in pts]]; o = f"M{pts[0][0] / 10:g},{pts[0][1] / 10:g}l"
    run = [f"{(bx - ax) / 10:g},{(by - ay) / 10:g}" for (ax, ay), (bx, by) in zip(pts, pts[1:]) if (ax, ay) != (bx, by)]
    return o + " ".join(run) + ("z" if closed else "") if run else ""
def area(g, least): return "".join(d(r.coords, True) for p in parts(g) if p.geom_type == "Polygon" and p.area > least for r in [p.exterior, *p.interiors] if len(r.coords) > 3)

raw = {f["properties"]["postal"]: (f["properties"]["name"], ok(shape(f["geometry"]))) for f in load("ne_10m_admin_1_states_provinces_lakes") if f["properties"]["iso_a2"] == "US" and f["properties"]["postal"] != "DC"}
raw["AK"] = ("Alaska", raw["AK"][1].intersection(box(-172, 50, -129, 72)))   # without the far Aleutians
raw["HI"] = ("Hawaii", raw["HI"][1].intersection(box(-161, 18, -154, 23)))   # the main islands
assert len(raw) == 50
names = {k: v[0] for k, v in raw.items()}; code = {v: k for k, v in names.items()}; code["District of Columbia"] = "MD"
flat = {k: P(g, k, .32) for k, (n, g) in raw.items()}; states = {k: area(g, .25 if k in ("AK", "HI", "RI", "DE") else .5) for k, g in flat.items()}
mid = {k: [round(v, 1) for v in max(parts(g), key=lambda p: p.area).representative_point().coords[0]] for k, g in flat.items()}

# Rivers: the great ones show from far off, the rest once there's room.
land = unary_union([raw[k][1] for k in raw if k not in ("AK", "HI")]); near = prep(land); rivers = defaultdict(list); big = small = ""; wet = []
for n in ("ne_10m_rivers_lake_centerlines", "ne_10m_rivers_north_america"):
    for f in load(n):
        g = shape(f["geometry"]); p = f["properties"]; name = " ".join((p.get("name") or "").split())
        for st, zone in (("", land), ("AK", raw["AK"][1])):
            if not g.intersects(zone): continue
            q = g.intersection(zone); rivers[name] += [(st, l) for l in parts(q) if l.geom_type == "LineString"]
            for l in parts(q):
                if l.geom_type != "LineString": continue
                w = P(l, st, .3)
                if w.length < 5: continue
                if (p.get("scalerank") or 9) <= 6: big += d(w.coords); wet.append(w)
                else: small += d(w.coords)
lakes = "".join(area(P(ok(shape(f["geometry"])).intersection(land), "", .2), .8) for f in load("ne_10m_lakes") if shape(f["geometry"]).intersects(land))
wet = unary_union(wet)

# Mountains, drawn as on the map of the three states: along the real ranges, off the big rivers and each other.
random.seed(7)
RANGES = [((-114.6, 48.8), (-110.2, 44.6), 26, 1), ((-116, 46.4), (-113.8, 44), 16, .95), ((-110.6, 44.2), (-107.4, 42.8), 10, .95), ((-111.6, 41.8), (-111.3, 38.6), 9, .8), ((-107.2, 41), (-105.4, 37.2), 24, 1.05), ((-107.9, 38), (-106.2, 35.6), 9, .9),
          ((-121.4, 48.9), (-122.1, 43), 20, .95), ((-122.3, 42.4), (-120.8, 40), 7, .8), ((-120.6, 39.6), (-118.2, 36), 20, 1), ((-117.6, 41), (-115, 38.6), 7, .65), ((-111.4, 34.6), (-108.6, 33.4), 7, .7),
          ((-84.6, 34.8), (-81.4, 36.6), 15, .75), ((-80.8, 37.3), (-78.4, 39.6), 12, .65), ((-77.8, 40.4), (-75.4, 41.7), 7, .55), ((-74.6, 44.4), (-73.8, 43.6), 5, .7), ((-73, 44.6), (-71, 44.1), 7, .7), ((-70.4, 45), (-69, 45.9), 5, .6), ((-93.6, 35.8), (-92.4, 36.4), 5, .45)]
spots = []
for (ax, ay), (bx, by), n, s in RANGES:
    for i in range(n * 8):
        t = random.random(); x, y = (float(v) for v in xy(ax + (bx - ax) * t + random.gauss(0, .35), ay + (by - ay) * t + random.gauss(0, .3))); h = s * random.uniform(9, 13); w = h * random.uniform(.8, 1)
        if wet.distance(Point(x, y)) < w * .5 or any(abs(x - a) < (w + c) * .95 and abs(y - b) < 7 for a, b, _, c in spots): continue
        spots.append((x, y, h, w)); n -= 1
        if n <= 0: break
f = lambda *p: " ".join(f"{v:.1f}" for v in p)
peaks = [[f"M{f(x - w, y)}Q{f(x - w * .45, y - h * .5)} {f(x - w * .08, y - h)}L{f(x + w * .12, y - h * .78)}Q{f(x + w * .4, y - h * .55)} {f(x + w, y)}",
          "".join(f"M{f(x + w * (a + .02), y - h * b)}L{f(x + w * (a + .16), y - h * c)}" for a, b, c in ((-.02, .78, .34), (.2, .58, .2), (.42, .38, .1)))] for x, y, h, w in sorted(spots, key=lambda q: q[1])]
T1 = {"Denver": (-104.99, 39.74), "Bozeman": (-111.04, 45.68), "Boise": (-116.2, 43.62), "Portland": (-122.68, 45.52), "Seattle": (-122.33, 47.61), "San Francisco": (-122.42, 37.77), "Los Angeles": (-118.24, 34.05), "Salt Lake City": (-111.89, 40.76), "Phoenix": (-112.07, 33.45), "Santa Fe": (-105.94, 35.69), "Minneapolis": (-93.27, 44.98), "Chicago": (-87.63, 41.88), "Kansas City": (-94.58, 39.1), "St. Louis": (-90.2, 38.63), "Dallas": (-96.8, 32.78), "Austin": (-97.74, 30.27), "New Orleans": (-90.07, 29.95), "Nashville": (-86.78, 36.16), "Atlanta": (-84.39, 33.75), "Miami": (-80.19, 25.76), "Asheville": (-82.55, 35.6), "Washington": (-77.04, 38.91), "New York": (-74.01, 40.71), "Boston": (-71.06, 42.36), "Pittsburgh": (-80, 40.44), "Detroit": (-83.05, 42.33), "Anchorage": (-149.9, 61.22, "AK"), "Honolulu": (-157.86, 21.31, "HI")}
T2 = {"Missoula": (-113.99, 46.87), "Jackson": (-110.76, 43.48), "West Yellowstone": (-111.1, 44.66), "Craig": (-111.96, 47.07), "Island Park": (-111.37, 44.42), "Billings": (-108.5, 45.78), "Casper": (-106.31, 42.85), "Glenwood Springs": (-107.32, 39.55), "Durango": (-107.88, 37.28), "Bend": (-121.32, 44.06), "Redding": (-122.39, 40.59), "Reno": (-119.81, 39.53), "Spokane": (-117.43, 47.66), "Flagstaff": (-111.65, 35.2), "Mountain Home": (-92.39, 36.34), "Branson": (-93.22, 36.64), "Rapid City": (-103.23, 44.08), "Duluth": (-92.1, 46.79), "Madison": (-89.4, 43.07), "Grayling": (-84.71, 44.66), "Columbus": (-83, 39.96), "Knoxville": (-83.92, 35.96), "Roanoke": (-79.94, 37.27), "State College": (-77.86, 40.79), "Roscoe": (-74.91, 41.93), "Lake Placid": (-73.98, 44.28), "Burlington": (-73.21, 44.48), "Portland, ME": (-70.26, 43.66), "Bangor": (-68.78, 44.8), "Charleston": (-79.93, 32.78), "Tampa": (-82.46, 27.95), "Houston": (-95.37, 29.76), "Oklahoma City": (-97.52, 35.47), "Omaha": (-95.94, 41.26), "Fairbanks": (-147.72, 64.84, "AK"), "Hilo": (-155.09, 19.72, "HI")}
towns = [[n, *(round(float(v), 1) for v in xy(*p)), r] for r, T in ((1, T1), (2, T2)) for n, p in T.items()]
out = dict(names=names, states=states, mid=mid, lakes=lakes, big=big, small=small, peaks=peaks, towns=towns)
s = json.dumps(out, separators=(",", ":")); open(os.path.join(ROOT, "data/us-map.json"), "w").write(s + "\n")
print("map", len(s) // 1024, "KB", {k: len(json.dumps(v)) // 1024 for k, v in out.items()}, len(peaks), "peaks")

# The list: every named river five miles or longer, creeks and such from fifteen, and short ones people travel for. Position: halfway
# between the source and the mouth, or the mouth when that falls in another state. Long rivers get an entry in each state they cross.
FAMOUS = {("Letort Spring Run", "PA"), ("Silver Creek", "ID"), ("Falling Spring Branch", "PA"), ("Big Spring Creek", "PA"), ("Yellow Breeches Creek", "PA"), ("Mossy Creek", "VA"), ("Hat Creek", "CA"), ("Willowemoc Creek", "NY"), ("Beaver Kill", "NY"), ("Slough Creek", "WY"), ("Soda Butte Creek", "WY"), ("Rock Creek", "MT"), ("Boulder Creek", "CO"), ("Clear Creek", "CO"), ("Crane Creek", "MO"), ("Spring Creek", "PA"), ("Little Lehigh Creek", "PA"), ("Flat Creek", "WY"), ("Timber Coulee Creek", "WI"), ("Whitewater River", "MN"), ("Trout Run", "MN"), ("Oak Creek", "AZ")}
# Where people fish these, when halfway between source and mouth isn't it (or the names file has them under another state).
WHERE = [("White River", "AR", 36.27, -92.54), ("Snake River", "WY", 43.5, -110.85), ("Snake River", "ID", 42.95, -112.9), ("South Fork Snake River", "ID", 43.45, -111.34), ("North Fork White River", "MO", 36.66, -92.2), ("San Juan River", "NM", 36.8, -107.7),
         ("Bighorn River", "MT", 45.4, -107.8), ("Bighorn River", "WY", 43.65, -108.2), ("Missouri River", "MT", 47.07, -111.96), ("Green River", "UT", 40.9, -109.3), ("Green River", "WY", 42.5, -110), ("Colorado River", "AZ", 36.87, -111.6), ("Delaware River", "NY", 41.9, -75.2),
         ("Au Sable River", "MI", 44.67, -84.5), ("Bennett Spring Branch", "MO", 37.72, -92.86), ("Armstrong Spring Creek", "MT", 45.62, -110.57),
         ("Truckee River", "CA", 39.33, -120.15), ("Brandywine Creek", "DE", 39.82, -75.57), ("White Clay Creek", "DE", 39.72, -75.76), ("Nanticoke River", "DE", 38.66, -75.6), ("Smith River", "VA", 36.78, -80), ("Pawcatuck River", "RI", 41.42, -71.75), ("Soque River", "GA", 34.62, -83.53),
         ("Noontootla Creek", "GA", 34.7, -84.23), ("Rapid River", "ME", 44.79, -70.96), ("Whitewater River", "IN", 39.5, -85.12), ("Seneca Creek", "WV", 38.75, -79.45), ("Saint Lawrence River", "NY", 44.65, -75.35)]
NOT = re.compile(r"\b(Canal|Ditch|Wash|Arroyo|Draw|Drain|Gulch|Gully|Canyon|Hollow|Cutoff|Lateral|Dry|Slough|Channel|Swamp|Coulee Drain|Outlet|Inlet|Old)\b|historical", re.I)
rows, seen = defaultdict(list), set(); zones = {k: prep(g.buffer(.01)) for k, (n, g) in raw.items()}
for r in csv.DictReader(open(GN, encoding="utf-8-sig"), delimiter="|"):
    st = code.get(r["state_name"]); name = r["feature_name"].strip()
    if r["feature_class"] != "Stream" or not st or (NOT.search(name) and (name, st) not in FAMOUS): continue
    a, b, c, e = (float(r[k] or 0) for k in ("prim_lat_dec", "prim_long_dec", "source_lat_dec", "source_long_dec"))
    if not a: continue
    L = math.hypot((a - c) * 69, (b - e) * 69 * math.cos(math.radians(a))) if c else 0
    if L < (0 if (name, st) in FAMOUS else 5 if name.endswith(" River") else 15): continue
    p = ((a + c) / 2, (b + e) / 2) if c and L < 400 else (a, b)
    if not zones[st].contains(Point(p[1], p[0])): p = (a, b)
    if not zones[st].contains(Point(p[1], p[0])) and raw[st][1].distance(Point(p[1], p[0])) > .2: continue
    if any(q[0] == name and math.hypot(q[2] - p[0], q[3] - p[1]) < .3 for q in rows[st]): continue
    rows[st].append([name, r["county_name"].replace(" (CA)", ""), *p, L]); seen.add(name)
for name, ls in rivers.items():   # a long river in each state it runs through, where it runs there
    full = name if name in seen else name + " River" if name + " River" in seen else None
    if not full or not name: continue
    for k, (n, g) in raw.items():
        if k == "HI": continue
        ins = [l for _, l in ls if l.intersects(g)]
        if not ins: continue
        m = unary_union(ins).intersection(g); m = unary_union([l for l in parts(m) if l.geom_type == "LineString"]); m = linemerge(m) if m.geom_type == "MultiLineString" else m; best = max(parts(m), key=lambda p: p.length, default=None)
        if best is None or best.geom_type != "LineString" or m.length < .25: continue
        q = best.interpolate(.5, normalized=True); same = [r for r in rows[k] if r[0] == full]
        if len(same) == 1 and same[0][4] > 60: same[0][2:4] = [q.y, q.x]
        elif not same: rows[k].append([full, "", q.y, q.x, 99])
for n, st, a, b in WHERE:
    same = [r for r in rows[st] if r[0] == n]
    if same: big1 = max(same, key=lambda r: r[4]); big1[1:4] = ["", a, b]
    else: rows[st].append([n, "", a, b, 99])
out = {k: sorted([[n, c, round(a, 3), round(b, 3)] for n, c, a, b, L in v]) for k, v in sorted(rows.items())}
for q in sorted(FAMOUS): print("" if any(r[0] == q[0] for r in rows[q[1]]) else f"missing {q}", end=" ")
s = json.dumps(out, ensure_ascii=False, separators=(",", ":")).replace('"],[', '"],\n['); open(os.path.join(ROOT, "data/us-waters.json"), "w", encoding="utf-8").write(s.replace(']],"', ']],\n"') + "\n")
print("\nwaters", sum(map(len, out.values())), len(s) // 1024, "KB", {k: len(v) for k, v in out.items()})
