# Bolplopper

Testen (Python 3.9+), vanuit deze map:

    python generate.py          # haalt data op, maakt 60 dagen
    python -m http.server 8000  # open http://localhost:8000

Windows: eerst `pip install tzdata`.

- Op je laptop telefoonformaat testen: browser devtools, apparaatmodus.
- Opnieuw spelen: in de console `localStorage.clear()` en herladen.
- Online: zet alle bestanden in een GitHub-repo en zet GitHub Pages aan.
- Nieuwe dagen: draai `generate.py` opnieuw en push `days.json`. Bestaande dagen blijven gelijk.
- Data: GeoNames (CC BY 4.0), Natural Earth (publiek domein), satellietbeeld Esri World Imagery (API key nodig), anders NASA Blue Marble.

## Versie 2
- `config.js`: je Esri-key. `eigen.csv`: eigen plekken (land, stad, water, monument of natuur), die gaan voor. lat/lng mag leeg.
- Eerste keer: `py generate.py --vandaag`, open daarna `/?reset`.
- Publiceren: alle .html-, .js-, .json- en .geojson-bestanden.
- Extra data: Wikidata (CC0), OpenStreetMap (ODbL).

## Versie 3
- `bekend.csv`: makkelijke plekken. `EASY = False` in generate.py trekt weer uit GeoNames/Wikidata.
- `py generate.py --opnieuw` maakt vandaag en alle latere dagen opnieuw.
- Grenzen uit: `const SHOW_BORDERS = false;` in config.js.
