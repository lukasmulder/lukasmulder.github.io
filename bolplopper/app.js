const $ = id => document.getElementById(id);
// Nieuwe puzzel om RESET_HOUR uur Nederlandse tijd (zie config.js)
const delay = typeof RESET_HOUR === 'undefined' ? 0 : RESET_HOUR;
const today = new Intl.DateTimeFormat('sv-SE', {timeZone: 'Europe/Amsterdam'}).format(new Date(Date.now() - delay * 36e5));
const RECORDS = 'bolplopper-records', START = 'bolplopper-start';
const load = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const save = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} };
// Resultaten uit de tijd dat het spel nog Speldenbol heette
try {
  for (const k of ['records', 'start']) {
    const old = localStorage.getItem('speldenbol-' + k);
    if (old && !localStorage.getItem('bolplopper-' + k)) localStorage.setItem('bolplopper-' + k, old);
  }
} catch {}

const map = L.map('map', {preferCanvas: true, minZoom: 1, maxZoom: 19, zoomSnap: .5,
  maxBounds: [[-85, -1e7], [85, 1e7]], worldCopyJump: true}).setView([25, 10], 1.5);
map.attributionControl.addAttribution('Natural Earth · OpenStreetMap');
if (ESRI_KEY) {
  L.tileLayer('https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?token=' + ESRI_KEY,
    {maxNativeZoom: 18, maxZoom: 19,
     attribution: 'Powered by Esri · Esri, Maxar, Earthstar Geographics, and the GIS User Community'}).addTo(map);
} else {
  L.tileLayer('https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg',
    {maxNativeZoom: 8, maxZoom: 19, attribution: 'Beeld: NASA GIBS'}).addTo(map);
}
const layer = L.layerGroup().addTo(map);

const pinIcon = (color, label = '') => L.divIcon({className: 'pin', iconSize: [28, 42], iconAnchor: [14, 41],
  html: `<svg viewBox="0 0 28 42" width="28" height="42"><path d="M14 18V41" stroke="#ddd" stroke-width="2.5"/>
    <circle cx="14" cy="12" r="11" fill="${color}"/><circle cx="10" cy="8" r="3.5" fill="#fff9"/>${label
      ? `<text x="14" y="16" text-anchor="middle" font-size="11" font-family="sans-serif">${label}</text>` : ''}</svg>`});
const RED = '#e5262f', YELLOW = '#ffd400';
const COPIES = [-720, -360, 0, 360, 720]; // wereldkopieën voor eindeloos scrollen
const putPin = (at, color, label) => L.marker(at, {icon: pinIcon(color, label), interactive: false}).addTo(layer);

const score = km => Math.round(1000 * Math.exp(-km / 1500));
const square = p => p === 1000 ? '🟦' : p >= 800 ? '🟩' : p >= 500 ? '🟨' : p >= 200 ? '🟧' : '🟥';
const withArticle = p => (p.art ? p.art + ' ' : '') + p.name;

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
  else {
    state = 'start';
    show('Klaar voor de vijf van vandaag?', Object.values(CATEGORIES).map(c => c[1]).join(' '));
    button('Start');
  }
}

function ask() {
  const i = done().length, place = puzzle.places[i], started = load(START, {});
  if (started.d !== puzzle.id || started.i !== i) save(START, {d: puzzle.id, i, t: Date.now()});
  layer.clearLayers(); pin = null; state = 'ask';
  map.setView([25, 10], 1.5);
  const [label, icon] = CATEGORIES[place.cat];
  show(`Waar ligt ${withArticle(place)}?`, `${icon} ${label}: tik op de kaart om te prikken.`);
  button('Bevestig gok', false);
}

