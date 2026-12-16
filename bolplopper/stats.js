// Statistieken. Nieuwe toevoegen: zet een {title, html(records, days)} in STATS.
const CATEGORIES = {land: ['Land', '🌍'], stad: ['Stad', '🏙️'], monument: ['Monument', '🗼'], water: ['Water', '🌊'],
  natuur: ['Natuur', '🏔️']};
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
const variance = a => mean(a.map(x => (x - mean(a)) ** 2));
const nl = x => Math.round(x).toLocaleString('nl-NL');

// Alleen volledig gespeelde dagen; tijd is null als die niet is gemeten
function perDay(records) {
  const days = {};
  records.forEach(r => (days[r.d] ||= []).push(r));
  return Object.keys(days).sort().filter(d => days[d].length === 5).map(d => ({d,
    score: days[d].reduce((a, r) => a + r.score, 0),
    s: days[d].every(r => r.s != null) ? days[d].reduce((a, r) => a + r.s, 0) : null}));
}
// Lijngrafiek met assen. De y-as zoomt in op jouw bereik.
function chart(points) {  // points: [{d: datum, v: waarde}]
  if (!points.length) return '<p>Nog geen gegevens.</p>';
  const vs = points.map(p => p.v), min = Math.min(...vs), max = Math.max(...vs);
  const margin = (max - min) * .15 || Math.max(max * .1, 1);
  const lo = Math.max(0, min - margin), hi = max + margin;
  const [left, right, top, bottom] = [36, 294, 8, 112];  // plotgebied in een viewBox van 300 x 130
  const n = points.length;
  const x = i => n > 1 ? left + i * (right - left) / (n - 1) : (left + right) / 2;
  const y = v => bottom - (v - lo) / (hi - lo) * (bottom - top);
  const date = d => new Date(d + 'T12:00:00').toLocaleDateString('nl-NL', {day: 'numeric', month: 'short'});
  const text = (tx, ty, anchor, label) =>
    `<text x="${tx}" y="${ty}" text-anchor="${anchor}" font-size="9" fill="currentColor" opacity=".7">${label}</text>`;
  const grid = [0, 1, 2, 3].map(k => lo + (hi - lo) * k / 3).map(v =>
    `<line x1="${left}" x2="${right}" y1="${y(v)}" y2="${y(v)}" stroke="currentColor" opacity=".15"/>` +
    text(left - 4, y(v) + 3, 'end', nl(v))).join('');
  const ticks = [...new Set([0, Math.floor((n - 1) / 2), n - 1])].map(i =>
    text(x(i), bottom + 14, n === 1 ? 'middle' : i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle', date(points[i].d))).join('');
  const line = points.map((p, i) => [x(i), y(p.v)]);
  return `<svg viewBox="0 0 300 130">${grid}<line x1="${left}" x2="${left}" y1="${top}" y2="${bottom}" stroke="currentColor" opacity=".4"/>` +
    `<polyline points="${line.join(' ')}" fill="none" stroke="currentColor" stroke-width="2"/>` +
    line.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="3" fill="currentColor"/>`).join('') + ticks + '</svg>';
}
const summary = (a, unit) => a.length
  ? `<p>Gemiddeld ${nl(mean(a))}${unit}, variantie ${nl(variance(a))} (σ ${nl(Math.sqrt(variance(a)))})</p>` : '';

const STATS = [
  {title: 'Score per dag', html: (r, days) => chart(days.map(x => ({d: x.d, v: x.score}))) + summary(days.map(x => x.score), ' punten')},
  {title: 'Tijd per dag (seconden)', html: (r, days) => {
    const t = days.filter(x => x.s != null);
    return chart(t.map(x => ({d: x.d, v: x.s}))) + summary(t.map(x => x.s), ' s');
  }},
  {title: 'Per categorie', html: r => '<table><tr><th></th><th>Score</th><th>Variantie</th><th>Tijd</th><th>Var.</th></tr>' +
    Object.entries(CATEGORIES).map(([cat, [label, icon]]) => {
      const mine = r.filter(x => x.cat === cat);
      const s = mine.map(x => x.score), t = mine.filter(x => x.s != null).map(x => x.s);
      return `<tr><td>${icon} ${label}</td><td>${s.length ? nl(mean(s)) : '-'}</td><td>${s.length ? nl(variance(s)) : '-'}</td>` +
        `<td>${t.length ? nl(mean(t)) + ' s' : '-'}</td><td>${t.length ? nl(variance(t)) : '-'}</td></tr>`;
    }).join('') + '</table>'},
];
const statsHtml = records => {
  const days = perDay(records);
  return `<p>${days.length} dagen gespeeld</p>` +
    STATS.map(s => `<h2>${s.title}</h2>${s.html(records, days)}`).join('');
};
