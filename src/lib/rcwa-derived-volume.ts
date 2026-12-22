import { solveRCWA, convolution, type RCWAResult, type RCWASettings, type FieldBounds } from './rcwa';
import { beamSpectrum, type Illumination } from './rcwa-beam';
import { geometry2D, type RCWA2DResult } from './rcwa-2d';
import { fieldCoefficientsAtZ } from './rcwa-field-slice';
import { complex, add, sub, mul, scale, norm, root, propagate, multiply, type Complex } from './rcwa-math';
import { zeros, eye, solve, times, plus, slab, type Dense } from './rcwa-2d-math';
import { complexRoot, admittances, diagonal, divide } from './rcwa-dispersive';

export const DERIVED_QUANTITIES = {
  electric: { label: 'Electric field |E|²', units: '|E|² / |Eref|²', unitsTex: '|E|^2/|E_{\\mathrm{ref}}|^2', signed: false },
  magnetic: { label: 'Magnetic field |H|²', units: '|H|² / |Href|²', unitsTex: '|H|^2/|H_{\\mathrm{ref}}|^2', signed: false },
  flux: { label: 'Energy flux |⟨S⟩|', units: '|⟨S⟩| / Iref', unitsTex: '|\\langle S\\rangle|/I_{\\mathrm{ref}}', signed: false },
  fluxZ: { label: 'Normal energy flux ⟨Sz⟩', units: '⟨Sz⟩ / Iref', unitsTex: '\\langle S_z\\rangle/I_{\\mathrm{ref}}', signed: true },
  energy: { label: 'Stored energy density', units: '⟨u⟩ / uref', unitsTex: '\\langle u\\rangle/u_{\\mathrm{ref}}', signed: false },
  absorption: { label: 'Absorbed-power density', units: '⟨q⟩ / Iref · µm⁻¹', unitsTex: '\\langle q\\rangle/I_{\\mathrm{ref}}\\cdot\\mu\\mathrm{m}^{-1}', signed: false },
  Ex: { label: 'Electric component |Ex|²', units: '|Ex|² / |Eref|²', unitsTex: '|E_x|^2/|E_{\\mathrm{ref}}|^2', signed: false },
  Ey: { label: 'Electric component |Ey|²', units: '|Ey|² / |Eref|²', unitsTex: '|E_y|^2/|E_{\\mathrm{ref}}|^2', signed: false },
  Ez: { label: 'Electric component |Ez|²', units: '|Ez|² / |Eref|²', unitsTex: '|E_z|^2/|E_{\\mathrm{ref}}|^2', signed: false },
  Hx: { label: 'Magnetic component |Hx|²', units: '|Hx|² / |Href|²', unitsTex: '|H_x|^2/|H_{\\mathrm{ref}}|^2', signed: false },
  Hy: { label: 'Magnetic component |Hy|²', units: '|Hy|² / |Href|²', unitsTex: '|H_y|^2/|H_{\\mathrm{ref}}|^2', signed: false },
  Hz: { label: 'Magnetic component |Hz|²', units: '|Hz|² / |Href|²', unitsTex: '|H_z|^2/|H_{\\mathrm{ref}}|^2', signed: false },
} as const;
export type DerivedQuantity = keyof typeof DERIVED_QUANTITIES;
export interface VolumeBounds extends FieldBounds { yMin: number; yMax: number }
export interface ModeArrow { label: string; direction: [number,number,number]; power: number; kind: 'incident'|'reflection'|'transmission' }
export interface VolumeBox { center: [number,number,number]; size: [number,number,number]; color: string }
export interface DerivedVolume {
  size: number; bounds: VolumeBounds; values: Record<DerivedQuantity,Float32Array>; peaks: Record<DerivedQuantity,number>;
  flow: Float32Array; invalidEnergy: number; boxes: VolumeBox[]; modes: ModeArrow[]; notes: string[];
}
export const cget=(a:Dense,i:number,j=0):Complex=>complex(a.re[i*a.cols+j],a.im[i*a.cols+j]);
export const cset=(a:Dense,i:number,j:number,v:Complex)=>{a.re[i*a.cols+j]=v.re;a.im[i*a.cols+j]=v.im;};
export function makeVolume(size:number,bounds:VolumeBounds):DerivedVolume {
  if(!Number.isInteger(size)||size<4||size>96)throw new Error('Use 4–96 volume samples per axis.');
  return {size,bounds,values:Object.fromEntries(Object.keys(DERIVED_QUANTITIES).map(k=>[k,new Float32Array(size**3)])) as DerivedVolume['values'],peaks:Object.fromEntries(Object.keys(DERIVED_QUANTITIES).map(k=>[k,0])) as DerivedVolume['peaks'],flow:new Float32Array(3*size**3),invalidEnergy:0,boxes:[],modes:[],notes:[]};
}
/** H is represented as Z0 H. The common factors 1/(2 Z0) and epsilon0/4
 * cancel against incident plane-wave references. All products are time averages. */