function confirmGuess() {
  const i = done().length, place = puzzle.places[i], g = pin.wrap();
  const s = Math.round((Date.now() - load(START, {}).t) / 1000);
  const {km} = nearest(g, place), pts = score(km);
  save(RECORDS, [...load(RECORDS, []), {d: puzzle.id, i, cat: place.cat, name: place.name, score: pts,
    km: Math.round(km), s, g: [+g.lat.toFixed(4), +g.lng.toFixed(4)]}]);
  layer.clearLayers();
  map.fitBounds(drawRound(place, g), {padding: [40, 40], maxZoom: 12});
  state = 'reveal';
  const title = withArticle(place);
  show(title[0].toUpperCase() + title.slice(1),
    `${km ? `${Math.round(km).toLocaleString('nl-NL')} km ernaast` : 'Raak!'}: ${pts} punten`, `Ronde ${i + 1}/5, ${total()} punten`);
  button(i === 4 ? 'Bekijk resultaat' : 'Volgende ronde');
  if (pts === 1000) celebrate('Perfecte score!', 90);
  else if (pts >= 700 && s <= 15) celebrate('Vliegensvlug!', 30);
}

// Tekent één ronde: de plek (gebied en/of gele speld), jouw gok (rode speld) en de lijn ertussen
function drawRound(place, g, label = '') {
  const bounds = L.latLngBounds([]), near = g || {lat: 0, lng: place.lng ?? 0};
  if (place.geom) bounds.extend(drawArea(place.geom, near));
  if (place.lat !== undefined) {  // een punt: gebied is de marge rond de speld
    const at = [place.lat, place.lng + 360 * Math.round((near.lng - place.lng) / 360)];
    putPin(at, YELLOW, label);
    bounds.extend(at);
  }
  if (g) {
    const {km, at} = nearest(g, place);
    if (km > 0) {
      const end = [at.lat, at.lng + 360 * Math.round((g.lng - at.lng) / 360)];
      L.polyline([g, end], {color: '#fff', dashArray: '5 7'}).addTo(layer);
      bounds.extend(end);
    }
    putPin(g, RED, label);
    bounds.extend(g);
  }
  return bounds;
}

