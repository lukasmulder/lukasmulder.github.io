# Bolplopper

Dagelijks kaartspel: prik vijf plekken op de kaart.

## Lokaal testen (Python 3.9+)

    pip install shapely tzdata    # eenmalig (tzdata alleen op Windows)
    py generate.py                # maakt 60 dagen in days/ en borders.geojson
    py -m http.server 8000        # open http://localhost:8000

- Opnieuw spelen: `http://localhost:8000/?reset`
- Nieuwe dagen toevoegen: `py generate.py`. Bestaande dagen blijven gelijk.
- Vandaag en later opnieuw maken: `py generate.py --opnieuw`
- Andere plekken: pas `plekken.csv` aan (cat, art = de/het, name, lat, lng; coördinaten mogen leeg bij land en water).
- Instellingen: `config.js` (Esri-key, `SHOW_BORDERS`, `ALLOW_RESET`, `RESET_HOUR`).
- Marge voor een perfecte score: `PAD_KM` in `generate.py` (nu 1 km).
- Grenzen preciezer of sneller: `BORDER_STEP` in `generate.py`; verwijder `borders.geojson` en draai het script opnieuw.

## Online

Zet alles in de map `bolplopper` van je GitHub Pages-repo, inclusief `days/` en `borders.geojson`.

Data: Natural Earth (publiek domein), OpenStreetMap (ODbL), satellietbeeld Esri World Imagery of NASA Blue Marble.
