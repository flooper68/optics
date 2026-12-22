import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fixtures from './rcwa-incoherent-reference.json' with { type: 'json' };
import sourceData from './rcwa-material-data.json' with { type: 'json' };
import { solveIncoherent, DEFAULT_INCOHERENT } from './rcwa-incoherent.ts';
import { materialPermittivity } from './rcwa-materials.ts';
const close = (a,b,tol=1e-7) => assert.ok(Math.abs(a-b)<tol, `${a} != ${b}`);
for (const [i,f] of fixtures.entries()) test(`original SciApp dispersive per-order fixture ${i+1}: ${f.settings.polarization}, ${f.settings.placement}`,()=>{
  const r=solveIncoherent({...DEFAULT_INCOHERENT,...f.settings});
  for(const model of ['coherent','incoherent']) for(const quantity of ['r','t']) r[model][quantity].forEach((v,j)=>close(v,f[model][quantity][j],2e-7));
});
test('every supported material knot preserves original complex permittivity',()=>{
  for(const [name,table] of Object.entries(sourceData)) for(const [w,e1,e2] of table.rows){
    if(e2<0){assert.throws(()=>materialPermittivity(name,w),/negative E2/);continue;}
    const e=materialPermittivity(name,w);close(e.re,e1,1e-12);close(e.im,e2,1e-12);
  }
  assert.throws(()=>materialPermittivity('CCL_grid_substrate',1800),/extrapolation/);
});
test('zero thickness spread agrees exactly with coherent response',()=>{
  const r=solveIncoherent({...DEFAULT_INCOHERENT,thicknessSpread:0,coatingThickness:20});assert.deepEqual(r.averaged,r.coherent);
});
test('uniform dispersive slab agrees with analytic Fresnel Airy sum',()=>{
  const s={...DEFAULT_INCOHERENT,thickness:0,thicknessSpread:0,angle:0};
  const n=Math.sqrt(materialPermittivity(s.spacerMaterial,s.wavelength).re), reflect=((1-n)/(1+n))**2;
  const r=solveIncoherent(s);close(r.incoherent.reflection,2*reflect/(1+reflect));close(r.incoherent.absorption,0);
  const phi=4*Math.PI*n*s.spacerThickness/s.wavelength;
  close(r.coherent.reflection,2*reflect*(1-Math.cos(phi))/(1+reflect**2-2*reflect*Math.cos(phi)));
});
test('transparent thick layer incoherent powers are independent of mean thickness',()=>{
  const a=solveIncoherent({...DEFAULT_INCOHERENT,thicknessSpread:0,spacerThickness:2000}),b=solveIncoherent({...DEFAULT_INCOHERENT,thicknessSpread:0,spacerThickness:80000});
  a.incoherent.r.forEach((v,i)=>close(v,b.incoherent.r[i]));
  assert.ok(Math.abs(a.coherent.reflection-b.coherent.reflection)>1e-4);
});
test('absorbing coating has positive absorption for both polarizations and both orientations',()=>{
  for(const polarization of ['TE','TM']) for(const placement of ['cap','substrate']){
    const r=solveIncoherent({...DEFAULT_INCOHERENT,polarization,placement,coatingThickness:20,thicknessSpread:0});
    for(const model of ['coherent','incoherent']) assert.ok(r[model].absorption>0&&r[model].absorption<1);
  }
});
test('lossless dispersive sample conserves power across normal and oblique incidence',()=>{
  for(const polarization of ['TE','TM']) for(const angle of [0,6,23,-31]){
    const r=solveIncoherent({...DEFAULT_INCOHERENT,polarization,angle,thicknessSpread:0});
    close(r.coherent.absorption,0);close(r.incoherent.absorption,0);
    const escaped=r.passes.reduce((v,p)=>v+p.reflection+p.transmission,0);
    close(escaped+r.passes.at(-1).remaining,1);
  }
});
test('normal-incidence symmetric correlations survive and obey energy balance',()=>{
  const settings={...DEFAULT_INCOHERENT,angle:0,thicknessSpread:0};
  const a=solveIncoherent({...settings,preserveSymmetry:true}),b=solveIncoherent({...settings,preserveSymmetry:false});
  assert.ok(Math.abs(a.incoherent.reflection-b.incoherent.reflection)>1e-4);close(a.incoherent.absorption,0);
  for(let i=0;i<a.orders.length;i++)close(a.incoherent.r[i],a.incoherent.r.at(-1-i));
});
test('invalid geometry, negative fitted absorption and exact cutoffs are explicit',()=>{
  for(const override of [{harmonics:2.5},{fill:2},{wavelength:1800},{spacerThickness:100,thicknessSpread:100},{coatingThickness:900},{period:633,angle:0},{ridgeMaterial:'CCL_grid_lak',wavelength:1700}])assert.throws(()=>solveIncoherent({...DEFAULT_INCOHERENT,...override}));
});

test('downloadable tables are byte-for-byte originals and match bundled numerical rows',()=>{
  for(const [name,table] of Object.entries(sourceData)){
    const bytes=readFileSync(new URL(`../../public/research/rcwa-materials/${name}.csv`,import.meta.url));
    assert.equal(createHash('sha256').update(bytes).digest('hex'),table.sha256);
    const rows=bytes.toString().split(/\r?\n/).map(line=>line.split('\t').map(Number)).filter(row=>row.length===3&&row.every(Number.isFinite)).map(([w,e1,e2])=>[w/10,e1,e2]);
    assert.deepEqual(rows,table.rows);
  }
});