export function moments(e:Complex[],h:Complex[]) {
  const ee=e.map(norm),hh=h.map(norm),s=[0,1,2].map(i=>{const j=(i+1)%3,k=(i+2)%3;return e[j].re*h[k].re+e[j].im*h[k].im-e[k].re*h[j].re-e[k].im*h[j].im;});
  return {ee,hh,s};
}
export function writeMoments(v:DerivedVolume,index:number,m:ReturnType<typeof moments>,n0:number,eRef:number,wavelength:number,epsIm:number,energyCoefficient:number|null) {
  const e=m.ee.reduce((a,b)=>a+b,0),h=m.hh.reduce((a,b)=>a+b,0),flux=n0*eRef,hRef=n0*n0*eRef;
  for(let i=0;i<3;i++){v.values[(['Ex','Ey','Ez'] as const)[i]][index]=m.ee[i]/eRef;v.values[(['Hx','Hy','Hz'] as const)[i]][index]=m.hh[i]/hRef;v.flow[3*index+i]=m.s[i]/flux;}
  v.values.electric[index]=e/eRef;v.values.magnetic[index]=h/hRef;v.values.flux[index]=Math.hypot(...m.s)/flux;v.values.fluxZ[index]=m.s[2]/flux;
  v.values.absorption[index]=2*Math.PI/wavelength*1000*epsIm*e/flux;
  if(energyCoefficient===null){v.values.energy[index]=NaN;v.invalidEnergy++;}else v.values.energy[index]=(energyCoefficient*e+h)/(2*hRef);
}
export function finishVolume(v:DerivedVolume) {
  for(const key of Object.keys(v.values) as DerivedQuantity[])for(const value of v.values[key]){
    if(!Number.isFinite(value)){if(key==='energy'&&Number.isNaN(value))continue;throw new Error('Non-finite derived field quantity.');}
    v.peaks[key]=Math.max(v.peaks[key],Math.abs(value));
  }
  return v;
}
export function reconstruct(e:Dense,h:Dense,kx:number[],ky:number[],x:number,y:number,k0:number,column=0) {
  const ev=[complex(),complex(),complex()],hv=[complex(),complex(),complex()],n=kx.length;
  for(let i=0;i<n;i++){const phase=propagate(complex(kx[i]*x+ky[i]*y),k0);for(let c=0;c<3;c++){ev[c]=add(ev[c],mul(cget(e,c*n+i,column),phase));hv[c]=add(hv[c],mul(cget(h,c*n+i,column),phase));}}
  return {e:ev,h:hv};
}
export function scalarVectors(f:Dense,g:Dense,kx:number[],inverseEps:Dense,tm:boolean) {
  const n=f.rows,e=zeros(3*n,f.cols),h=zeros(3*n,f.cols),kf=zeros(n,f.cols);
  for(let i=0;i<n;i++)for(let j=0;j<f.cols;j++)cset(kf,i,j,scale(cget(f,i,j),kx[i]));
  if(tm){const ez=times(inverseEps,kf);for(let i=0;i<n;i++)for(let j=0;j<f.cols;j++){cset(e,i,j,cget(g,i,j));cset(e,2*n+i,j,scale(cget(ez,i,j),-1));cset(h,n+i,j,cget(f,i,j));}}
  else for(let i=0;i<n;i++)for(let j=0;j<f.cols;j++){cset(e,n+i,j,cget(f,i,j));cset(h,i,j,scale(cget(g,i,j),-1));cset(h,2*n+i,j,cget(kf,i,j));}
  return {e,h};
}
export function scalarCoefficients(r:RCWAResult,z:number) {
  const s=r.settings,n=r.kx.length,tm=s.polarization==='TM',f=zeros(n,1),g=zeros(n,1),k0=2*Math.PI/s.wavelength;
  let inv:Dense;
  if(z<=0||z>=s.thickness){
    const index=z<=0?s.incidentIndex:s.substrateIndex,eps=complex(index*index),q=r.kx.map(k=>complexRoot(sub(eps,complex(k*k))));inv=diagonal(r.kx.map(()=>complex(1/(index*index))));
    for(let i=0;i<n;i++){
      const outgoing=mul(z<=0?r.reflected[i]:r.transmitted[i],propagate(q[i],k0*(z<=0?-z:z-s.thickness)));
      const incoming=z<=0&&i===s.harmonics?propagate(q[i],k0*z):complex();
      cset(f,i,0,add(incoming,outgoing));cset(g,i,0,mul(tm?divide(q[i],eps):q[i],z<=0?sub(incoming,outgoing):outgoing));
    }
  }else{
    const eps=convolution(n,s.fill,s.ridgeIndex**2,s.grooveIndex**2),dense=zeros(n);dense.re.set(eps.flat());inv=solve(dense,eye(n));
    const {w,q,a,b,linear}=r.modes,d=tm?multiply(convolution(n,s.fill,1/s.ridgeIndex**2,1/s.grooveIndex**2),w):w;
    for(let i=0;i<n;i++)for(let j=0;j<n;j++){
      const forward=mul(a[j],propagate(q[j],k0*z)),backward=mul(b[j],propagate(q[j],k0*(s.thickness-z)));
      const F=linear[j]?add(a[j],scale(b[j],k0*z)):add(forward,backward),G=linear[j]?mul(complex(0,-1),b[j]):mul(q[j],sub(forward,backward));
      cset(f,i,0,add(cget(f,i),scale(F,w[i][j])));cset(g,i,0,add(cget(g,i),scale(G,d[i][j])));
    }
  }
  return scalarVectors(f,g,r.kx,inv,tm);
}
export function modeArrows1D(result:RCWAResult):ModeArrow[] {
  const angle=result.settings.angle*Math.PI/180;
  return [{label:'Incident reference wave',direction:[Math.sin(angle),0,Math.cos(angle)],power:1,kind:'incident'},...result.orders.flatMap(o=>{
    const arrows:ModeArrow[]=[];
    for(const side of ['reflection','transmission'] as const){const a=side==='reflection'?o.reflectionAngle:o.transmissionAngle;if(a!==null)arrows.push({label:`${side==='reflection'?'R':'T'} m=${o.order}`,direction:[Math.sin(a*Math.PI/180),0,(side==='reflection'?-1:1)*Math.cos(a*Math.PI/180)],power:o[side],kind:side});}return arrows;
  })];
}
export const insideRidge=(x:number,period:number,fill:number)=>fill===1||fill>0&&Math.abs(((x/period+.5)%1+1)%1-.5)<fill/2;
export function boxes1D(v:DerivedVolume,s:RCWASettings) {
  if(s.thickness<=0)return;
  const b=v.bounds,depth=b.yMax-b.yMin;
  for(let i=Math.floor(b.xMin/s.period)-1;i<=Math.ceil(b.xMax/s.period)+1;i++){
    const x0=Math.max(b.xMin,(i-s.fill/2)*s.period),x1=Math.min(b.xMax,(i+s.fill/2)*s.period);
    if(x1>x0)v.boxes.push({center:[(x0+x1)/2,0,s.thickness/2],size:[x1-x0,depth,s.thickness],color:'#7fdbca'});
  }
}
export function derivedVolume1D(result:RCWAResult,illumination:Illumination,size=48,bounds?:FieldBounds,progress?:(fraction:number)=>void):DerivedVolume {
  const s=result.settings,beam=illumination.kind==='beam',window=bounds??{xMin:-1.5*s.period,xMax:1.5*s.period,zMin:-s.wavelength,zMax:s.thickness+s.wavelength};
  const v=makeVolume(size,{...window,yMin:-1.5*s.period,yMax:1.5*s.period}),k0=2*Math.PI/s.wavelength;
  const solutions=beam?beamSpectrum(s,illumination.radius,illumination.samples).components.map(c=>({r:solveRCWA({...s,angle:c.angle}),weight:c.weight})):[{r:result,weight:1}];
  const eRef=s.polarization==='TM'?1/s.incidentIndex**2:1;
  for(let iz=0;iz<size;iz++){
    const z=v.bounds.zMax-iz/(size-1)*(v.bounds.zMax-v.bounds.zMin),coeff=solutions.map(a=>({...a,...scalarCoefficients(a.r,z)}));
    for(let ix=0;ix<size;ix++){
      const x=v.bounds.xMin+ix/(size-1)*(v.bounds.xMax-v.bounds.xMin),e=[complex(),complex(),complex()],h=[complex(),complex(),complex()];
      for(const a of coeff){const field=reconstruct(a.e,a.h,a.r.kx,a.r.kx.map(()=>0),x,0,k0);for(let c=0;c<3;c++){e[c]=add(e[c],scale(field.e[c],a.weight));h[c]=add(h[c],scale(field.h[c],a.weight));}}
      const eps=z<=0?s.incidentIndex**2:z>=s.thickness?s.substrateIndex**2:(insideRidge(x,s.period,s.fill)?s.ridgeIndex:s.grooveIndex)**2,local=moments(e,h);
      for(let iy=0;iy<size;iy++)writeMoments(v,ix+size*(iz+size*iy),local,s.incidentIndex,eRef,s.wavelength,0,eps);
    }
    progress?.((iz+1)/size);
  }
  v.modes=modeArrows1D(result);boxes1D(v,s);
  v.notes.push('The 1D solution is uniform along y; the volume is its exact extrusion along the grooves.');
  if(beam)v.notes.push('Fields use coherent angular-spectrum superposition. Mode arrows are central-angle plane-wave diagnostics, not integrated beam powers.');
  return finishVolume(v);
}

