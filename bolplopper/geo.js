// Afstand van een gok tot een plek. Binnen een gebied = 0 km.
// De marge van 1 km zit al in de gebieden zelf (zie pad() in generate.py).
function haversine(a, b) {
  const r = Math.PI / 180;
  const h = Math.sin((b.lat - a.lat) * r / 2) ** 2 +
    Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lng - a.lng) * r / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
const wrap = d => ((d + 540) % 360 + 360) % 360 - 180;

// Randen op de datumgrens of de pool zijn geen echte grenzen
const isSeam = (a, b) => Math.abs(a[0]) > 179.99 && Math.abs(b[0]) > 179.99 ||
  Math.abs(a[1]) > 89.99 && Math.abs(b[1]) > 89.99;

function nearest(g, place) {
  if (!place.geom) {
    // Punt met 'raak'-straal: binnen place.tol km is een perfecte score
    const d = haversine(g, place), tol = place.tol || 0;
    if (d <= tol) return {km: 0, at: g};
    const f = tol / d;
    return {km: d - tol, at: {lat: place.lat + (g.lat - place.lat) * f, lng: place.lng + wrap(g.lng - place.lng) * f}};
  }
  const {type, coordinates: c} = place.geom;
  const area = type.includes('Polygon');
  const lines = type === 'Polygon' || type === 'MultiLineString' ? c
    : type === 'MultiPolygon' ? c.flat() : [c];
  const k = Math.cos(g.lat * Math.PI / 180);
  const gx = wrap(g.lng);
  let inside = false, best = Infinity, at;
  for (const line of lines) {
    for (let i = 1; i < line.length; i++) {
      // Lokaal plat vlak met de gok in de oorsprong
      const [x1, y1] = line[i - 1], [x2, y2] = line[i];
      const dx = wrap(x1 - g.lng), ex = x2 - x1;
      const ax = dx * k, ay = line[i - 1][1] - g.lat, vx = ex * k, vy = line[i][1] - line[i - 1][1];
      if (area && (y1 > g.lat) !== (y2 > g.lat) && x1 + (g.lat - y1) * ex / (y2 - y1) > gx) inside = !inside;
      if (isSeam(line[i - 1], line[i])) continue;
      const t = Math.max(0, Math.min(1, -(ax * vx + ay * vy) / (vx * vx + vy * vy || 1)));
      const d = (ax + t * vx) ** 2 + (ay + t * vy) ** 2;
      if (d < best) { best = d; at = {lat: g.lat + ay + t * vy, lng: g.lng + dx + t * ex}; }
    }
  }
  const km = haversine(g, at);
  return inside ? {km: 0, at: g} : {km, at};
}
if (typeof module !== 'undefined') module.exports = {nearest, isSeam};
