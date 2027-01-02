#!/usr/bin/env python3
"""Generates src/trout-land.js: the Trout Map's coastlines, lakes, rivers, borders and species ranges, already
projected (Natural Earth 1, cropped to 57 S - 84 N) as SVG path data. The page places markers with the same constants,
so it needs no map library.

Each range is built from real watersheds: HydroBASINS level 7, which records what every basin drains into. The recipes
are in scripts/trout_ranges.json. The same run draws public/trout-introduced.js from scripts/trout_introduced.json, the
watersheds make_trout_introduced.py found each widely stocked species in outside its native range. Run this when they change, then commit the output:

    pip install shapely
    python3 scripts/make_trout_land.py <natural-earth-vector/geojson> <HydroBASINS GeoJSON folder>

Inputs
  Natural Earth 1:10m (public domain), github.com/nvkelso/natural-earth-vector: ne_10m_admin_0_countries,
    ne_10m_admin_1_states_provinces, ne_10m_lakes, _lakes_north_america, _lakes_europe, _rivers_lake_centerlines.
  HydroBASINS (Lehner and Grill 2013, hydrosheds.org; free for commercial use, with credit) as GeoJSON holding level 7,
    for example github.com/SilliamBims/WikiGroundWatersheds.

A recipe is a list of rules; a range is everything any rule picks. Within one rule every condition must hold:
  up      [[lon, lat], ...]  the basin at that point and every basin that drains into it
  not_up  [[lon, lat], ...]  leave those out, with everything upstream of them
  in      [area, ...]        basins with at least half their area inside: a country ("Norway"), a state or province
                             ("US:Maine", "IT:region=Sardegna", "iso:RU-MAG"), an outline [[lon, lat], ...] or a
                             circle {"at": [lon, lat], "deg": r}
  not_in  [area, ...]        leave out any basin that touches these
  at      [[lon, lat], ...]  only the basins holding those points
  sea_km  n                  only basins within n river kilometers of the sea
  lake    [lon, lat]         the lake at that point, from Natural Earth (stands alone)
"""
import glob, json, math, os, pickle, re, sys, time, unicodedata
from collections import defaultdict
import numpy as np
import shapely
from shapely import STRtree
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, shape
from shapely.ops import linemerge, unary_union

if len(sys.argv) < 3: sys.exit(__doc__)
NE, HB = sys.argv[1:3]
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
W, LAT_N, LAT_S = 960, 84, -57
CARD_S = -20   # the saved pictures stop here; the chart on the page runs on to New Zealand and Patagonia
CONFIG = {k: v for k, v in json.load(open(os.path.join(ROOT, "scripts/trout_ranges.json"), encoding="utf-8")).items() if k[0] != "_"}
SPECIES = [json.loads(m) for m in re.findall(r'^\s*(\["[a-z-]+", .*\]),?\s*$', open(os.path.join(ROOT, "src/trout-species.js"), encoding="utf-8").read(), re.M)]
MARK = {s[0]: (s[7], s[6]) for s in SPECIES}

# ---- projection, the same polynomial as the page ----
def ne1(lon, lat):
    l, p = math.radians(lon), math.radians(lat); p2 = p * p; p4 = p2 * p2
    return (l * (0.8707 - 0.131979 * p2 + p4 * (-0.013791 + p4 * (0.003971 * p2 - 0.001529 * p4))),
            p * (1.007226 + p2 * (0.015085 + p4 * (-0.044475 + 0.028874 * p2 - 0.005916 * p4))))
S = (W / 2) / ne1(180, 0)[0]
TY = 4 + S * ne1(0, LAT_N)[1]
tall = lambda south: math.ceil(S * (ne1(0, LAT_N)[1] - ne1(0, south)[1]) + 8)
H, FULL = tall(CARD_S), tall(LAT_S)
def xy(lon, lat): x, y = ne1(lon, lat); return W / 2 + S * x, TY - S * y
def project(g):
    def f(c):
        l, p = np.radians(c[:, 0]), np.radians(c[:, 1]); p2 = p * p; p4 = p2 * p2
        x = l * (0.8707 - 0.131979 * p2 + p4 * (-0.013791 + p4 * (0.003971 * p2 - 0.001529 * p4)))
        y = p * (1.007226 + p2 * (0.015085 + p4 * (-0.044475 + 0.028874 * p2 - 0.005916 * p4)))
        return np.column_stack([W / 2 + S * x, TY - S * y])
    return shapely.transform(g, f)
def polys(g):
    if g is None or g.is_empty: return []
    if g.geom_type == "Polygon": return [g]
    return [p for q in getattr(g, "geoms", []) for p in polys(q)]
