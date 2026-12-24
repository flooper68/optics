import { readFileSync } from 'node:fs'; import { pub, go, pack, save } from './lib.ts';
const s = structuredClone(pub.EXAMPLES.find((e: any) => e.id === 'mirror-tm')!.structure); console.log(s.superstrate, s.substrate, s.layers.map((l: any) => [l.material, l.thickness, l.shapes.length]));
const free = { ...s, superstrate: s.substrate, layers: s.layers.filter((l: any) => l.shapes.length) }, o = go(free, 'li', {}, { nx: 96, nz: 300, above: 1500, below: 1200 }); console.log('free standing R', o.reflected, 'T', o.transmitted, o.field);
const G = JSON.parse(readFileSync('data-grating.json', 'utf8')); G.fields.free = { info: o.field, period: s.period, R: o.reflected, orders: o.orders, ...pack(o.values!) }; save('grating', G);
