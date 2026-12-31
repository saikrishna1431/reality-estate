// Settings of this project for the view from above.  Positions come from the drawings (data/community.json).
const I = 'The design here is illustrative.';
const box = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]];
export default {
  key: 'b3d', title: 'The building from above', head: 'The building from above', sub: '69 homes on nine floors', intro: 'Look at the building and its plot from the air, fly to any spot, find a home and open its floor.',
  notice: 'Independent demo rebuilt from the plans. Not affiliated with, or approved by, the developer or architect. Not for purchase decisions.',
  around: true, pad: .7, expose: .84, near: 7, far: 420, box: [-60, -80, 110, 120], bush: [170, 420], mapZoom: 3.4, walkFrom: 0, home: { n: 1, f: 5, i: 1 },
  start: { t: [36, 13, 22], az: -48, el: 27, d: 152 }, land: { t: [38, 0, 22], az: -38, el: 46, d: 122 },
  places(D, T) {
    const b = T.towers[0].box, q = D.plot, P = i => D.places[i], out = [], y = 38.2;
    out.push({ g: 'Arrival', n: 'Road No. 12', line: 'The street in front of the building.', poly: box(-34, -20, -22, 62), walk: P(0), pri: 2, v: { t: [-28.5, 2, 14], az: 0, el: 25, d: 82 } });
    out.push({ g: 'Arrival', n: 'Entrance porch', line: 'Where you arrive at the lobby. ' + I, poly: box(-11, 24, 1, 38), walk: P(1), pri: 4, v: { t: [-3, 3, 31], az: -62, el: 22, d: 42 } });
    out.push({ g: 'The building', n: 'The whole building', s: '69 homes', tower: 1, y, line: 'Ground floor for amenities, 69 homes on the nine floors above, terrace on top.', poly: box(b[0] - .6, b[1] - .6, b[2] + .6, b[3] + .6), pri: 5, v: { t: [40, 15, 21], az: -42, el: 20, d: 122 } });
    out.push({ g: 'The building', n: 'Roof terrace', y: 42, line: 'The open terrace above the ninth floor. ' + I, poly: box(b[0], b[1], b[2], b[3]), noWalk: true, quiet: true, v: { t: [40, 38, 21], az: -36, el: 46, d: 84 } });
    out.push({ g: 'Outside', n: 'North garden', line: 'Planted strip along the north side. ' + I, poly: box(12, q[1] + .6, 74, -.8), walk: P(2), pri: 2, far: 170, v: { t: [42, 2, -3], az: 184, el: 34, d: 72 } });
    out.push({ g: 'Outside', n: 'South garden', line: 'Planted strip along the south side. ' + I, poly: box(12, 43.2, 74, q[3] - .6), walk: P(3), pri: 2, far: 170, v: { t: [42, 2, 45], az: -4, el: 34, d: 72 } });
    out.push({ g: 'Outside', n: 'East drive', line: 'The way for cars behind the building.', poly: box(81.2, -6, 86.6, 48), walk: P(4), pri: 1, far: 170, v: { t: [83, 2, 21], az: 82, el: 38, d: 78 } });
    const am = { 0: 'Reception with seating.', 1: 'A place for coffee on the ground floor.', 2: 'Gym on the ground floor.', 3: 'Indoor games on the ground floor.', 4: 'Hall for gatherings.', 5: 'Indoor pool on the ground floor.', 6: 'Desks and a meeting room.', 7: 'Badminton court.' };
    for (const i of [0, 1, 2, 3, 4, 5, 6, 7]) out.push({ g: 'Inside, ground floor', n: 'Room ' + i, line: am[i], home: [1, 0, i], quiet: true, y: 4.4, az: [0, 1, 4, 5].includes(i) ? -30 : 205, el: 27 });
    return out;
  },
  tour: () => [
    { cap: '69 homes on nine floors', T: 6.5, v: { t: [36, 13, 22], az: -78, el: 25, d: 172 }, turn: 42, zoom: -.2 },
    { cap: 'Come in from Road No. 12', T: 7, path: [[[-52, 13, 2], [0, 6, 24]], [[-38, 6, 12], [0, 5, 28]], [[-27, 3, 21], [2, 4.5, 31]], [[-17, 2.4, 28], [4, 3.6, 31.4]]] },
    { cap: 'First the open plot', land: true, T: 5, v: { t: [38, 0, 22], az: -52, el: 45, d: 112 }, turn: 16, zoom: -.1 },
    { cap: 'Then see it built', grow: true, T: 8, v: { t: [38, 12, 22], az: -46, el: 26, d: 142 }, turn: 26, zoom: .06 },
    { cap: 'Open any floor to see the rooms', open: [1, 5, 1], T: 9, turn: 58, tilt: -8 },
    { cap: 'The pool on the ground floor', open: [1, 0, 5], T: 7, turn: -46, tilt: -6 },
    { cap: 'Up over the roof terrace', T: 6, v: { t: [40, 38, 21], az: -20, el: 38, d: 88 }, turn: -36 },
    { cap: 'What is free and what is sold (sample)', stat: true, T: 6, v: { t: [40, 17, 21], az: -30, el: 19, d: 116 }, turn: -26 },
    { cap: 'And the evening', time: 'evening', T: 8.5, v: { t: [38, 14, 22], az: -22, el: 18, d: 128 }, turn: -44, zoom: .1 },
  ],
  info: [
    ['Measured from the plans', ['The footprint, floor heights, 69 homes and their rooms come from the drawings. So do the plot, the drives and the gates.']],
    ['Estimated', ['Colours, materials, the porch design, planting, the roof equipment and everything outside the boundary are illustrative.']],
    ['Availability', ['The green and red colours use sample figures to show how it works. They are not real sales.']],
  ],
};
