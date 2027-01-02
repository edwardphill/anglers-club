#!/usr/bin/env python3
"""Generates scripts/trout_introduced.json: for each trout people have carried around the world, the watersheds outside
its native range where it has been recorded. scripts/make_trout_land.py turns that list into shapes.

    pip install pyarrow shapely
    python3 scripts/make_trout_introduced.py <natural-earth-vector/geojson> <HydroBASINS GeoJSON folder> <records folder>

Records: Salmonidae rows of GBIF's monthly snapshot (gbif-open-data-us-east-1 on Amazon S3), as Parquet, with the columns
species, occurrencestatus, stateprovince, decimallatitude, decimallongitude, coordinateuncertaintyinmeters, year and countrycode.
A record counts when it was detected, is dated 1950 or later and is placed to within 25 km. A watershed counts with two
records, or with one in a country that has few. Whole regions where a species is native, or where its close relatives are
filed under its name, are left out (the third entry in WHAT), and so is any watershed within KEEP_OFF degrees of the native range.
"""
import glob, json, os, sys
from collections import Counter, defaultdict
import pyarrow.parquet as pq
import shapely
from shapely import STRtree

if len(sys.argv) < 4: sys.exit(__doc__)
os.environ["TROUT_NO_WRITE"] = "1"
import make_trout_land as M   # its watersheds, areas and native recipes; reads the same first two arguments

KEEP_OFF, FEW = 0.6, 60
EUROPE = [[-32, 84], [66, 84], [66, 50], [80, 46], [80, 34], [62, 24], [44, 28], [36, 33.5], [30, 33.5], [11, 29.5], [-14, 27.5], [-14, 36], [-32, 60]]
NORTH_PACIFIC = [[-180, 84], [-141, 84], [-141, 60], [-180, 50]]
# species on the checklist: [GBIF species, checklist entries whose native ranges are the same GBIF species, regions left out]
WHAT = {
    "brown-trout": ["Salmo trutta", ["brown-trout"], [EUROPE]],
    "coastal-rainbow": ["Oncorhynchus mykiss", ["coastal-rainbow", "steelhead", "kamchatka-steelhead", "columbia-redband", "great-basin-redband", "mccloud-redband", "eagle-lake-rainbow", "kern-river-rainbow", "little-kern-golden", "california-golden", "kamloops-rainbow", "gerrard-rainbow"],
                        [NORTH_PACIFIC, "MX:Baja California", "MX:Chihuahua", "MX:Sonora", "MX:Durango", "MX:Sinaloa", "US:California", "US:Oregon", "US:Washington", "CA:British Columbia", "iso:RU-KAM", "iso:RU-MAG", "iso:RU-KHA"]],
    "brook-trout": ["Salvelinus fontinalis", ["brook-trout"], []],
    "lake-trout": ["Salvelinus namaycush", ["lake-trout"], []],
}
# Some Nebraska records lost the minus sign on their longitude and land in Mongolia. A state or province of the US or
# Canada can't be east of Greenwich.
HERE = {M.norm(f["properties"]["name"]) for f in M.states if f["properties"]["iso_a2"] in ("US", "CA")} - {""}
rows = defaultdict(list)
for f in glob.glob(os.path.join(sys.argv[3], "*.parquet")):
    for r in pq.read_table(f, columns=["species", "occurrencestatus", "decimallatitude", "decimallongitude", "coordinateuncertaintyinmeters", "year", "countrycode", "stateprovince"], filters=[("species", "in", [w[0] for w in WHAT.values()])]).to_pylist():
        if r["occurrencestatus"] in ("DETECTED", "PRESENT") and r["decimallatitude"] is not None and (r["year"] or 0) >= 1950 and (r["coordinateuncertaintyinmeters"] or 0) <= 25000 \
                and not (M.norm(r["stateprovince"]) in HERE and r["decimallongitude"] > 0):
            rows[r["species"]].append((r["decimallongitude"], r["decimallatitude"], r["countrycode"]))
out = {}
for sid, (name, kin, apart) in WHAT.items():
    native = set()
    for k in kin:
        for rule in M.CONFIG.get(k, []):
            if "lake" not in rule: native |= M.pick(rule)
    near = shapely.union_all([M.GEO[i].simplify(0.05) for i in native]).buffer(KEEP_OFF)
    if apart: near = near.union(shapely.union_all([M.region(a) for a in apart]))
    shapely.prepare(near)
    rec = rows[name]; total = Counter(r[2] for r in rec); hits, where = Counter(), defaultdict(Counter)
    spots = [(x, y, c) for x, y, c in rec]
    pts = shapely.points([s[0] for s in spots], [s[1] for s in spots])
    p, b = M.TREE.query(pts, predicate="within")
    for i, j in zip(p, b): hits[int(j)] += 1; where[int(j)][spots[i][2]] += 1
    keep = [j for j, n in hits.items() if j not in native and not near.intersects(M.GEO[j].representative_point()) and (n >= 2 or total[where[j].most_common(1)[0][0]] < FEW)]
    lands = Counter(where[j].most_common(1)[0][0] for j in keep)
    out[sid] = {"gbif": name, "countries": sorted(c for c in lands if c and c != "ZZ"), "basins": sorted(int(M.rows[j][0]) for j in keep)}
    print(sid, len(rec), "records", len(keep), "watersheds", dict(lands.most_common()), flush=True)
body = {"_about": "Watersheds (HydroBASINS level 7 ids) outside each species' native range where it has been recorded, from GBIF's snapshot of 1 January 2027 (https://doi.org/10.15468/dl.crmffg). Made by scripts/make_trout_introduced.py; do not edit by hand."}
json.dump({**body, **out}, open(os.path.join(M.ROOT, "scripts/trout_introduced.json"), "w"), separators=(",", ":"))
