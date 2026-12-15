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
function chart(values) {
  if (!values.length) return '<p>Nog geen gegevens.</p>';
  const max = Math.max(...values, 1);
  const pts = values.map((v, i) => [values.length > 1 ? 4 + i * 292 / (values.length - 1) : 150, 84 - v / max * 72]);
  return `<svg viewBox="0 0 300 90"><polyline points="${pts.join(' ')}" fill="none" stroke="currentColor" stroke-width="2"/>` +
    pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="3" fill="currentColor"/>`).join('') +
    `</svg><p>hoogste: ${nl(max)}</p>`;
}
const summary = (a, unit) => a.length
  ? `<p>Gemiddeld ${nl(mean(a))}${unit}, variantie ${nl(variance(a))} (σ ${nl(Math.sqrt(variance(a)))})</p>` : '';

const STATS = [
  {title: 'Score per dag', html: (r, days) => chart(days.map(x => x.score)) + summary(days.map(x => x.score), ' punten')},
  {title: 'Tijd per dag (seconden)', html: (r, days) => {
    const t = days.filter(x => x.s != null).map(x => x.s);
    return chart(t) + summary(t, ' s');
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
