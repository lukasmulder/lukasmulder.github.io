const $ = id => document.getElementById(id);
const today = new Intl.DateTimeFormat('sv-SE', {timeZone: 'Europe/Amsterdam'}).format(new Date());
const RECORDS = 'speldenbol-records', START = 'speldenbol-start';
const load = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const save = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} };

const map = L.map('map', {minZoom: 1, maxZoom: 19, zoomSnap: .5,
  maxBounds: [[-85, -1e7], [85, 1e7]], worldCopyJump: true}).setView([25, 10], 1.5);
map.attributionControl.addAttribution('Natural Earth · GeoNames · Wikidata · © OpenStreetMap');
if (ESRI_KEY) {
  L.tileLayer('https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?token=' + ESRI_KEY,
    {maxNativeZoom: 18, maxZoom: 19, 
     attribution: 'Powered by Esri · Esri, Maxar, Earthstar Geographics, and the GIS User Community'}).addTo(map);
} else {
  L.tileLayer('https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg',
    {maxNativeZoom: 8, maxZoom: 19, attribution: 'Beeld: NASA GIBS'}).addTo(map);
}
const layer = L.layerGroup().addTo(map);

const pinIcon = color => L.divIcon({className: 'pin', iconSize: [28, 42], iconAnchor: [14, 41],
  html: `<svg viewBox="0 0 28 42" width="28" height="42"><path d="M14 18V41" stroke="#ddd" stroke-width="2.5"/>
    <circle cx="14" cy="12" r="11" fill="${color}"/><circle cx="10" cy="8" r="3.5" fill="#fff9"/></svg>`});
const RED = '#e5262f', YELLOW = '#ffd400';
const COPIES = [-720, -360, 0, 360, 720]; // wereldkopieën voor eindeloos scrollen
const putPin = (at, color) => L.marker(at, {icon: pinIcon(color), interactive: false}).addTo(layer);

const score = km => Math.round(1000 * Math.exp(-km / 1500));
const square = p => p === 1000 ? '🟦' : p >= 800 ? '🟩' : p >= 500 ? '🟨' : p >= 200 ? '🟧' : '🟥';

// puzzle = {id: datum, number, places}. Oefenmodus en archief kunnen play() hergebruiken.
let puzzle, pin = null, state = 'loading';
const done = () => load(RECORDS, []).filter(r => r.d === puzzle.id);
const total = () => done().reduce((a, r) => a + r.score, 0);
const button = (text, enabled = true) => { $('button').textContent = text; $('button').disabled = !enabled; };
const show = (question, info, status = `Ronde ${Math.min(done().length + 1, 5)}/5, ${total()} punten`) => {
  $('question').textContent = question; $('info').textContent = info; $('status').textContent = status;
  map.invalidateSize();
};

function play(p) {
  puzzle = p;
  const i = done().length;
  if (i >= 5) finish();
  else if (i || load(START, {}).d === p.id) ask();
  else { state = 'start'; show('Klaar voor de vijf van vandaag?', 'De tijd loopt zodra je de vraag ziet.'); button('Start'); }
}

function ask() {
  const i = done().length, place = puzzle.places[i], started = load(START, {});
  if (started.d !== puzzle.id || started.i !== i) save(START, {d: puzzle.id, i, t: Date.now()});
  layer.clearLayers(); pin = null; state = 'ask';
  map.setView([25, 10], 1.5);
  const [label, icon] = CATEGORIES[place.cat];
  show(`Waar ligt ${place.name}?`, `${icon} ${label}: tik op de kaart om te prikken.`);
  button('Bevestig gok', false);
}