// Tekent het gebied op elke wereldkopie en geeft de grenzen bij de gok terug
function drawArea({type, coordinates}, g) {
  const lines = type === 'Polygon' ? coordinates : type === 'MultiPolygon' ? coordinates.flat() : [coordinates];
  const xs = lines.flat().map(p => p[0]), min = Math.min(...xs), max = Math.max(...xs);
  const wholeWorld = max - min > 359;
  const shift = wholeWorld ? 0 : 360 * Math.round((g.lng - (min + max) / 2) / 360);
  const style = {color: YELLOW, weight: 3, interactive: false};
  const polys = type === 'Polygon' ? [coordinates] : coordinates;
  for (const copy of COPIES) {
    const ll = ([x, y]) => [y, x + copy];
    L.polygon(polys.map(rings => rings.map(r => r.map(ll))), {...style, stroke: false, fillOpacity: .3}).addTo(layer);
    if (wholeWorld) continue; // hele breedte: zonder rand
    // Rand zonder de naden op de datumgrens
    const parts = [];
    for (const line of lines) {
      let part = [];
      line.forEach((p, i) => {
        if (i && isSeam(line[i - 1], p)) { parts.push(part); part = []; }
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
  show(`${total()} / 5000 punten`, '', `Dag ${puzzle.number}`);
  const table = $('info').appendChild(document.createElement('div'));
  table.id = 'scores';
  mine.forEach(r => [CATEGORIES[r.cat][1], square(r.score), r.score].forEach(text => {
    table.appendChild(document.createElement('span')).textContent = text;
  }));
  if (mine.every(r => r.s != null)) {
    $('info').appendChild(document.createElement('div')).className = 'time';
    $('info').lastChild.textContent = `⏱️ ${mine.reduce((a, r) => a + r.s, 0)} s`;
  }
  button('Deel resultaat');
  map.invalidateSize();
  // Alle rondes op één kaart; oudere resultaten hebben geen opgeslagen gok (r.g)
  const bounds = L.latLngBounds([]);
  mine.forEach(r => bounds.extend(drawRound(puzzle.places[r.i], r.g && {lat: r.g[0], lng: r.g[1]}, CATEGORIES[r.cat][1])));
  if (bounds.isValid()) map.fitBounds(bounds, {padding: [30, 30], maxZoom: 6});
}

async function share() {
  const mine = done(), secs = mine.reduce((x, r) => x + r.s, 0);
  const link = location.host + location.pathname.replace(/(index\.html)?\/?$/, '');
  const pad = n => String(n).padStart(4, '\u2007'); // cijfers onder elkaar
  await copy([`📍 Bolplopper #${puzzle.number}`, '',
    ...mine.map(r => `${CATEGORIES[r.cat][1]} ${square(r.score)} ${pad(r.score)}`), '',
    `🏁 ${total()}/5000${mine.every(r => r.s != null) ? `  ⏱️ ${secs} s` : ''}`, link].join('\n'));
}

async function copy(text) {
  try { await navigator.clipboard.writeText(text); }
  catch {
    // Reserve voor http en browsers zonder klembord-API
    const box = document.body.appendChild(document.createElement('textarea'));
    box.value = text;
    box.select();
    const ok = document.execCommand('copy');
    box.remove();
    if (!ok) return prompt('Kopieer je resultaat:', text);
  }
  button('Gekopieerd');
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

async function getJson(url) {
  const r = await fetch(url, {cache: 'no-cache'});
  if (!r.ok) throw new Error(url);
  return r.json();
}

// Alleen de puzzel van vandaag wordt geladen: days/<datum>.json
Promise.all([getJson('days/index.json'), getJson(`days/${today}.json`).catch(() => null), getJson('borders.geojson')])
.then(([index, places, borders]) => {
  const parts = [];  // grenslijnen, zonder randen op de datumgrens
  for (const f of borders.features) {
    const {type, coordinates: c} = f.geometry;
    for (const line of type === 'LineString' ? [c] : c) {
      let part = [];
      line.forEach((p, i) => {
        if (i && isSeam(line[i - 1], p)) { parts.push(part); part = []; }
        part.push(p);
      });
      parts.push(part);
    }
  }
  const lineWidth = () => Math.min(4, .2 + map.getZoom() * .5);  // dikker bij inzoomen
  const bordersOn = typeof SHOW_BORDERS === 'undefined' || SHOW_BORDERS;
  const copies = [-360, 0, 360].map(shift => ({shift, layer: L.polyline(
    parts.map(p => p.map(([x, y]) => [y, x + shift])),
    {interactive: false, color: '#fff', weight: lineWidth(), opacity: .85, smoothFactor: .5})}));
  // Teken alleen de wereldkopieën die in beeld zijn: dat is veel sneller
  const syncBorders = () => {
    const view = map.getBounds();
    copies.forEach(({shift, layer}) => {
      const visible = bordersOn && view.getEast() > shift - 180 && view.getWest() < shift + 180;
      if (visible && !map.hasLayer(layer)) layer.addTo(map);
      if (!visible && map.hasLayer(layer)) layer.remove();
      if (visible) layer.setStyle({weight: lineWidth()});
    });
  };
  map.on('moveend zoomend', syncBorders);
  syncBorders();
  map.invalidateSize();
  if (location.hostname === 'localhost' && location.search === '?reset' && (typeof ALLOW_RESET === 'undefined' || ALLOW_RESET)) {
    save(RECORDS, load(RECORDS, []).filter(r => r.d !== today));
    localStorage.removeItem(START);
  }
  if (!places) return show('Geen puzzel voor vandaag', 'Draai generate.py en zet de map days online.', '');
  play({id: today, number: Math.round((Date.parse(today) - Date.parse(index.start)) / 864e5) + 1, places});
}).catch(e => {
  console.error(e);
  $('question').textContent = 'Laden mislukt';
  $('info').textContent = 'Controleer of generate.py is gedraaid en open de pagina via een webserver.';
});