T0 = time.time()
def log(m): print(f'{time.time() - T0:.0f}s {m}', file=sys.stderr, flush=True)
def valid(g): return g if g.is_valid else shapely.make_valid(g)
def load(name): return json.load(open(os.path.join(NE, name + ".geojson"), encoding="utf-8"))["features"]

# ---- paths: relative steps in hundredths of a map unit, which keep the file small ----
def ring_d(pts, close):
    q = [(round(x * 100), round(y * 100)) for x, y in pts]
    out = [q[0]]
    for p in q[1:]:
        if p != out[-1]: out.append(p)
    if close and out[0] == out[-1]: out.pop()
    if len(out) < (3 if close else 2): return ""
    n = lambda v: re.sub(r"^(-?)0\.", r"\1.", f"{v / 100:.2f}".rstrip("0").rstrip(".")) or "0"
    d, prev = "M" + n(out[0][0]) + "," + n(out[0][1]) + "l", out[0]
    steps = []
    for p in out[1:]:
        steps.append(n(p[0] - prev[0]) + "," + n(p[1] - prev[1])); prev = p
    return d + " ".join(steps) + ("z" if close else "")
def area_d(g, hole=0.0):
    return "".join(ring_d(r.coords, True) for p in polys(g) for r in [p.exterior, *p.interiors] if r is p.exterior or Polygon(r).area >= hole)
def lines_d(gs): return "".join(ring_d(l.coords, False) for l in gs)

# ---- the base map ----
countries, states = load("ne_10m_admin_0_countries"), load("ne_10m_admin_1_states_provinces")
cgeo = [valid(shape(f["geometry"])) for f in countries]
crop = shapely.box(-180, LAT_S - 1, 180, LAT_N)
land_ll = unary_union([g.intersection(crop) for g in cgeo if g.bounds[3] > LAT_S - 1])
def tidy(g, eps, smallest): return unary_union([p for p in polys(valid(project(g).simplify(eps))) if p.area >= smallest])
land = tidy(land_ll, 0.2, 0.5)
shapely.prepare(land)
log('land ready')

def shared_lines(geoms, eps):
    tree, seen, out = STRtree(geoms), set(), []
    for i, g in enumerate(geoms):
        for j in tree.query(g):
            if j <= i or (i, j) in seen: continue
            seen.add((i, j)); b = g.boundary.intersection(geoms[j].boundary)
            ls = [l for l in ([b] if b.geom_type == "LineString" else getattr(b, "geoms", [])) if l.geom_type == "LineString"]
            if not ls: continue
            m = linemerge(ls) if len(ls) > 1 else ls[0]
            out += [l for l in ([m] if m.geom_type == "LineString" else m.geoms)]
    return [l for l in (project(l).simplify(eps) for l in out) if l.length > 0.25]
borders = shared_lines([g for g in cgeo if g.bounds[3] > LAT_S - 1], 0.14)
near = {"US", "CA", "MX"}   # where most of the checklist lives, state lines help you find your place
sts = [valid(shape(f["geometry"])) for f in states if f["properties"]["iso_a2"] in near and f["geometry"]]
state_lines = shared_lines(sts, 0.14)

log('borders ready')
lakes_f = [f for n in ("ne_10m_lakes", "ne_10m_lakes_north_america", "ne_10m_lakes_europe") for f in load(n) if f["geometry"]]
lakes_ll = [valid(shape(f["geometry"])) for f in lakes_f]
lakes = unary_union([p for g in lakes_ll if g.bounds[1] > 15 for p in polys(valid(project(g).simplify(0.09))) if p.area > 0.16])
rivers = []
for f in load("ne_10m_rivers_lake_centerlines"):
    if not f["geometry"] or f["properties"].get("scalerank", 99) > 6: continue
    g = shape(f["geometry"])
    if g.bounds[3] < 18: continue
    rivers += [l for l in ([g] if g.geom_type == "LineString" else g.geoms)]
rivers = [l for l in (project(l).simplify(0.16) for l in rivers) if l.length > 1.5]

log('lakes and rivers ready')

# ---- watersheds ----
cache = os.environ.get("BASIN_CACHE")
if cache and os.path.exists(cache): rows = pickle.load(open(cache, "rb"))
else:
    rows = []
    for f in sorted(glob.glob(os.path.join(HB, "**/*.geojson"), recursive=True)):
        for x in json.load(open(f, encoding="utf-8"))["features"]:
            p = x["properties"]
            if p.get("level") != 7 or not x["geometry"]: continue
            g = shape(x["geometry"])
            if g.is_empty: continue
            rows.append((p["HYBAS_ID"], p["NEXT_DOWN"], p["DIST_SINK"], p["ENDO"], p["UP_AREA"], valid(g)))
    if cache: pickle.dump(rows, open(cache, "wb"))
