// Settings of this project for the view from above.  Positions come from the master plan data (data/community.json).
const L = { t: 'Traced from the master plan', i: 'The design here is illustrative' };
const box = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]];
export default {
  key: 'k3d', title: 'The community from above', head: 'The community from above', sub: '13 towers and 119 villas', intro: 'Look at the whole community from the air, fly to any spot, find a home and open its floor.',
  notice: 'Independent demo rebuilt from the published brochure. Not affiliated with, or approved by, the developer or architect. Not for purchase decisions.',
  around: true, near: 14, far: 820, box: [-330, -240, 350, 280], bush: [170, 420], mapZoom: 1.5, walkFrom: 0, home: { n: 6, f: 20, i: 6 },
  start: { t: [5, 10, 5], az: 38, el: 30, d: 520 }, land: { t: [-20, 0, 60], az: 24, el: 42, d: 400 },
  places(D, T) {
    const P = n => D.places.find(p => p.n === n), V = D.villas, X = V.map(v => v[1]), Z = V.map(v => v[2]), out = [];
    out.push({ g: 'Arrival', n: 'Entrance gate', line: 'Where the main road enters. ' + L.i + '.', poly: box(280, 24, 300, 50), walk: P('Entrance plaza'), y: 9, pri: 5, v: { t: [288, 3, 37], az: 78, el: 20, d: 75 } });
    out.push({ g: 'Arrival', n: 'Entrance plaza', line: 'Paved forecourt with palms in front of the gate. ' + L.t + '.', poly: box(303, 16, 336, 58), walk: P('Entrance plaza'), quiet: true });
    out.push({ g: 'Homes', n: 'Villas', line: '119 villa plots between the lake and the entrance. ' + L.t + '.', villas: true, poly: box(Math.min(...X) - 9, Math.min(...Z) - 8, Math.max(...X) + 9, Math.max(...Z) + 8), walk: P('Villa street'), pri: 5, v: { t: [(Math.min(...X) + Math.max(...X)) / 2, 0, (Math.min(...Z) + Math.max(...Z)) / 2], az: 20, el: 40, d: 270 } });
    for (const t of T.towers) { const b = t.box; out.push({ g: 'Towers', n: 'Tower ' + t.n, tower: t.n, y: 131, line: `Ground plus 41 floors, ${t.units.length} homes on a typical floor.`, poly: box(b[0] - 1, b[1] - 1, b[2] + 1, b[3] + 1), pri: 3, v: { t: [(b[0] + b[2]) / 2, 60, (b[1] + b[3]) / 2], az: 32, el: 22, d: 262 } }); }
    for (const c of T.clubs) out.push({ g: 'Clubs and pools', n: c.name, hall: true, y: c.floors.length * 4.2 + 2, line: { Z: 'Clubhouse beside the long pool, with a gym. Traced from the club plans.', G: 'Clubhouse with badminton, squash and a pool terrace. Traced from the club plans.' }[c.id] || L.t, poly: c.hull, walk: P(c.name + ' entrance'), pri: 4, az: c.id === 'Z' ? 60 : 300 });
    for (const c of D.clubs) out.push({ g: 'Clubs and pools', n: c.n, hall: true, y: c.h, line: 'Clubhouse for the villas. The design is illustrative.', poly: c.p, pri: 2, far: 420 });
    for (const p of D.pools) out.push({ g: 'Clubs and pools', n: p.n, line: L.t + '.', poly: p.p, pri: 2, far: 420, el: 42, ...(p.n.startsWith('Olympic') ? { walk: P('Olympic pool and Club Zing'), line: '50 metres long, next to Club Zing. ' + L.t + '.' } : {}) });
    const cn = { tennis: 'Tennis court', basket: 'Basketball court' }, k = {}, all = D.courts.reduce((a, c) => (a[c.k] = (a[c.k] || 0) + 1, a), {}); for (const c of D.courts) { k[c.k] = (k[c.k] || 0) + 1; out.push({ g: 'Sport and play', n: cn[c.k] + (all[c.k] > 1 ? ' ' + k[c.k] : ''), line: L.t + '.', poly: box(...c.r), pri: 1, far: 300, el: 44 }); }
    for (const p of D.play) out.push({ g: 'Sport and play', n: p.n, line: L.t + '.', poly: p.p, pri: 2, far: 360, el: 40, az: 300 });
    out.push({ g: 'Gardens and lake', n: 'Central garden', line: 'Green heart between the towers. ' + L.t + '.', poly: box(-38, -100, 6, -62), walk: P('Central garden'), pri: 2, far: 420, el: 48 });
    out.push({ g: 'Gardens and lake', n: 'Lake', line: 'Mulagund Lake along the western edge. ' + L.t + '.', poly: D.lake, noTint: true, walk: P('Lake promenade'), pri: 4, v: { t: [-300, 0, 10], az: 62, el: 25, d: 330 } }); return out;
  },
  tour: (D, T) => [
    { cap: '13 towers and 119 villas', T: 6.5, v: { t: [5, 12, 5], az: 62, el: 26, d: 540 }, turn: -34, zoom: -.22 },
    { cap: 'Come in through the gate', T: 7.5, path: [[[372, 15, 47], [300, 4, 38]], [[330, 7, 42], [280, 4, 40]], [[306, 3.6, 41.6], [250, 4, 41]], [[288, 3.3, 41.6], [230, 5, 38]], [[262, 5, 38], [190, 9, 34]]] },
    { cap: 'First the open land, every plot numbered', land: true, T: 5.5, v: { t: [-60, 0, 70], az: 14, el: 44, d: 170 }, turn: 12, zoom: -.12 },
    { cap: 'Then see your home on it', grow: true, T: 8, v: { t: [-45, 14, 40], az: 26, el: 27, d: 235 }, turn: 18, zoom: .16 },
    { cap: 'Along the villa street', T: 6, path: [[[-67.8, 15, 150], [-67.8, 3, 90]], [[-67.8, 9, 100], [-67.8, 3, 40]], [[-67.8, 6, 55], [-67.8, 6, 0]]] },
    { cap: 'Open any floor to see the rooms', open: [6, 20, 6], T: 9, turn: 58, tilt: -8 },
    { cap: 'The long pool and the clubhouse', T: 6, clear: 22, v: { t: [104, 0, -86], az: 60, el: 50, d: 105 }, turn: -14, zoom: -.12 },
    { cap: 'What is free and what is sold (sample)', stat: true, T: 6.5, v: { t: [-20, 30, 20], az: 20, el: 32, d: 350 }, turn: 24, zoom: -.12 },
    { cap: 'And the evening', time: 'evening', T: 8.5, v: { t: [0, 20, 20], az: 40, el: 21, d: 430 }, turn: -44, zoom: -.2 },
  ],
  info: [
    ['Measured from the plans', ['Tower positions, 119 villa plots, roads, pools, courts and the lake edge come from the master plan. Home layouts come from the printed floor plans.']],
    ['Estimated', ['Building heights, facades, villa designs, roofs, gate, planting, cars and everything outside the boundary are illustrative.', 'Villa plot numbers and home numbers are ours. The plans do not number them. Plot sizes are measured from the plan and rounded.']],
    ['Availability', ['The green and red colours use sample figures to show how it works. They are not real sales.']],
  ],
};