function confirmGuess() {
  const i = done().length, place = puzzle.places[i], g = pin.wrap();
  const s = Math.round((Date.now() - load(START, {}).t) / 1000);
  const {km, at} = nearest(g, place), pts = score(km);
  save(RECORDS, [...load(RECORDS, []), {d: puzzle.id, i, cat: place.cat, name: place.name, score: pts, km: Math.round(km), s}]);
  layer.clearLayers();
  const bounds = L.latLngBounds([g]);
  if (place.geom) bounds.extend(drawArea(place.geom, g));
  putPin(g, RED);
  if (km > 0) {
    const end = [at.lat, at.lng + 360 * Math.round((g.lng - at.lng) / 360)];
    L.polyline([g, end], {color: '#fff', dashArray: '5 7'}).addTo(layer);
        bounds.extend(end);
  }
  if (!place.geom) putPin([place.lat, place.lng + 360 * Math.round((g.lng - place.lng) / 360)], YELLOW);
  map.fitBounds(bounds, {padding: [40, 40], maxZoom: place.geom ? 12 : 8});
  state = 'reveal';
  show(place.name, `${km ? `${Math.round(km).toLocaleString('nl-NL')} km ernaast` : 'Raak!'}: ${pts} punten in ${s} s`,
    `Ronde ${i + 1}/5, ${total()} punten`);
  button(i === 4 ? 'Bekijk resultaat' : 'Volgende ronde');
  if (pts === 1000) celebrate('Perfecte score!', 90);
  else if (pts >= 700 && s <= 15) celebrate('Vliegensvlug!', 30);
}
// Tekent het gebied op elke wereldkopie en geeft de grenzen bij de gok terug
function drawArea({type, coordinates}, g) {
  const lines = type === 'Polygon' || type === 'MultiLineString' ? coordinates
    : type === 'MultiPolygon' ? coordinates.flat() : [coordinates];
  const area = type.includes('Polygon');
  const xs = lines.flat().map(p => p[0]), min = Math.min(...xs), max = Math.max(...xs);
  const wholeWorld = max - min > 359;
  const shift = wholeWorld ? 0 : 360 * Math.round((g.lng - (min + max) / 2) / 360);
  const style = {color: '#ffd400', weight: 3, interactive: false};
  for (const copy of COPIES) {
    const ll = ([x, y]) => [y, x + copy];
    if (area) {
      const polys = type === 'Polygon' ? [coordinates] : coordinates;
      L.polygon(polys.map(rings => rings.map(r => r.map(ll))), {...style, stroke: false, fillOpacity: .3}).addTo(layer);
    }
    if (wholeWorld && area) continue; // hele breedte: zonder rand
    // Rand zonder de naden op de datumgrens
    const parts = [];
    for (const line of lines) {
      let part = [];
      line.forEach((p, i) => {
        if (i && area && isSeam(line[i - 1], p)) { parts.push(part); part = []; }
        part.push(ll(p));
      });
      parts.push(part);
    }
    L.polyline(parts, style).addTo(layer);
  }
  const ys = lines.flat().map(p => p[1]);
  return L.latLngBounds([Math.min(...ys), min + shift], [Math.max(...ys), max + shift]);
}

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
function effect(html, frames, options, cls = '') {
  const el = document.body.appendChild(document.createElement('div'));
  el.className = 'fx ' + cls; el.innerHTML = html;
  el.animate(calm ? [{opacity: 1}, {opacity: 1}] : frames, {fill: 'forwards', ...options}).onfinish = () => el.remove();
}
function celebrate(text, amount) {
  effect(`<div class="shout">${text}</div>`,
    [{opacity: 0}, {opacity: 1, offset: .15}, {opacity: 1, offset: .8}, {opacity: 0}], {duration: 1800});
  if (calm) return;
  for (let i = 0; i < amount; i++) {
    const a = Math.random() * 2 * Math.PI, r = 80 + Math.random() * 220;
    effect('📍', [{transform: 'none'}, {transform: `translate(${Math.cos(a) * r}px,${Math.sin(a) * r}px) rotate(${a * 90}deg)`, opacity: 0}],
      {duration: 900 + Math.random() * 900, easing: 'ease-out'});
  }
}

function finish() {
  state = 'finished';
  layer.clearLayers();
  const mine = done();
  show(`${total()} / 5000 punten`, mine.map(r => square(r.score)).join(''), `Dag ${puzzle.number}`);
  const table = document.createElement('div');
  table.id = 'scores';
  mine.forEach((r, i) => [`${i + 1}. ${r.name}`, `${r.score}/1000`].forEach(text => {
    table.appendChild(document.createElement('span')).textContent = text;
  }));
  $('info').append(document.createElement('br'), table);
  button('Deel resultaat');
  map.invalidateSize();
}

