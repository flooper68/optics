import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_RCWA, solveRCWA } from './rcwa.ts';
import { DEFAULT_RCWA_2D, solveRCWA2D } from './rcwa-2d.ts';
import { sampleFieldVolume } from './rcwa-field-volume.ts';
import { DEFAULT_INCOHERENT, solveIncoherent } from './rcwa-incoherent.ts';
import { derivedVolume1D, derivedVolume2D } from './rcwa-derived-volume.ts';
import { derivedStackVolume } from './rcwa-stack-volume.ts';
const plane={kind:'plane',radius:2,samples:41};
const close=(a,b,tol=2e-5)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`);
for(const polarization of ['TE','TM'])test(`${polarization}: uniform-medium E, H, flux, and energy have analytic normalization`,()=>{
  const s={...DEFAULT_RCWA,polarization,incidentIndex:1.5,substrateIndex:1.5,ridgeIndex:1.5,grooveIndex:1.5,angle:27,harmonics:3};
  const v=derivedVolume1D(solveRCWA(s),plane,8);
  for(let i=0;i<v.values.electric.length;i++){close(v.values.electric[i],1);close(v.values.magnetic[i],1);close(v.values.energy[i],1);close(v.values.flux[i],1);close(v.flow[3*i],Math.sin(27*Math.PI/180));close(v.flow[3*i+2],Math.cos(27*Math.PI/180));close(v.values.absorption[i],0);}
});
for(const polarization of ['TE','TM'])test(`${polarization}: Fresnel-interface energy flux agrees with R and T`,()=>{
  const r=solveRCWA({...DEFAULT_RCWA,polarization,thickness:0,angle:0,harmonics:3}),v=derivedVolume1D(r,plane,8);
  for(let i=0;i<v.values.fluxZ.length;i++)close(v.values.fluxZ[i],r.transmission);
  // Highest vertical texture index is the incident half-space.
  close(v.values.energy[8*7],1+r.reflection);close(v.values.energy[0],1.5*r.transmission);
});
test('2D vector reconstruction preserves the existing electric volume and analytic circular-wave flux',()=>{
  const r=solveRCWA2D({...DEFAULT_RCWA_2D,incidentIndex:1,substrateIndex:1,pillarIndex:1,gapIndex:1,theta:20,phi:35,polarization:'circular'}),v=derivedVolume2D(r,6),old=sampleFieldVolume(r,6);
  v.values.electric.forEach((value,i)=>{close(value,old.intensity[i]);close(value,1);close(v.values.magnetic[i],1);close(v.values.energy[i],1);close(v.flow[3*i],Math.sin(20*Math.PI/180)*Math.cos(35*Math.PI/180));close(v.flow[3*i+1],Math.sin(20*Math.PI/180)*Math.sin(35*Math.PI/180));close(v.flow[3*i+2],Math.cos(20*Math.PI/180));});
});
test('TE strip limit agrees between independent 1D and 2D vector field reconstructions',()=>{
  const a=derivedVolume1D(solveRCWA({...DEFAULT_RCWA,harmonics:2,angle:21}),plane,8);
  const b=derivedVolume2D(solveRCWA2D({...DEFAULT_RCWA_2D,harmonics:2,fillY:1,thickness:250,theta:21,phi:0,polarization:'s'}),8);
  for(const key of ['electric','magnetic','flux','fluxZ','energy'])a.values[key].forEach((v,i)=>close(v,b.values[key][i],1e-4));
});
test('thickness averaging preserves quadratic fields in uniform space instead of averaging away amplitudes',()=>{
  const r=solveIncoherent({...DEFAULT_INCOHERENT,ridgeMaterial:'air',gapMaterial:'air',spacerMaterial:'air',spacerThickness:2000,thicknessSpread:300,averageSamples:21,harmonics:3});
  for(const placement of ['substrate','cap']){const result=placement==='substrate'?r:solveIncoherent({...r.settings,placement});const v=derivedStackVolume(result,'averaged',6);for(const key of ['electric','magnetic','energy','flux'])v.values[key].forEach(value=>close(value,1));}
});
for(const polarization of ['TE','TM'])test(`${polarization}: lossy stack flux agrees with the independently calculated averaged R/T`,()=>{
  const r=solveIncoherent({...DEFAULT_INCOHERENT,polarization,harmonics:3,coatingThickness:20,spacerThickness:3000,averageSamples:21,thicknessSpread:100}),v=derivedStackVolume(r,'averaged',40),size=v.size;
  const integrate=iz=>{let sum=0;for(let x=0;x<size;x++)sum+=v.values.fluxZ[x+size*iz]*(x===0||x===size-1?.5:1);return sum/(size-1);};
  close(integrate(size-1),(1-r.averaged.reflection)*Math.cos(r.settings.angle*Math.PI/180),5e-5);
  close(integrate(0),r.averaged.transmission*Math.cos(r.settings.angle*Math.PI/180),5e-5);
  assert.ok(v.peaks.absorption>0);assert.ok(v.invalidEnergy>0);assert.ok(v.values.energy.some(Number.isNaN));
});
test('zero-spread field average equals the nominal coherent stack field',()=>{
  const r=solveIncoherent({...DEFAULT_INCOHERENT,thicknessSpread:0,harmonics:3}),a=derivedStackVolume(r,'averaged',8),b=derivedStackVolume(r,'coherent',8);
  assert.deepEqual(a.values,b.values);
});
test('propagating order arrows use the physical reflected/transmitted directions',()=>{
  const r=solveRCWA({...DEFAULT_RCWA,angle:20,harmonics:3}),v=derivedVolume1D(r,plane,6);
  for(const arrow of v.modes){close(Math.hypot(...arrow.direction),1);if(arrow.kind==='reflection')assert.ok(arrow.direction[2]<0);if(arrow.kind==='transmission')assert.ok(arrow.direction[2]>0);}
});

test('Gaussian vector volumes preserve the independently reconstructed scalar beam fields',async()=>{
  const {sampleBeam}=await import('./rcwa-beam.ts');
  for(const polarization of ['TE','TM']){
    const s={...DEFAULT_RCWA,polarization,angle:20,harmonics:3},illumination={kind:'beam',radius:2,samples:41};
    const field=sampleBeam(s,illumination,8,8),v=derivedVolume1D(solveRCWA(s),illumination,8,field);
    for(let z=0;z<8;z++)for(let x=0;x<8;x++){const index=(7-z)*8+x;close(v.values[polarization==='TE'?'electric':'magnetic'][x+8*z],field.real[index]**2+field.imaginary[index]**2,1e-5);}
  }
});

test('averaged flux is conserved through the transparent cap before an absorbing grating',()=>{
  const r=solveIncoherent({...DEFAULT_INCOHERENT,placement:'cap',polarization:'TM',harmonics:3,coatingThickness:20,spacerThickness:3000,averageSamples:21,thicknessSpread:100}),v=derivedStackVolume(r,'averaged',40),n=v.size;
  const average=iz=>{let sum=0;for(let x=0;x<n;x++)sum+=v.values.fluxZ[x+n*iz]*(x===0||x===n-1?.5:1);return sum/(n-1);};
  close(average(n-1),(1-r.averaged.reflection)*Math.cos(r.settings.angle*Math.PI/180),5e-5);
  close(average(0),r.averaged.transmission*Math.cos(r.settings.angle*Math.PI/180),5e-5);
});
