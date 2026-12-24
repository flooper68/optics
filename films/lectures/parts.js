// Pictures shared by several lectures.
const D = window.DATA, MAT = { gaas: '#5E8CA3', alas: '#C2D6DE', algaas: '#93B2C0', well: '#F0803C', oxide: '#F2C94C', air: '#0D1416' }, matColor = m => MAT[m] ?? '#8FB0BF';
/** The laser stack: layers with the depth of their top in nm; `sheet` is the middle of the light source. */
const laser = once('laser', () => { let z = 0; const list = D.vcsel.layers.map(([m, d]) => { const v = { m, d, z }; z += d; return v; }), k = list.findIndex(v => v.m === 'well'); list[50].m = 'oxide'; return { list, height: z, k, sheet: list[k].z + list[k].d / 2 }; });
/** Draws the stack between x and x + w. `cz` (nm) sits at `cy`; `px` pixels per nm; `grown` nm are already there, counted from below. */
const drawStack = (x, w, cz, cy, px, { grown = Infinity, top = 0, bottom = H, dim = 1, base = 1, ring = 0, open = 0, inner = matColor } = {}) => { const L = laser; clip(() => g.rect(x - 2, top, w + 4, bottom - top), () => { g.save(); g.globalAlpha *= dim; const y0 = z => cy + (z - cz) * px; if (base) { box(x, y0(L.height), w, Math.max(0, bottom - y0(L.height)), '#3D6072'); } for (const v of L.list) { if (L.height - v.z > grown) continue; const y = y0(v.z), h = v.d * px; if (y > bottom || y + h < top) continue; box(x, y, w, Math.max(0.8, h + 0.25), v.m === 'oxide' && !ring ? matColor('alas') : inner(v.m)); if (v.m === 'oxide' && ring) box(x + w / 2 - open / 2, y, open, h + 0.25, matColor('alas')); if (v.m === 'well') box(x, y - Math.max(0, 1.5 - h / 2), w, Math.max(3, h), C.orange); } g.restore(); }); };
/** A circle of radius 1 with an arrow in it, for a wave as length and angle. */
const phasor = (x, y, r, re, im, { color = C.accent, width = 6, ring = 1, axis = 1 } = {}) => { alpha(ring, () => disc(x, y, r, '#121C20', C.line, 2.5)); alpha(axis, () => { line([[x, y], [x + r + 34, y]], '#4b5f66', 2, [6, 7]); }); arrow(x, y, x + r * re, y - r * im, color, width, 24); };
const roundTrip = w => { const v = D.vcsel.round, a = [1, 2, 3, 4].map(k => sample(v, w, k)), re = a[0] * a[2] - a[1] * a[3], im = a[0] * a[3] + a[1] * a[2]; return [re, im]; };
const nearTrip = w => [1, 2].map(k => sample(D.vcsel.near, w, k));
/** A frame around a picture. */
const frame = ([x, y, w, h], c = C.line) => box(x, y, w, h, null, c, 2);
const scaleBar = (x, y, px, s) => { line([[x, y - 8], [x, y], [x + px, y], [x + px, y - 8]], C.text, 3); label(s, x + px / 2, y + 32, { align: 'center', color: C.text }); };
/** Circular waves going out from a point. */
const rings = (x, y, now, { speed = 90, gap = 60, max = 600, color = C.accent, width = 3, a = 1, from = 0, to = TAU, since = Infinity, near = 14 } = {}) => { const first = (now * speed) % gap; for (let r = first; r < max; r += gap) { if (r < near || r > since * speed) continue; g.save(); g.globalAlpha *= clamp(a * (1 - r / max)); arc(x, y, r, from, to, color, width); g.restore(); } };
/** The swinging arrow of a dipole. */
const dipole = (x, y, now, { size = 34, color = C.orange, rate = 1.5, turn = 0, a = 1 } = {}) => alpha(a, () => { const s = Math.cos(TAU * now * rate) * size, c = Math.cos(turn), q = Math.sin(turn); glow(x, y, size * 1.7, color, 0.8); arrow(x - c * s, y - q * s, x + c * s, y + q * s, color, 7, 20); disc(x, y, 6, C.text); });
/** A path with light running along it. */
const flow = (pts, now, { color = C.accent, width = 5, speed = 110, dash = [26, 16], a = 1 } = {}) => alpha(a, () => { line(pts, rgba(color, 0.28), width); g.save(); g.lineDashOffset = -now * speed; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.strokeStyle = color; g.lineWidth = width; g.setLineDash(dash); g.lineJoin = 'round'; g.lineCap = 'butt'; g.stroke(); g.setLineDash([]); g.restore(); });
/** A zigzag between two surfaces. */
const zigzag = (x0, x1, top, low, step, up = true) => { const p = []; let u = up; for (let x = x0; x <= x1 + 0.1; x += step, u = !u) p.push([x, u ? low : top]); return p; };
/** First part of a path, 0..1 of its corners. */
const part = (pts, k) => upto(pts, k);
/** A flat body seen from above at an angle; top(f) draws on its upper face in units of one cell. */
const plate = (cx, cy, s, [nx, ny], h, colors, top) => { const X = [0.88 * s, 0.34 * s], Y = [-0.88 * s, 0.34 * s], p = (u, v, z = 0) => [cx + (u - nx / 2) * X[0] + (v - ny / 2) * Y[0], cy + (u - nx / 2) * X[1] + (v - ny / 2) * Y[1] + z]; const face = (q, c) => { g.beginPath(); q.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fillStyle = c; g.fill(); }; face([p(0, ny), p(nx, ny), p(nx, ny, h), p(0, ny, h)], colors[1]); face([p(nx, 0), p(nx, ny), p(nx, ny, h), p(nx, 0, h)], colors[2]); face([p(0, 0), p(nx, 0), p(nx, ny), p(0, ny)], colors[0]); if (top) { g.save(); const [x, y] = p(0, 0); g.transform(X[0], X[1], Y[0], Y[1], x, y); top(); g.restore(); } return p; };
/** Two crossed strokes over something that does not happen. */
const crossed = (x, y, s = 44, color = C.orange, w = 13) => { line([[x - s, y - s], [x + s, y + s]], color, w); line([[x + s, y - s], [x - s, y + s]], color, w); };
/** A ray that hits a level surface at (x, y) and comes back; t in degrees from the vertical, r the share that returns. */
const bounce = (x, y, t, L, r, now, { color = C.text, back = C.accent, w = 10 } = {}) => { const a = t * Math.PI / 180, s = Math.sin(a), c = Math.cos(a); arrow(x - L * s, y - L * c, x - 8 * s, y - 8 * c, color, w, 30); if (r > 0.01) arrow(x + 8 * s, y - 8 * c, x + L * s, y - L * c, back, Math.max(2, w * r), 12 + 18 * r); };
