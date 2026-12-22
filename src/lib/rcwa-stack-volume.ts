import type { IncoherentResult } from './rcwa-incoherent';
import { thinLayerSpecs } from './rcwa-incoherent-structure';
import { materialPermittivity, type Material } from './rcwa-materials';
import { complex, add, sub, mul, scale, propagate, type Complex } from './rcwa-math';
import { zeros, eye, solve, times, plus, type Dense } from './rcwa-2d-math';
import { admittances, interfaceScattering, dispersiveStack, dispersivePortStack, diagonal, complexRoot, complexConvolution, type DispersiveLayer } from './rcwa-dispersive';
import { makeVolume, cget, cset, scalarVectors, reconstruct, moments, writeMoments, finishVolume, insideRidge, type DerivedVolume, type ModeArrow } from './rcwa-derived-volume';
export type StackFieldModel = 'averaged'|'coherent';
function energyCoefficient(material:Material,wavelength:number) {
  const e=materialPermittivity(material,wavelength);
  if(e.im>1e-12)return null;
  const lo=Math.max(193,wavelength-.5),hi=Math.min(1700,wavelength+.5);
  try {
    const slope=(materialPermittivity(material,hi).re-materialPermittivity(material,lo).re)/(hi-lo);
    const value=e.re-wavelength*slope;
    return value>0?value:null;
  } catch { return null; } // An unsupported neighbouring fit invalidates energy, not E/H.

}
/** Coherent fields at each thickness are reconstructed first; quadratic
 * quantities are averaged afterwards. This is the finite thickness-averaged
 * model, not the exact complete-decoherence power model. The observation
 * window is attached to the grating, excluding the moving remote interface. */
