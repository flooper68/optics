import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fresnel } from './fresnel.ts';
test('Fresnel analytic limits, Brewster and critical angles in both polarizations', () => {
  for (const pol of ['TE','TM']) {
    const normal = fresnel(1,1.5,0,pol);
    assert.ok(Math.abs(normal.R-.04)<1e-12); assert.ok(Math.abs(normal.T-.96)<1e-12);
    for (let deg=0;deg<90;deg+=.5) {
      assert.ok(fresnel(1.3,1.3,deg*Math.PI/180,pol).R<1e-20);
      for (const [a,b] of [[1,1.5],[1.5,1]]) { const f=fresnel(a,b,deg*Math.PI/180,pol); assert.ok(Math.abs(f.R+f.T-1)<1e-10); }
    }
    const tir=fresnel(1.5,1,Math.PI/3,pol); assert.ok(!tir.propagating); assert.ok(Math.abs(tir.R-1)<1e-12);
    const critical=fresnel(1.5,1,Math.asin(1/1.5),pol); assert.ok(Number.isFinite(critical.R));
  }
  assert.ok(fresnel(1,1.5,Math.atan(1.5),'TM').R<1e-25);
  assert.throws(()=>fresnel(1,0,0,'TE')); assert.throws(()=>fresnel(1,1,Math.PI/2,'TE'));
});

test('interface fields satisfy tangential boundary continuity, including the critical angle', async()=>{
  const {interfaceField}=await import('./fresnel.ts');
  for(const pol of ['TE','TM'])for(const angle of [0,.4,Math.asin(1/1.5),1.1]){
    const a=interfaceField(1.5,1,angle,pol,550,-1e-9),b=interfaceField(1.5,1,angle,pol,550,0);
    for(const [x,y] of [[a.e[0],b.e[0]],[a.e[1],b.e[1]],[a.h[0],b.h[0]],[a.h[1],b.h[1]]])assert.ok(Math.hypot(x.re-y.re,x.im-y.im)<1e-8);
  }
});
