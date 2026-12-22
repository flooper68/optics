import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { solveRCWA2D, sampleField2D, DEFAULT_RCWA_2D } from './rcwa-2d.ts';
import { solveRCWA, DEFAULT_RCWA } from './rcwa.ts';
import fixtures from './rcwa-2d-reference.json' with { type: 'json' };

const solve = (s = {}) => solveRCWA2D({ ...DEFAULT_RCWA_2D, ...s });
const near = (a,b,tolerance=1e-8) => assert.ok(Math.abs(a-b)<tolerance, `${a} differs from ${b}`);
describe('2D vector RCWA', () => {
  fixtures.forEach((f,i) => test(`independent SciPy full-layer reference ${i+1}`, () => {
    const r = solve(f.settings);
    r.orders.forEach((o,j) => { near(o.reflection,f.orders[j].reflection); near(o.transmission,f.orders[j].transmission); });
  }));
  for (const polarization of ['s','p']) {
    test(`${polarization}: Fresnel interfaces at oblique azimuths`, () => {
      for (const theta of [0,21,53]) for (const phi of [0,27,80]) {
        const r = solve({theta,phi,polarization,thickness:0});
        const one = solveRCWA({...DEFAULT_RCWA,thickness:0,angle:theta,polarization:polarization==='s'?'TE':'TM'});
        near(r.reflection,one.reflection); near(r.transmission,one.transmission);
      }
    });
    test(`${polarization}: uniform thin films agree with 1D solver`, () => {
      for (const theta of [0,31]) for (const fillX of [0,.5,1]) {
        const settings={theta,phi:23,polarization,thickness:180,fillX,fillY:1,pillarIndex:fillX===0?2.7:1.8,gapIndex:fillX===1?1:1.8};
        const r=solve(settings), one=solveRCWA({...DEFAULT_RCWA,angle:theta,polarization:polarization==='s'?'TE':'TM',thickness:180,ridgeIndex:1.8,grooveIndex:1.8});
        near(r.reflection,one.reflection); near(r.transmission,one.transmission);
      }
    });
    test(`${polarization}: uniform-space full electric field has unit magnitude`, () => {
      const r=solve({polarization,theta:24,phi:38,pillarIndex:1,gapIndex:1,substrateIndex:1});
      for(const side of ['above','below']) {
        const field=sampleField2D(r,side,200,13,17);
        for(let i=0;i<13*17;i++) near(field.real.reduce((sum,row,c)=>sum+row[i]**2+field.imaginary[c][i]**2,0),1);
      }
    });
    test(`${polarization}: zero-height total internal reflection`, () => {
      const r=solve({polarization,theta:58,phi:33,thickness:0,incidentIndex:1.5,substrateIndex:1});
      near(r.reflection,1);near(r.transmission,0);
    });
  }
  test('1D strip limit matches original TE factorization, per order', () => {
    const r=solve({fillY:1,theta:21,harmonics:3});
    const one=solveRCWA({...DEFAULT_RCWA,angle:21,thickness:220,harmonics:3});
    for(const o of r.orders) {
      if(o.n!==0) near(o.reflection+o.transmission,0);
      else { const original=one.orders.find(p=>p.order===o.m); near(o.reflection,original.reflection);near(o.transmission,original.transmission); }
    }
  });
  test('rotating a square lattice and polarization by 90° rotates the order powers', () => {
    const a=solve({theta:18,phi:0}), b=solve({theta:18,phi:90});
    for(const o of a.orders) { const rotated=b.orders.find(v=>v.m===-o.n&&v.n===o.m);near(o.reflection,rotated.reflection);near(o.transmission,rotated.transmission); }
  });
  test('real two-axis scattering populates mixed orders and conserves power for all polarizations', () => {
    for(const polarization of ['s','p','diagonal','circular']) for(const harmonics of [1,2]) {
      const r=solve({polarization,harmonics,theta:17,phi:36,periodX:880,periodY:790});
      near(r.reflection+r.transmission,1);
      assert.ok(r.orders.some(o=>o.m!==0&&o.n!==0&&o.transmission>1e-5));
    }
  });
  test('thick high-contrast layers remain stable with evanescent modes', () => {
    const r=solve({pillarIndex:3,thickness:900,harmonics:2,theta:19,phi:13});near(r.reflection+r.transmission,1,1e-7);
  });
  test('invalid settings and exact grazing cutoffs fail explicitly', () => {
    for(const s of [{harmonics:4},{fillY:1.1},{periodX:0},{theta:90},{phi:NaN},{polarization:'invalid'},{wavelength:700}]) assert.throws(()=>solve(s));
  });
});