if not rows: sys.exit("no level 7 basins found in " + HB)
IDX = {r[0]: i for i, r in enumerate(rows)}
GEO = [g if g.geom_type in ("Polygon", "MultiPolygon") else MultiPolygon(polys(g)) for g in (r[5] for r in rows)]
AREA = shapely.area(GEO)
# Every basin on the chart, simplified together so neighbors still share their edges.
LOW = shapely.coverage_simplify(project(np.array(GEO, dtype=object)), 0.03)
LTREE = STRtree(LOW)
log('basins ready')
TREE = STRtree(GEO)
kids = defaultdict(list)
for i, r in enumerate(rows): kids[r[1]].append(i)
def basin(pt):
    p = Point(pt); hit = [i for i in TREE.query(p) if GEO[i].covers(p)]
    return hit[0] if hit else int(TREE.nearest(p))
def upstream(pt):
    out, todo = set(), [basin(pt)]
    while todo:
        i = todo.pop()
        if i in out: continue
        out.add(i); todo += kids[rows[i][0]]
    return out

norm = lambda s: "".join(c for c in unicodedata.normalize("NFD", str(s or "")) if not unicodedata.combining(c)).lower().strip()
def unit(u):
    P = lambda f, k: f["properties"].get(k)
    if u.startswith("iso:"): hit = [f for f in states if P(f, "iso_3166_2") == u[4:]]
    elif re.match(r"[A-Z]{2}:region=", u): hit = [f for f in states if P(f, "iso_a2") == u[:2] and norm(P(f, "region")) == norm(u[10:])]
    elif re.match(r"[A-Z]{2}:", u):
        of = [f for f in states if P(f, "iso_a2") == u[:2]]
        hit = [f for f in of if norm(P(f, "name")) == norm(u[3:])] or [f for f in of if norm(u[3:]) in [norm(a) for a in str(P(f, "name_alt") or "").split("|")]]
    else: hit = [f for f in countries if norm(u) in [norm(P(f, k)) for k in ("NAME", "NAME_LONG", "ADMIN", "BRK_NAME")]]
    if not hit: sys.exit(f'range unit "{u}" matches nothing in Natural Earth')
    return unary_union([valid(shape(f["geometry"])) for f in hit])
def region(a):
    if isinstance(a, str): return unit(a)
    if isinstance(a, dict):
        (x, y), r = a["at"], a["deg"]; k = 1 / max(0.2, math.cos(math.radians(y)))
        return Polygon([(x + r * k * math.cos(t * math.pi / 24), y + r * math.sin(t * math.pi / 24)) for t in range(48)])
    return valid(Polygon(a))
def pick(rule):
    got = None
    def both(s):
        nonlocal got; got = set(s) if got is None else got & set(s)
    if "up" in rule: both(set().union(*(upstream(p) for p in rule["up"])))
    if "at" in rule: both({basin(p) for p in rule["at"]})
    if "in" in rule:
        z = unary_union([region(a) for a in rule["in"]]); shapely.prepare(z)
        c = TREE.query(z); full = shapely.contains_properly(z, [GEO[i] for i in c]); s = set()
        for i, whole in zip(c, full):
            if GEO[i].bounds[3] < 20: continue   # no trout is native this far south, but "France" reaches to Guiana
            if whole or GEO[i].intersection(valid(shapely.clip_by_rect(z, *GEO[i].bounds))).area >= 0.5 * AREA[i]: s.add(int(i))   # only the piece nearby: a whole coastline is slow
        both(s)
    if "not_in" in rule:
        z = unary_union([region(a) for a in rule["not_in"]]); got -= {int(i) for i in TREE.query(z, predicate="intersects")}
    if "not_up" in rule: got -= set().union(*(upstream(p) for p in rule["not_up"]))
    if "sea_km" in rule: got = {i for i in got if rows[i][3] == 0 and rows[i][2] <= rule["sea_km"]}
    return got

