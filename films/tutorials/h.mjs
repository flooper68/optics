/** Small helpers for the tutorials. */
export const thumb = (a, name) => a.p.locator('.wb-th', { hasText: name }).first();
export const empty = (a, name) => a.p.locator('.wb-new .wb-mt', { hasText: name }).first();
/** Opens a template off camera, as the start of a film. */
export const open = async (a, name) => { for (let i = 0; i < 5; i++) { await a.p.getByRole('menuitem', { name: 'File', exact: true }).click(); try { await a.p.getByRole('menuitem', { name: /New structure/ }).click({ timeout: 1500 }); break; } catch { await a.p.keyboard.press('Escape'); } } await a.p.waitForTimeout(400); const h = thumb(a, name); await h.scrollIntoViewIfNeeded(); await h.click(); await a.ui.button('Open').click(); await a.p.waitForTimeout(400); await a.p.mouse.move(720, 700); };
export const view = a => a.ui.region('View'), results = a => a.ui.region('Results'), props = a => a.ui.region('Properties'), sweep = a => a.ui.region('Sweep'), methods = a => a.ui.region('Methods'), mats = a => a.ui.region('Materials');
export const table = a => results(a).getByRole('table').first();
export const mat = (a, name) => a.p.locator('.wb-mt', { hasText: name }).last();
export const ab = (a, m, l) => a.p.getByRole('group', { name: `Use of ${m}` }).getByRole('button', { name: l, exact: true });
/** The box of one square handle in the flat view: left, right, top or bottom. */
export const handle = async (a, side) => { const q = await a.p.locator('.wb-vp .wb-handle').evaluateAll(l => l.map(e => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; })), key = { left: v => v[0], right: v => -v[0], top: v => v[1], bottom: v => -v[1] }[side], best = Math.min(...q.map(key)), row = q.filter(v => Math.abs(key(v) - best) < 1).sort((m, n) => side === 'left' || side === 'right' ? m[1] - n[1] : m[0] - n[0]), v = row[Math.floor(row.length / 2)]; return [v[0] + v[2] / 2, v[1] + v[3] / 2]; };
export const plot = async a => (await a.boxOf(sweep(a).locator('svg').last()));

/** Finds the screen position of a value on a chart axis or ruler, from the printed numbers. region: name of the panel, y: 'low' = the row of numbers nearest the bottom. */
export const axis = async (a, region, sel = 'svg text') => { const l = await a.ui.region(region).locator(sel).evaluateAll(q => q.map(e => { const r = e.getBoundingClientRect(); return [Number(e.textContent.replace('−', '-').replace(/[\s,]/g, '')), r.x + r.width / 2, r.y + r.height / 2]; }).filter(v => Number.isFinite(v[0]))); const rows = {}; for (const v of l) (rows[Math.round(v[2] / 3)] ??= []).push(v); const row = Object.values(rows).filter(v => v.length > 1 && v[v.length - 1][1] - v[0][1] > 60).sort((p, q) => q.length - p.length)[0].sort((p, q) => p[1] - q[1]), A = row[0], B = row[row.length - 1]; return v => A[1] + (v - A[0]) / (B[0] - A[0]) * (B[1] - A[1]); };
/** x and z in nm to the screen, from the rulers of the flat view. */
export const place = async a => { const read = async (sel, k) => { const l = (await a.p.locator(`${sel} span`).evaluateAll(q => q.map(e => { const r = e.getBoundingClientRect(); return [Number(e.textContent.replace('−', '-').replace(/[\s,]/g, '')), r.x, r.y]; }))).filter(v => Number.isFinite(v[0])), A = l[0], B = l[l.length - 1]; return v => A[k] + (v - A[0]) / (B[0] - A[0]) * (B[k] - A[k]); }; const X = await read('.wb-rx', 1), Z = await read('.wb-ry', 2); return (x, z) => [X(x), Z(z)]; };
/** The box between two points in nm. */
export const area = async (a, x0, z0, x1, z1) => { const at = await place(a), [l, t] = at(x0, z0), [r, b] = at(x1, z1); return [l, t, r - l, b - t]; };
export const marker = async a => { const m = await a.boxOf(sweep(a).getByRole('slider').first()); return [m[0] + m[2] / 2, m[1] + Math.min(12, m[3] / 2)]; };
/** Shows a part inside its own scrolling panel only, never the page behind it. */
export const show = l => l.evaluate(e => { let p = e.parentElement; while (p && !(p.scrollHeight > p.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement; if (p) p.scrollTop += e.getBoundingClientRect().top - p.getBoundingClientRect().top - p.clientHeight / 2 + e.getBoundingClientRect().height / 2; });
/** The top left part of the window: menus, wavelength, angle, TE and TM. */
export const TOP = [0, 0, 760, 428];
/** File → New structure, seen from close by; then the whole list. */
export const openNew = async (a, o) => { await a.look(TOP, { at: 0, max: 1.9, pad: 0 }); await a.pick('File', /New structure/, { at: o.at, then: o.then, settle: false, wait: 500 }); if (!o.near) await a.look(null, { at: [o.then, 0, 0.35], len: 0.8 }); };
/** Reads the number at the end of a material row. */
export const small = (a, name) => mat(a, name).locator('small');
/** The table and its tabs, as large as possible. */
export const near = async (a, at, o = {}) => a.look(results(a), { at, max: 2.5, pad: 14, ...o });
/** Lets the pointer rest where it hides nothing. */
export const park = a => a.p.mouse.move(700, 795);
/** The press on "Use for …": first the button goes down, then the page changes. */
export const USE = { clean: true, least: 0.5 };
/** A number field together with its unit. */
export const unit = l => l.locator('xpath=..');
/** Sets a slider of the 3D view with the keys, without a focus frame left behind. */
export const slide = async (a, name, v) => { const s = view(a).getByRole('slider', { name }).first(); await s.focus(); for (let i = 0; i < 160; i++) { const x = Number(await s.inputValue()), step = Number(await s.getAttribute('step')) || 1; if (Math.abs(x - v) < step * 0.6) break; await a.p.keyboard.press(x < v ? 'ArrowRight' : 'ArrowLeft'); } await a.p.evaluate(() => document.activeElement?.blur()); };
/** The colour scale of the cloud: a fixed largest value makes weak light visible. */
export const colours = async (a, v) => { const c = view(a).getByRole('checkbox', { name: /Colours up to the largest/ }).first(); if (await c.isChecked()) await c.click(); await a.p.waitForTimeout(200); const f = view(a).getByLabel('Colours up to', { exact: true }).first(); await f.click({ clickCount: 3 }); await a.p.keyboard.type(String(v)); await a.p.keyboard.press('Enter'); await a.p.evaluate(() => document.activeElement?.blur()); await a.p.waitForTimeout(300); };
