import {test} from 'node:test';import assert from 'node:assert/strict';
import {solvePlanar} from './planar-stack.ts';import {filmPreset,constantMaterial} from './presets.ts';import {fresnel} from './fresnel.ts';
import fixture from './fixtures/planar-tmm-0.2.0.json';
test('pinned independent tmm powers and tangential amplitudes for oblique, absorbing, evanescent and multilayer cases',()=>{
 for(const f of fixture.cases){const d=filmPreset();d.materials=f.indices.map(([n,k],i)=>constantMaterial('m'+i,'Reference '+i,n,k));d.model.incidentMaterialId='m0';d.model.exitMaterialId='m'+(f.indices.length-1);d.model.layers=f.depths.map((t,i)=>({id:'l'+i,name:'Layer',materialId:'m'+(i+1),thicknessNm:t}));d.excitation={wavelengthNm:f.wavelength,incidenceAngleRad:f.angle,polarization:f.pol==='s'?'TE':'TM'};const r=solvePlanar(d);
 assert.ok(Math.abs(r.R-f.R)<1e-8,f.name);assert.ok(Math.abs(r.T-f.T)<1e-8,f.name);
 for(const sample of f.fields??[]){const field=r.field(r.starts[sample.layer-1]+sample.z);const value=field.e.reduce((a,e)=>a+e.re*e.re+e.im*e.im,0)/r.eRef;assert.ok(Math.abs(value-sample.e2)<1e-7*Math.max(1,sample.e2),f.name+' independent local E2');}
 const sign=f.pol==='s'?1:-1;assert.ok(Math.hypot(r.r.re-sign*f.r[0],r.r.im-sign*f.r[1])<1e-8);
 // Independent local continuity at every boundary, plus a non-tautological absorbed-flux check.
 let absorbed=0;const flux=z=>{const f=r.field(z);return (f.e[0].re*f.h[1].re+f.e[0].im*f.h[1].im-f.e[1].re*f.h[0].re-f.e[1].im*f.h[0].im)/r.Y[0].re;};
 for(const z of r.starts){const a=r.field(z-1e-8),b=r.field(z+1e-8);for(const v of ['e','h'])for(const i of [0,1])assert.ok(Math.hypot(a[v][i].re-b[v][i].re,a[v][i].im-b[v][i].im)<1e-7);}
 for(let i=0;i<r.layers.length;i++)absorbed+=flux(r.starts[i]+1e-8)-flux(r.starts[i+1]-1e-8);
 assert.ok(Math.abs(absorbed-r.A)<1e-7);
 }
});
test('zero thickness, antireflection and thick passive stability',()=>{let d=filmPreset();d.model.layers[0].thicknessNm=0;assert.ok(Math.abs(solvePlanar(d).R-fresnel(1,1.5,0,'TE').R)<1e-12);assert.ok(solvePlanar(filmPreset('ar-coating')).R<1e-25);d=filmPreset();d.materials[2]=constantMaterial('film','Opaque',.3,6);d.model.layers[0].thicknessNm=1e6;const r=solvePlanar(d);assert.ok(Number.isFinite(r.R));assert.ok(r.T<1e-30);for(const z of [0,5e5,1e6])assert.ok(r.field(z).e.every(v=>Number.isFinite(v.re)));});
