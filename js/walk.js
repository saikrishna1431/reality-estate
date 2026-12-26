// Tap or click to walk: a short route around walls and furniture to the spot you picked, or as near as you can get.
// free(x, z) says whether you can stand there; cell = grid step in metres; cap = most cells looked at
export function route(free, x0, z0, x1, z1, cell, cap = 9000) {
  const K = (i, j) => (i + 4096) * 8192 + j + 4096, h = (i, j) => Math.hypot(i * cell + x0 - x1, j * cell + z0 - z1), seen = new Map(), heap = [], memo = new Map();
  const ok = (i, j) => { const k = K(i, j); let v = memo.get(k); if (v === undefined) memo.set(k, v = i === 0 && j === 0 || free(x0 + i * cell, z0 + j * cell)); return v; };
  const push = n => { let c = heap.push(n) - 1; while (c) { const p = c - 1 >> 1; if (heap[p].f <= n.f) break; heap[c] = heap[p]; c = p; } heap[c] = n; };
  const pop = () => { const t = heap[0], n = heap.pop(); if (heap.length) { let c = 0; for (; ;) { let m = c * 2 + 1; if (m >= heap.length) break; if (m + 1 < heap.length && heap[m + 1].f < heap[m].f) m++; if (heap[m].f >= n.f) break; heap[c] = heap[m]; c = m; } heap[c] = n; } return t; };
  const s = { i: 0, j: 0, g: 0, h: h(0, 0), p: null }; s.f = s.h; seen.set(K(0, 0), s); push(s); let best = s, n = 0;
  while (heap.length && n++ < cap) {
    const c = pop(); if (c.done) continue; c.done = true; if (c.h < best.h) best = c; if (c.h < cell * .75) break;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) {
      if (!a && !b || !ok(c.i + a, c.j + b) || a && b && !(ok(c.i + a, c.j) && ok(c.i, c.j + b))) continue; const i = c.i + a, j = c.j + b, k = K(i, j), g = c.g + Math.hypot(a, b) * cell, o = seen.get(k); if (o && o.g <= g + 1e-6) continue; const e = { i, j, g, h: h(i, j), p: c }; e.f = g + e.h * 1.05; seen.set(k, e); push(e);
    }
  }
  const P = []; for (let c = best; c; c = c.p) P.unshift([x0 + c.i * cell, z0 + c.j * cell]); if (best.h < cell * 1.5 && free(x1, z1)) P.push([x1, z1]);
  const clear = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.ceil(l / (cell * .5)); for (let i = 1; i < m; i++) if (!free(a[0] + (b[0] - a[0]) * i / m, a[1] + (b[1] - a[1]) * i / m)) return false; return true; };
  const out = []; for (let a = 0; a < P.length - 1;) { let b = Math.min(P.length - 1, a + 60); while (b > a + 1 && !clear(P[a], P[b])) b--; out.push(P[b]); a = b; } return out;
}
