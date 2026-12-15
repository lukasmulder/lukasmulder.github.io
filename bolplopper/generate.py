"""Maakt days.json. Gebruik: python generate.py [aantal_dagen] [--opnieuw]"""
import csv, io, json, math, random, sys, time, urllib.parse, urllib.request, zipfile
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

HERE = Path(__file__).parent
CATS = ["land", "stad", "monument", "water", "natuur"]
BORDER_STEP = .005  # graden (0.01 is ca. 1 km): kleiner = preciezer maar zwaarder bestand
EASY = True  # True: alleen bekend.csv en eigen.csv. False: trek uit GeoNames/Wikidata.
NE = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_%s_%s.geojson"
CITIES = "https://download.geonames.org/export/dump/cities15000.zip"

def download(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Bolplopper/2.0 (lukasmulder.nl/speldenbol)"})
    with urllib.request.urlopen(req, timeout=90) as r:
        return r.read()

def features(layer, scale="50m"):
    for f in json.loads(download(NE % (scale, layer)))["features"]:
        yield {k.lower(): v for k, v in f["properties"].items()}, f["geometry"]

def rdp(c, eps):
    """Douglas-Peucker: houdt de vorm vast, gooit overbodige punten weg."""
    keep, stack = {0, len(c) - 1}, [(0, len(c) - 1)]
    while stack:
        i, j = stack.pop()
        (x1, y1), (x2, y2) = c[i][:2], c[j][:2]
        dx, dy = x2 - x1, y2 - y1
        far, at = 0, None
        for k in range(i + 1, j):
            if dx or dy:
                t = max(0, min(1, ((c[k][0] - x1) * dx + (c[k][1] - y1) * dy) / (dx * dx + dy * dy)))
            else:
                t = 0
            d = math.hypot(c[k][0] - x1 - t * dx, c[k][1] - y1 - t * dy)
            if d > far:
                far, at = d, k
        if at is not None and far > eps:
            keep.add(at)
            stack += [(i, at), (at, j)]
    return [c[k] for k in sorted(keep)]

def simplify(geom, fixed=None, digits=4):
    """Dun punten uit en rond af, zodat de bestanden klein blijven."""
    def walk(c):
        if not isinstance(c[0][0], (int, float)):
            return [walk(x) for x in c]
        keep = rdp(c, eps)
        if len(keep) < 4 and len(c) >= 4 and c[0] == c[-1]:  # kleine ring
            keep = c[:1] + c[len(c) // 3:len(c) // 3 + 1] + c[2 * len(c) // 3:2 * len(c) // 3 + 1] + c[-1:]
        return [[round(p[0], digits), round(p[1], digits)] for p in keep]
    def flat(c):
        return [c] if isinstance(c[0], (int, float)) else [p for x in c for p in flat(x)]
    pts = flat(geom["coordinates"])
    eps = fixed or min(.05, max(max(p[0] for p in pts) - min(p[0] for p in pts),
                                max(p[1] for p in pts) - min(p[1] for p in pts)) / 500)
    return {"type": geom["type"], "coordinates": walk(geom["coordinates"])}

DUTCH = {"Rhein": "Rijn", "Rhine": "Rijn", "Rhin": "Rijn", "Nile": "Nijl", "Volga": "Wolga"}

def named(layer, max_rank, top=None, classes=None):
    """Natural Earth-gebieden op naam; losse stukken (rivieren) worden samengevoegd."""
    found = {}
    for p, g in features(layer):
        name = p.get("name_nl") or p.get("name")
        name = DUTCH.get(name, name)
        if (name and g and p.get("scalerank", 9) <= max_rank
                and (not classes or p.get("featurecla", "").lower() in classes)):
            found.setdefault(name, []).append(g)
    out = []
    # "Bekendste" = grootste: veel punten betekent een grote zee, rivier of gebergte
    biggest = sorted(found.items(), key=lambda kv: -len(str(kv[1])))[:top]
    for name, geoms in biggest:
        kind = geoms[0]["type"].replace("Multi", "")
        parts = []
        for g in geoms:
            parts += g["coordinates"] if g["type"].startswith("Multi") else [g["coordinates"]]
        out.append({"name": name, "geom": {"type": "Multi" + kind, "coordinates": parts}})
    return out

def wikidata(where):
    q = ("SELECT DISTINCT ?item ?itemLabel ?c WHERE { " + where +
         ' ?item wdt:P625 ?c. SERVICE wikibase:label { bd:serviceParam wikibase:language "nl,en". } } LIMIT 800')
    url = "https://query.wikidata.org/sparql?format=json&query=" + urllib.parse.quote(q)
    out = []
    for row in json.loads(download(url))["results"]["bindings"]:
        lng, lat = map(float, row["c"]["value"][6:-1].split())
        out.append({"name": row["itemLabel"]["value"], "lat": lat, "lng": lng})
    return out

def pools():
    with zipfile.ZipFile(io.BytesIO(download(CITIES))) as z:
        rows = [l.split("\t") for l in z.read("cities15000.txt").decode("utf-8").splitlines()]
    rows = sorted((f for f in rows if f[7] != "PPLX"), key=lambda f: -int(f[14]))
    famous = rows[:150] + [f for f in rows[150:] if f[7] == "PPLC" and int(f[14]) > 1_000_000]
    return {
        "land": [{"name": p.get("name_nl") or p["name"], "geom": g}
                 for p, g in features("admin_0_countries") if p["pop_est"] > 1_000_000],
        "stad": [{"name": f[1], "lat": float(f[4]), "lng": float(f[5])} for f in famous],
        "water": named("geography_marine_polys", 1) + named("lakes", 2, 25) + named("rivers_lake_centerlines", 3, 40),
        # Bekendheid = aantal Wikipedia-talen (sitelinks)
        "monument": wikidata("?item wdt:P1435 ?h; wikibase:sitelinks ?n. FILTER(?n > 70) "
                             "MINUS { ?item wdt:P1082 ?pop }"),
        "natuur": named("geography_regions_polys", 2, 40, ("range/mtn", "desert", "island group")) + wikidata(
            "VALUES ?t { wd:Q46169 wd:Q8502 wd:Q46831 wd:Q8072 wd:Q34038 wd:Q33837 wd:Q8514 wd:Q150784 wd:Q35666 } "
            "?item wdt:P31 ?t; wikibase:sitelinks ?n. FILTER(?n > 50)"),
    }

def outline(place):
    """Zoek de omtrek van een monument of natuurgebied in OpenStreetMap."""
    time.sleep(1.1)  # gebruiksregel Nominatim: max 1 verzoek per seconde
    url = ("https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&polygon_geojson=1"
           "&polygon_threshold=0.001&accept-language=nl&q=" + urllib.parse.quote(place["name"]))
    try:
        hit = json.loads(download(url))[0]
        near = "lat" not in place or math.dist(
            (place["lat"], place["lng"]), (float(hit["lat"]), float(hit["lon"]))) < 2
        if near and hit["geojson"]["type"] in ("Polygon", "MultiPolygon"):
            return {"name": place["name"], "geom": hit["geojson"]}
        if near and "lat" not in place:
            return {"name": place["name"], "lat": float(hit["lat"]), "lng": float(hit["lon"])}
    except Exception as e:
        print("Geen omtrek voor", place["name"], e)
    return place

def read_places(filename):
    own = {c: [] for c in CATS}
    with open(HERE / filename, encoding="utf-8") as f:
        for r in csv.DictReader(f):
            place = {"name": r["name"]}
            if r["lat"]:
                place.update(lat=float(r["lat"]), lng=float(r["lng"]))
            own[r["cat"]].append(place)
    return own

def main():
    args = [a for a in sys.argv[1:] if a.isdigit()]
    n = int(args[0]) if args else 60
    out = HERE / "days.json"
    data = json.loads(out.read_text("utf-8")) if out.exists() else {"days": {}}
    days = data["days"]
    today = datetime.now(ZoneInfo("Europe/Amsterdam")).date()
    data.setdefault("start", today.isoformat())
    if "--opnieuw" in sys.argv:  # vandaag en later opnieuw maken
        for key in [k for k in days if k >= today.isoformat()]:
            del days[key]
    own = read_places("eigen.csv")
    pool = read_places("bekend.csv") if EASY else pools()
    if EASY:  # omtrekken van landen en water uit Natural Earth
        shapes = {"land": [(p.get("name_nl"), g) for p, g in features("admin_0_countries")],
                  "water": [(x["name"], x["geom"]) for layer in
                            ("geography_marine_polys", "lakes", "rivers_lake_centerlines")
                            for x in named(layer, 99)]}
        for cat, found in shapes.items():
            found = dict(found)
            for p in pool[cat]:
                if p["name"] in found:
                    p["geom"] = found[p["name"]]
    last = {p["name"]: d for d in sorted(days) for p in days[d]}  # laatst gebruikt
    for i in range(n):
        date = today + timedelta(days=i)
        old = days.get(date.isoformat())
        if old and ("cat" in old[0] or i == 0):
            continue
        picks = []
        for cat in CATS:
            fresh = [p for p in own[cat] if p["name"] not in last]
            options = fresh or pool[cat] + own[cat]
            oldest = min(last.get(p["name"], "") for p in options)
            p = random.choice([p for p in options if last.get(p["name"], "") == oldest])
            last[p["name"]] = date.isoformat()
            if "geom" not in p and (cat in ("natuur", "monument") or "lat" not in p):
                p = outline(p)
            if "geom" in p:
                p = {**p, "geom": simplify(p["geom"])}
            picks.append({"cat": cat, **p})
        days[date.isoformat()] = picks
        print(date, ", ".join(p["name"] for p in picks))
    out.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), "utf-8")
    borders = HERE / "borders.geojson"  # precieze landsgrenzen (10m), ca. 1-2 km nauwkeurig
    if not borders.exists():
        # Landgrenzen en kustlijn zijn aparte lijnen, dus elke grens wordt één keer getekend
        shapes = [{"type": "Feature", "properties": {}, "geometry": simplify(g, BORDER_STEP, 2)}
                  for layer in ("admin_0_boundary_lines_land", "coastline")
                  for _, g in features(layer, "10m") if g]
        borders.write_text(json.dumps({"type": "FeatureCollection", "features": shapes}, separators=(",", ":")), "utf-8")

if __name__ == "__main__":
    main()
