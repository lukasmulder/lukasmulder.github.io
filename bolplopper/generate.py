"""Maakt de puzzels in days/. Gebruik: python generate.py [aantal_dagen] [--opnieuw]
Eenmalig: pip install shapely"""
import csv, json, math, random, re, sys, time, urllib.parse, urllib.request
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo
try:
    import numpy as np
    import shapely
    from shapely.geometry import Point, mapping, shape
    from shapely.validation import make_valid
except ImportError:
    sys.exit("Installeer eerst shapely: pip install shapely")

HERE = Path(__file__).parent
DAYS = HERE / "days"
CATS = ["land", "stad", "monument", "water", "natuur"]
BORDER_STEP = .01   # graden (0.01 is ca. 1 km): groter = sneller, kleiner = preciezer
PAD_KM = 1          # marge waarbinnen een gok als perfect telt
SMALL_KM2 = 67      # kleiner dan De Bilt (67 km2) krijgt de marge; groter niet
NE = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_%s_%s.geojson"
DUTCH = {"Rhein": "Rijn", "Rhine": "Rijn", "Rhin": "Rijn", "Nile": "Nijl", "Volga": "Wolga"}

def download(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Bolplopper/3.0 (lukasmulder.nl/bolplopper)"})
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
            t = max(0, min(1, ((c[k][0] - x1) * dx + (c[k][1] - y1) * dy) / (dx * dx + dy * dy))) if dx or dy else 0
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

def named(layer):
    """Natural Earth-gebieden op naam; losse stukken (rivieren) worden samengevoegd."""
    found = {}
    for p, g in features(layer):
        name = p.get("name_nl") or p.get("name")
        if name and g:
            found.setdefault(DUTCH.get(name, name), []).append(g)
    out = {}
    for name, geoms in found.items():
        parts = []
        for g in geoms:
            parts += g["coordinates"] if g["type"].startswith("Multi") else [g["coordinates"]]
        out[name] = {"type": "Multi" + geoms[0]["type"].replace("Multi", ""), "coordinates": parts}
    return out

def read_places():
    pool = {c: [] for c in CATS}
    with open(HERE / "plekken.csv", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            place = {"name": r["name"]}
            if r["art"]:
                place["art"] = r["art"]
            if r["zoek"]:
                place["zoek"] = r["zoek"]  # zoeknaam in OpenStreetMap, als die afwijkt
            if r["lat"]:
                place.update(lat=float(r["lat"]), lng=float(r["lng"]))
            pool[r["cat"]].append(place)
    return pool

def outline(place, cat):
    """Zoek de omtrek van een stad, monument of natuurgebied in OpenStreetMap."""
    short = re.sub(r"^(Nationaal Park|National Park|Kasteel|Paleis) ", "", place["name"])
    names = list(dict.fromkeys([place.get("zoek", place["name"]), place["name"], short]))
    # Steden eerst als stad, daarna zonder filter (Istanbul is in OSM bijvoorbeeld een provincie)
    filters = ["&featureType=city", ""] if cat == "stad" else [""]
    first = None
    for kind in filters:
        for query in names:
            time.sleep(1.1)  # gebruiksregel Nominatim: max 1 verzoek per seconde
            url = ("https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&polygon_geojson=1"
                   "&polygon_threshold=0.001&accept-language=nl" + kind + "&q=" + urllib.parse.quote(query))
            try:
                hits = json.loads(download(url))
            except Exception as e:
                print("Zoeken mislukt voor", query, e)
                continue
            for hit in hits:
                if "lat" in place and math.dist((place["lat"], place["lng"]), (float(hit["lat"]), float(hit["lon"]))) > 5:
                    continue  # verkeerde plek met dezelfde naam
                if hit["geojson"]["type"] in ("Polygon", "MultiPolygon"):
                    return {**{k: v for k, v in place.items() if k not in ("lat", "lng", "zoek")}, "geom": hit["geojson"]}
                first = first or hit
    if first and "lat" not in place:
        return {**place, "lat": float(first["lat"]), "lng": float(first["lon"])}
    print("Geen omtrek voor", place["name"], "- ik gebruik een cirkel van", PAD_KM, "km")
    return place

def pad(place):
    """Punten worden een cirkel, rivieren en gebieden kleiner dan De Bilt worden PAD_KM breder.
    Het resultaat is gewoon een gebied: wie daarbinnen prikt, scoort perfect."""
    if "geom" in place:
        g = make_valid(shape(place["geom"]))
        g = shapely.transform(g, flat)
        if g.geom_type not in ("LineString", "MultiLineString") and g.area * 111.2 ** 2 >= SMALL_KM2:
            return place, False
        g = g.simplify(.002)
    else:
        g = shapely.transform(Point(place["lng"], place["lat"]), flat)
    big = shapely.transform(g.buffer(PAD_KM / 111.2, quad_segs=6), unflat)
    return {**place, "geom": json.loads(json.dumps(mapping(big)))}, True

# Lengtegraden krimpen richting de polen: schaal ze zodat 1 graad overal ca. 111 km is
flat = lambda c: np.column_stack((c[:, 0] * np.cos(np.radians(c[:, 1])), c[:, 1]))
unflat = lambda c: np.column_stack((c[:, 0] / np.cos(np.radians(c[:, 1])), c[:, 1]))

def day_file(date):
    return DAYS / f"{date}.json"

def write_json(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), "utf-8")

def main():
    args = [a for a in sys.argv[1:] if a.isdigit()]
    n = int(args[0]) if args else 60
    today = datetime.now(ZoneInfo("Europe/Amsterdam")).date()
    DAYS.mkdir(exist_ok=True)
    start = today.isoformat()
    old = HERE / "days.json"
    if old.exists():  # eenmalig: het oude, ene bestand opsplitsen in een bestand per dag
        data = json.loads(old.read_text("utf-8"))
        start = data["start"]
        for date, places in data["days"].items():
            write_json(day_file(date), places)
        old.unlink()
    elif (DAYS / "index.json").exists():
        start = json.loads((DAYS / "index.json").read_text("utf-8"))["start"]
    if "--opnieuw" in sys.argv:  # vandaag en later opnieuw maken
        for f in DAYS.glob("2*.json"):
            if f.stem >= today.isoformat():
                f.unlink()

    pool = read_places()
    for cat, layers in {"land": ["admin_0_countries"], "water": [
            "geography_marine_polys", "lakes", "rivers_lake_centerlines"]}.items():
        shapes = {k: v for layer in layers for k, v in named(layer).items()}
        for p in pool[cat]:
            if p["name"] in shapes:
                p["geom"] = shapes[p["name"]]
    last = {}  # wanneer is een plek voor het laatst gebruikt?
    for f in sorted(DAYS.glob("2*.json")):
        for p in json.loads(f.read_text("utf-8")):
            last[p["name"]] = f.stem

    for i in range(n):
        date = (today + timedelta(days=i)).isoformat()
        if day_file(date).exists():
            continue
        picks = []
        for cat in CATS:
            oldest = min(last.get(p["name"], "") for p in pool[cat])
            p = random.choice([p for p in pool[cat] if last.get(p["name"], "") == oldest])
            last[p["name"]] = date
            if "geom" not in p and ("lat" not in p or cat in ("stad", "monument", "natuur")):
                p = outline(p, cat)
            p, padded = pad(p)
            if "geom" in p:
                p = {**p, "geom": simplify(p["geom"], .002 if padded else None)}
            picks.append({"cat": cat, **{k: v for k, v in p.items() if k != "zoek"}})
        write_json(day_file(date), picks)
        print(date, ", ".join(p["name"] for p in picks))
    write_json(DAYS / "index.json", {"start": start})

    borders = HERE / "borders.geojson"
    if not borders.exists():
        # Landgrenzen en kustlijn zijn aparte lijnen, dus elke grens wordt één keer getekend
        shapes = [{"type": "Feature", "properties": {}, "geometry": simplify(g, BORDER_STEP, 2)}
                  for layer in ("admin_0_boundary_lines_land", "coastline")
                  for _, g in features(layer, "10m") if g]
        write_json(borders, {"type": "FeatureCollection", "features": shapes})

if __name__ == "__main__":
    main()