async function share() {
  const mine = done();
  const hasTime = mine.every(r => r.s != null);
  const totalSeconds = hasTime ? mine.reduce((a, r) => a + r.s, 0) : null;

  const rounds = mine
    .map(r => `${CATEGORIES[r.cat][1]} ${square(r.score)}${r.score}`)
    .join('\n');

  const url = `${location.origin}${location.pathname}`.replace(/^https?:\/\//, '');

  const summaryLine = hasTime
    ? `🏁 ${total()}/5000  ⏱️ ${totalSeconds} s`
    : `🏁 ${total()}/5000`;  const text = [ `📍 Speldenbol #${puzzle.number}`,
    '',
    rounds,
    '',
    summaryLine,
    url
  ].join('\n');

  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({text});
    else { await navigator.clipboard.writeText(text); button('Gekopieerd'); }
  } catch (e) {
    if (e.name !== 'AbortError') prompt('Kopieer je resultaat:', text);
  }
}

map.on('click', e => {
  if (state !== 'ask') return;
  layer.clearLayers();
  pin = e.latlng;
  putPin(pin, RED);
  $('button').disabled = false;
});
$('button').onclick = () => {
  if (state === 'start') ask();
  else if (state === 'ask') confirmGuess();
  else if (state === 'reveal') done().length < 5 ? ask() : finish();
  else if (state === 'finished') share();
};
$('statsLink').onclick = e => { e.preventDefault(); $('statsBody').innerHTML = statsHtml(load(RECORDS, [])); $('stats').showModal(); };
$('close').onclick = () => $('stats').close();

// Neem dagen uit de vorige versie mee in de statistieken (zonder tijd)
function migrate(days) {
  for (const key of Object.keys(localStorage)) {
    const d = key.match(/^speldenbol-(\d{4}-\d\d-\d\d)$/)?.[1];
    if (!d || !days[d] || days[d][0].cat || load(RECORDS, []).some(r => r.d === d)) continue;
    save(RECORDS, [...load(RECORDS, []), ...load(key, []).map((g, i) => {
      const km = haversine(g, days[d][i]);
      return {d, i, cat: 'stad', name: days[d][i].name, score: score(km), km: Math.round(km), s: null};
    })]);
  }
}

async function getJson(url) {
  const r = await fetch(url, {cache: 'no-cache'});
  if (!r.ok) throw new Error(url);
  return r.json();
}

Promise.all([getJson('days.json'), getJson('countries.geojson')]).then(([data, borders]) => {
  // Vectorgrenzen herhalen niet vanzelf: teken ook een kopie links en rechts
  const borderLayer = L.layerGroup(COPIES.map(shift => L.geoJSON(borders, {interactive: false,
    coordsToLatLng: ([lng, lat]) => L.latLng(lat, lng + shift),
    style: {color: '#fff', weight: .8, opacity: .6, fill: false}})));
  const bordersOn = typeof SHOW_BORDERS === 'undefined' || SHOW_BORDERS;
  if (bordersOn) borderLayer.addTo(map);
  // De grenzen zijn te grof om ver ingezoomd te tonen
  map.on('zoomend', () => map.getZoom() > 7 || !bordersOn ? borderLayer.remove() : borderLayer.addTo(map));
  map.invalidateSize();
  if (location.hostname === 'localhost' && location.search === '?reset') {
    save(RECORDS, load(RECORDS, []).filter(r => r.d !== today));
    localStorage.removeItem(START); localStorage.removeItem('speldenbol-' + today);
  }
  migrate(data.days);
  const places = data.days[today];
  if (!places) return show('Geen puzzel voor vandaag', 'Draai generate.py en zet days.json online.', '');
  places.forEach(p => p.cat ||= 'stad');
  play({id: today, number: Math.round((Date.parse(today) - Date.parse(data.start)) / 864e5) + 1, places});
}).catch(e => {
  console.error(e);
  $('question').textContent = 'Laden mislukt';
  $('info').textContent = 'Controleer of generate.py is gedraaid en open de pagina via een webserver.';
});