export function derivedStackVolume(result:IncoherentResult,model:StackFieldModel='averaged',size=48,progress?:(fraction:number)=>void):DerivedVolume {
  const s=result.settings,tm=s.polarization==='TM',n=2*s.harmonics+1,k0=2*Math.PI/s.wavelength;
  const specs=thinLayerSpecs(s),layers:DispersiveLayer[]=specs.map(l=>({thickness:l.thickness,fill:l.fill,ridge:materialPermittivity(l.ridge,s.wavelength),gap:materialPermittivity(l.gap,s.wavelength)}));
  const height=layers.reduce((v,l)=>v+l.thickness,0),spread=model==='averaged'?s.thicknessSpread:0,minimum=s.spacerThickness-3*spread;
  const cap=s.placement==='cap',left=cap?materialPermittivity(s.spacerMaterial,s.wavelength):complex(s.incidentIndex**2),right=cap?complex(s.substrateIndex**2):materialPermittivity(s.spacerMaterial,s.wavelength);
  const kx=Array.from({length:n},(_,i)=>s.incidentIndex*Math.sin(s.angle*Math.PI/180)+(i-s.harmonics)*s.wavelength/s.period),ky=kx.map(()=>0);
  const yl=admittances(kx,left,tm),yr=admittances(kx,right,tm),unit=kx.map(()=>complex(1)),grating=dispersiveStack(kx,s.wavelength,tm,left,right,layers);
  const qLayer=kx.map(k=>complexRoot(sub(materialPermittivity(s.spacerMaterial,s.wavelength),complex(k*k))));
  const front=interfaceScattering(admittances(kx,complex(s.incidentIndex**2),tm),admittances(kx,materialPermittivity(s.spacerMaterial,s.wavelength),tm));
  const back=interfaceScattering(admittances(kx,materialPermittivity(s.spacerMaterial,s.wavelength),tm),admittances(kx,complex(s.substrateIndex**2),tm));
  const count=spread>0?s.averageSamples:1,top=zeros(n,count),bottom=zeros(n,count),source=zeros(n,1);source.re[s.harmonics]=1;
  const weights:number[]=[];
  for(let sample=0;sample<count;sample++){
    const z=count===1?0:-3+6*(sample+.5)/count,d=s.spacerThickness+spread*z,p=diagonal(qLayer.map(q=>propagate(q,k0*d)));weights.push(Math.exp(-z*z/2));
    if(cap){const loop=times(times(p,front.rBack),p),incident=solve(plus(eye(n),times(loop,grating.r),-1),times(p,times(front.t,source)));for(let i=0;i<n;i++)cset(top,i,sample,cget(incident,i));}
    else{const returnPath=times(times(p,back.r),p),returned=solve(plus(eye(n),times(returnPath,grating.rBack),-1),times(returnPath,times(grating.t,source)));for(let i=0;i<n;i++)cset(bottom,i,sample,cget(returned,i));top.re[s.harmonics*count+sample]=1;}
  }
  const totalWeight=weights.reduce((a,b)=>a+b,0);weights.forEach((w,i)=>weights[i]=w/totalWeight);
  const reflected=plus(times(grating.r,top),times(grating.tBack,bottom)),transmitted=plus(times(grating.t,top),times(grating.rBack,bottom));
  const v=makeVolume(size,{xMin:-1.5*s.period,xMax:1.5*s.period,yMin:-1.5*s.period,yMax:1.5*s.period,zMin:-Math.min(s.wavelength,cap?minimum:Infinity),zMax:height+Math.min(s.wavelength,cap?Infinity:minimum)});
  const leftEnergy=cap?energyCoefficient(s.spacerMaterial,s.wavelength):s.incidentIndex**2,rightEnergy=cap?s.substrateIndex**2:energyCoefficient(s.spacerMaterial,s.wavelength);
  const energies=specs.map(l=>({ridge:energyCoefficient(l.ridge,s.wavelength),gap:energyCoefficient(l.gap,s.wavelength)}));
  for(let iz=0;iz<size;iz++){
    const z=v.bounds.zMax-iz/(size-1)*(v.bounds.zMax-v.bounds.zMin);let f:Dense,g:Dense,inv:Dense,layerIndex=-1;
    if(z<=0||z>=height){
      const above=z<=0,eps=above?left:right,q=kx.map(k=>complexRoot(sub(eps,complex(k*k)))),ys=above?yl:yr;
      f=zeros(n,count);g=zeros(n,count);inv=diagonal(kx.map(()=>{const den=eps.re**2+eps.im**2;return complex(eps.re/den,-eps.im/den);}));
      for(let i=0;i<n;i++)for(let j=0;j<count;j++){
        const down=mul(cget(above?top:transmitted,i,j),propagate(q[i],k0*(above?z:z-height)));
        const up=mul(cget(above?reflected:bottom,i,j),propagate(q[i],-k0*(above?z:z-height)));
        cset(f,i,j,add(down,up));cset(g,i,j,mul(ys[i],sub(down,up)));
      }
    }else{
      const before:DispersiveLayer[]=[],after:DispersiveLayer[]=[];let depth=0;
      layers.forEach((l,i)=>{const upper=Math.max(0,Math.min(l.thickness,z-depth)),lower=l.thickness-upper;if(upper>0)before.push({...l,thickness:upper});if(lower>0)after.push({...l,thickness:lower});if(z>=depth&&z<depth+l.thickness)layerIndex=i;depth+=l.thickness;});
      const a=dispersivePortStack(kx,s.wavelength,tm,yl,unit,before),b=dispersivePortStack(kx,s.wavelength,tm,unit,yr,after),fromBelow=times(b.tBack,bottom);
      const down=solve(plus(eye(n),times(a.rBack,b.r),-1),plus(times(a.t,top),times(a.rBack,fromBelow))),up=plus(times(b.r,down),fromBelow);f=plus(down,up);g=plus(down,up,-1);
      const l=layers[Math.max(0,layerIndex)];inv=solve(complexConvolution(n,l.fill,l.ridge,l.gap),eye(n));
    }
    const fields=scalarVectors(f,g,kx,inv,tm);
    for(let ix=0;ix<size;ix++){
      const x=v.bounds.xMin+ix/(size-1)*(v.bounds.xMax-v.bounds.xMin),average={ee:[0,0,0],hh:[0,0,0],s:[0,0,0]};
      for(let sample=0;sample<count;sample++){const field=reconstruct(fields.e,fields.h,kx,ky,x,0,k0,sample),m=moments(field.e,field.h);for(let c=0;c<3;c++){average.ee[c]+=weights[sample]*m.ee[c];average.hh[c]+=weights[sample]*m.hh[c];average.s[c]+=weights[sample]*m.s[c];}}
      const ridge=insideRidge(x,s.period,s.fill),eps=z<=0?left:z>=height?right:ridge?layers[layerIndex].ridge:layers[layerIndex].gap;
      const energy=z<=0?leftEnergy:z>=height?rightEnergy:ridge?energies[layerIndex].ridge:energies[layerIndex].gap;
      for(let iy=0;iy<size;iy++)writeMoments(v,ix+size*(iz+size*iy),average,s.incidentIndex,tm?1/s.incidentIndex**2:1,s.wavelength,eps.im,energy);
    }
    progress?.((iz+1)/size);
  }
  let depth=0;for(const [layerIndex,l] of layers.entries()){
    for(let i=-2;i<=1;i++)for(const part of ['ridge','gap'] as const){
      const start=Math.max(v.bounds.xMin,(i+(part==='ridge'?-l.fill/2:l.fill/2))*s.period),end=Math.min(v.bounds.xMax,(i+(part==='ridge'?l.fill/2:1-l.fill/2))*s.period);
      if(end>start)v.boxes.push({center:[(start+end)/2,0,depth+l.thickness/2],size:[end-start,3*s.period,l.thickness],color:specs[layerIndex][part]===s.coatingMaterial?'#ffcb6b':part==='ridge'?'#7fdbca':'#b8c6e5'});
    }
    depth+=l.thickness;
  }
  const step=(v.bounds.zMax-v.bounds.zMin)/(size-1),minimumSlice=Math.min(...layers.map(l=>l.thickness));
  if(minimumSlice<step)v.notes.push(`The thinnest slice is ${minimumSlice.toFixed(1)} nm; vertical grid spacing is ${step.toFixed(1)} nm. Its internal field and dissipation profile may be unresolved.`);
  const theta=s.angle*Math.PI/180,powers=model==='averaged'?result.averaged:result.coherent;
  v.modes=[{label:'Incident reference wave',direction:[Math.sin(theta),0,Math.cos(theta)],power:1,kind:'incident'},...result.orders.flatMap((o,i)=>{
    const a:ModeArrow[]=[];for(const side of ['reflection','transmission'] as const){const angle=side==='reflection'?o.angleR:o.angleT;if(angle!==null)a.push({label:`${side==='reflection'?'R':'T'} m=${o.order}`,direction:[Math.sin(angle*Math.PI/180),0,(side==='reflection'?-1:1)*Math.cos(angle*Math.PI/180)],power:side==='reflection'?powers.r[i]:powers.t[i],kind:side});}return a;
  })];
  v.notes.push(model==='averaged'?`Thickness-averaged quadratic fields: ${count} samples, σ = ${spread} nm. This is the finite-distribution model, not the exact complete-decoherence power sum.`:'Coherent reference fields at the nominal substrate thickness.');
  v.notes.push('The volume window is attached to the grating. The remote substrate interface is outside this window but its reflections are included in the field solution. Fields are uniform along y.');
  v.notes.push('Stored energy uses the transparent-medium Brillouin coefficient ε₁ − λ dε₁/dλ. Absorbing regions have no assigned stored energy from these tables alone and are omitted from that quantity.');
  return finishVolume(v);
}