def outline(picked):
    """One clean shape from a set of watersheds, run out to the drawn coast."""
    g = shapely.coverage_union_all([LOW[i] for i in picked])
    eps = min(0.3, max(0.03, math.sqrt(g.area) * 0.008))   # a small range keeps more detail
    # Coastlines in the two datasets differ by a few km: let a range run out to the drawn coast, never into a neighbor.
    ring = g.simplify(0.05).buffer(0.35, quad_segs=2)
    rest = [LOW[i] for i in LTREE.query(ring, predicate="intersects") if int(i) not in picked]
    if rest: ring = ring.difference(valid(shapely.coverage_union_all(rest)).buffer(0.02, quad_segs=1))
    g = valid(g)
    g = valid(unary_union([g, ring]).buffer(0)).intersection(land).simplify(eps * 0.6)
    g = unary_union([p for p in polys(valid(g)) if p.area >= max(0.004, min(0.6, g.area * 0.002))])
    return g

if __name__ == "__main__":
    ranges, report = {}, []
    for sid, recipe in CONFIG.items():
        if sid not in MARK: sys.exit(f"{sid} is not in src/trout-species.js")
        picked, parts = set(), []
        for rule in recipe:
            if "lake" in rule:
                p = Point(rule["lake"]); g = [l for l in lakes_ll if l.covers(p)] or [min(lakes_ll, key=lambda l: l.distance(p))]
                if g[0].distance(p) > 0.05: sys.exit(f"{sid}: no lake at {rule['lake']}")
                parts.append(project(max(g, key=lambda l: l.area)).simplify(0.02))
            else: picked |= pick(rule)
        if picked:
            parts.append(outline(picked))
        g = valid(unary_union(parts))
        if g.is_empty: sys.exit(f"{sid} drew nothing")
        ranges[sid] = area_d(g, max(0.02, min(0.8, g.area * 0.002)))
        ok = g.covers(Point(xy(*MARK[sid])))
        if os.environ.get("VERBOSE"): log(sid)
        report.append((sid, len(picked), round(float(sum(AREA[i] for i in picked)), 1), len(ranges[sid]), "" if ok else "MARKER OUTSIDE"))

    out = dict(w=W, h=H, full=FULL, s=round(S, 6), tx=W / 2, ty=round(TY, 6), latN=LAT_N, latS=LAT_S, land=area_d(land, 0.2), lakes=area_d(lakes, 0.3),
               rivers=lines_d(rivers), borders=lines_d(borders), states=lines_d(state_lines), ranges=ranges)
    body = ("// Generated by scripts/make_trout_land.py from HydroBASINS level 7 (Lehner and Grill 2013, hydrosheds.org), Natural Earth 1:10m\n"
            "// (public domain) and scripts/trout_ranges.json. Do not edit.\n"
            "// Natural Earth 1 projection: x = tx + s * X(lon, lat), y = ty - s * Y(lon, lat), lon/lat in radians.\n"
            "// h: the height down to 20 S, which the saved pictures show. full: the whole chart.\n"
            "// ranges: species id -> path of the watersheds (or the lake) it is native to. Paths use relative steps.\n"
            "window.TROUT_LAND = " + json.dumps(out, separators=(",", ":")) + ";\n")
    open(os.path.join(ROOT, "src/trout-land.js"), "w", encoding="utf-8").write(body)
    for r in report:
        if os.environ.get("VERBOSE") or r[4]: print(*r)
    print("src/trout-land.js:", len(body) // 1024, "KB:", {k: len(v) // 1024 for k, v in out.items() if isinstance(v, str)}, "ranges", sum(map(len, ranges.values())) // 1024, f"({len(ranges)} species)")
    if any(r[4] for r in report): sys.exit("Move those markers (lat, lon in src/trout-species.js) inside their ranges.")

    # ---- where people have put a species: its own small file, fetched only when a visitor opens one of these fish ----
    intro = {k: v for k, v in json.load(open(os.path.join(ROOT, "scripts/trout_introduced.json"), encoding="utf-8")).items() if k[0] != "_"}
    at = {r[0]: i for i, r in enumerate(rows)}
    zones = {}
    for sid, z in intro.items():
        g = outline({at[b] for b in z["basins"]})
        zones[sid] = {"d": area_d(g, 0.05), "countries": z["countries"], "watersheds": len(z["basins"])}
    body = ("// Generated by scripts/make_trout_land.py from scripts/trout_introduced.json. Do not edit.\n"
            "// species id -> the watersheds outside its native range where it has been recorded (GBIF, https://doi.org/10.15468/dl.crmffg),\n"
            "// on the same projection as public/trout-land.js, and the countries they are in.\n"
            "window.TROUT_INTRODUCED = " + json.dumps(zones, separators=(",", ":")) + ";\n")
    open(os.path.join(ROOT, "public/trout-introduced.js"), "w", encoding="utf-8").write(body)
    print("public/trout-introduced.js:", len(body) // 1024, "KB")
