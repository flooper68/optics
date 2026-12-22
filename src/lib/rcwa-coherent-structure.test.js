import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coherentStructure, rectangularCell } from './rcwa-coherent-structure.ts';
import { parameterHistory } from './rcwa-parameter-history.ts';
const model={dimensions:2,wavelength:633,periodX:850,periodY:580,thickness:220,fillX:.35,fillY:.65,solidIndex:2,gapIndex:1,incidentIndex:1,substrateIndex:1.5,theta:20,phi:35,harmonics:1,polarization:'p'};
test('coherent layers use the physical indices and independent 2D dimensions',()=>{
  const layers=coherentStructure(model);
  assert.deepEqual(layers.map(l=>l.id),['incident','pattern','exit']);
  assert.equal(layers[1].thickness,220);assert.deepEqual(layers[1].lattice,{ratioY:580/850,fillX:.35,fillY:.65});
  assert.deepEqual(layers[1].regions.map(r=>r.index),[2,1]);assert.equal(layers[2].zStart,220);assert.equal(layers[2].zEnd,null);
});
test('zero-height and fill limits retain only present physical regions',()=>{
  assert.deepEqual(coherentStructure({...model,thickness:0}).map(l=>l.id),['incident','exit']);
  for(const patch of [{fillX:0},{fillY:0}])assert.deepEqual(coherentStructure({...model,...patch})[1].regions.map(r=>r.id),['pattern:gap']);
  assert.deepEqual(coherentStructure({...model,fillX:1,fillY:1})[1].regions.map(r=>r.id),['pattern:solid']);
  assert.equal(coherentStructure({...model,dimensions:1})[1].lattice,undefined);
});
test('pillar and gap rectangles partition the entire unit cell without overlap',()=>{
  for(const fx of [0,.2,.7,1])for(const fy of [0,.35,.8,1]){
    const solid=rectangularCell(fx,fy,true),gap=rectangularCell(fx,fy,false);
    const area=rs=>rs.reduce((a,[x0,x1,y0,y1])=>a+(x1-x0)*(y1-y0),0);
    assert.ok(Math.abs(area(solid)-fx*fy)<1e-12);assert.ok(Math.abs(area(gap)-(1-fx*fy))<1e-12);
    const all=[...solid,...gap];
    for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){const a=all[i],b=all[j];assert.ok(Math.max(0,Math.min(a[1],b[1])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[3],b[3])-Math.max(a[2],b[2]))<1e-12);}
  }
});
test('preset history restores geometry and beam illumination atomically',()=>{
  const initial={settings:{height:0,angle:35},illumination:{kind:'beam',radius:2}};
  let h={present:initial,past:[],future:[],key:'',time:0};
  h=parameterHistory(h,{type:'set',value:{settings:{height:250,angle:0},illumination:{kind:'plane',radius:2}},key:'',time:1000});
  h=parameterHistory(h,{type:'undo'});assert.deepEqual(h.present,initial);
  h=parameterHistory(h,{type:'redo'});assert.equal(h.present.illumination.kind,'plane');assert.equal(h.present.settings.height,250);
});
test('continuous edits coalesce and a new edit after undo clears redo',()=>{
  let h={present:{height:100},past:[],future:[],key:'',time:0};
  h=parameterHistory(h,{type:'set',value:{height:200},key:'height',time:1000});
  h=parameterHistory(h,{type:'set',value:{height:300},key:'height',time:1100});assert.equal(h.past.length,1);
  h=parameterHistory(h,{type:'undo'});assert.equal(h.present.height,100);
  h=parameterHistory(h,{type:'set',value:{height:400},key:'height',time:1200});assert.equal(h.future.length,0);
});
