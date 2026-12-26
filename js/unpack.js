// Geometry in the published copy is compressed with meshoptimizer (pipeline/squeeze.mjs) and unpacked here by WebAssembly.
// Where a browser has no WebAssembly the same work is done by a slower plain script.  Out comes the exact layout the rest of the code expects.
let D = null;
const load = async () => { try { const m = (await import('./meshopt.js')).MeshoptDecoder; if (!m.supported) throw 0; await m.ready; unpack.by = 'wasm'; return m; } catch { unpack.by = 'js'; return (await import('./meshopt-js.js')).MeshoptDecoder; } };
export async function unpack(buf) {
  const src = new Uint8Array(buf), n = new DataView(buf).getUint32(4, true), H = JSON.parse(new TextDecoder().decode(src.subarray(8, 8 + n))), out = new Uint8Array(H.size), M = await (D ??= load()), t0 = performance.now(); let at = 8 + n;
  for (const [mode, len, count, stride, ...o] of H.s) {
    const s = src.subarray(at, at + len); at += len;
    if (mode === 0) { out.set(s, o[0]); continue; } const t = new Uint8Array(count * stride + 3 & ~3); M.decodeGltfBuffer(t, count, stride, s, mode === 3 ? 'TRIANGLES' : 'ATTRIBUTES', mode === 2 ? 'EXPONENTIAL' : 'NONE');
    if (mode < 4) { out.set(count * stride === t.length ? t : t.subarray(0, count * stride), o[0]); continue; }
    o.forEach((p, k) => { for (let i = 0, a = k * 4; i < count; i++, a += stride, p += 3) { const g = t[a]; out[p + 1] = g; out[p] = g + t[a + 1]; out[p + 2] = g + t[a + 2]; } }); // light colours: green, then red and blue as differences
  }
  unpack.ms += performance.now() - t0; return out.buffer;
}
unpack.ms = 0; unpack.by = '';