/** H reconstruction uses the same reference-port state as the electric field.
 * Exterior H=K×E; internal tangential H=J(a-b), Hz=Kx Ey-Ky Ex. */
export function electromagnetic2D(result:RCWA2DResult,z:number,geometry=geometry2D(result.settings)) {
  const e=fieldCoefficientsAtZ(result,z,geometry),s=result.settings,n=result.orders.length,h=zeros(3*n,1),k0=2*Math.PI/s.wavelength;
  if(z<=0||z>=s.thickness){
    const above=z<=0,index=above?s.incidentIndex:s.substrateIndex,distance=above?-z:z-s.thickness,out=above?result.reflected:result.transmitted;
    for(let i=0;i<n;i++){
      const o=result.orders[i],q=complexRoot(complex(index*index-o.kx*o.kx-o.ky*o.ky));
      const addWave=(source:Dense,kz:Complex,phase:Complex)=>{
        const ex=mul(cget(source,i),phase),ey=mul(cget(source,n+i),phase),ez=mul(cget(source,2*n+i),phase);
        const hh=[sub(scale(ez,o.ky),mul(kz,ey)),sub(mul(kz,ex),scale(ez,o.kx)),sub(scale(ey,o.kx),scale(ex,o.ky))];
        hh.forEach((v,c)=>cset(h,c*n+i,0,add(cget(h,c*n+i),v)));
      };
      addWave(out,scale(q,above?-1:1),propagate(q,k0*distance));
      if(above&&o.m===0&&o.n===0)addWave(result.incident,q,propagate(q,-k0*distance));
    }
  }else{
    const upper=slab(geometry.g,k0*z),lower=slab(geometry.g,k0*(s.thickness-z)),fromBelow=times(lower.tBack,result.bottomBackward);
    const forward=solve(plus(eye(2*n),times(upper.rBack,lower.r),-1),plus(times(upper.t,result.topForward),times(upper.rBack,fromBelow)));
    const difference=plus(forward,plus(times(lower.r,forward),fromBelow),-1);
    for(let i=0;i<n;i++){cset(h,i,0,scale(cget(difference,n+i),-1));cset(h,n+i,0,cget(difference,i));cset(h,2*n+i,0,sub(scale(cget(e,n+i),result.orders[i].kx),scale(cget(e,i),result.orders[i].ky)));}
  }
  return {e,h};
}
export function derivedVolume2D(result:RCWA2DResult,size=48,progress?:(fraction:number)=>void):DerivedVolume {
  const s=result.settings,v=makeVolume(size,{xMin:-1.5*s.periodX,xMax:1.5*s.periodX,yMin:-1.5*s.periodY,yMax:1.5*s.periodY,zMin:-s.wavelength,zMax:s.thickness+s.wavelength}),g=geometry2D(s),k0=2*Math.PI/s.wavelength;
  const kx=result.orders.map(o=>o.kx),ky=result.orders.map(o=>o.ky);
  for(let iz=0;iz<size;iz++){
    const z=v.bounds.zMax-iz/(size-1)*(v.bounds.zMax-v.bounds.zMin),c=electromagnetic2D(result,z,g);
    for(let iy=0;iy<size;iy++)for(let ix=0;ix<size;ix++){
      const x=v.bounds.xMin+ix/(size-1)*(v.bounds.xMax-v.bounds.xMin),y=v.bounds.yMin+iy/(size-1)*(v.bounds.yMax-v.bounds.yMin),f=reconstruct(c.e,c.h,kx,ky,x,y,k0);
      const eps=z<=0?s.incidentIndex**2:z>=s.thickness?s.substrateIndex**2:(insideRidge(x,s.periodX,s.fillX)&&insideRidge(y,s.periodY,s.fillY)?s.pillarIndex:s.gapIndex)**2;
      writeMoments(v,ix+size*(iz+size*iy),moments(f.e,f.h),s.incidentIndex,1,s.wavelength,0,eps);
    }
    progress?.((iz+1)/size);
  }
  const theta=s.theta*Math.PI/180,phi=s.phi*Math.PI/180;
  v.modes=[{label:'Incident wave',direction:[Math.sin(theta)*Math.cos(phi),Math.sin(theta)*Math.sin(phi),Math.cos(theta)],power:1,kind:'incident'},...result.orders.flatMap(o=>{
    const a:ModeArrow[]=[];for(const side of ['reflection','transmission'] as const){const theta=side==='reflection'?o.thetaR:o.thetaT;if(theta!==null){const t=theta*Math.PI/180,p=o.azimuth*Math.PI/180;a.push({label:`${side==='reflection'?'R':'T'} (${o.m},${o.n})`,direction:[Math.sin(t)*Math.cos(p),Math.sin(t)*Math.sin(p),(side==='reflection'?-1:1)*Math.cos(t)],power:o[side],kind:side});}}return a;
  })];
  if(s.thickness>0&&s.fillX>0&&s.fillY>0)for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)v.boxes.push({center:[x*s.periodX,y*s.periodY,s.thickness/2],size:[s.periodX*s.fillX,s.periodY*s.fillY,s.thickness],color:'#7fdbca'});
  return finishVolume(v);
}
