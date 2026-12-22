import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createVolumeMaterial } from './rcwa-volume-material';
import { DERIVED_QUANTITIES, type DerivedQuantity, type DerivedVolume } from './rcwa-derived-volume';
export interface DerivedDisplay { threshold:number;density:number;opacity:number;orders:boolean;labels:boolean;flow:boolean;geometry:boolean;minimumPower:number }
export class DerivedFieldScene {
  private renderer:THREE.WebGLRenderer;private scene=new THREE.Scene();private camera=new THREE.PerspectiveCamera(40,1,.001,1000);private controls:OrbitControls;
  private volume=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),createVolumeMaterial());private geometry=new THREE.Group();private arrows=new THREE.Group();private texture:THREE.Data3DTexture|null=null;
  private data:DerivedVolume|null=null;private quantity:DerivedQuantity='electric';private display:DerivedDisplay={threshold:.15,density:5,opacity:.9,orders:true,labels:true,flow:false,geometry:true,minimumPower:.005};
  private frame=0;private dirty=true;private visible=true;private disposed=false;private lost=false;private observer:ResizeObserver;private intersection:IntersectionObserver;private center=new THREE.Vector3();private radius=4;private viewportFit=1;private framedBounds='';private raycaster=new THREE.Raycaster();
  constructor(private host:HTMLDivElement,onFailure:(message:string)=>void){
    this.renderer=new THREE.WebGLRenderer({antialias:true});this.renderer.setPixelRatio(1);this.renderer.setClearColor('#091728');this.volume.visible=false;
    this.host.appendChild(this.renderer.domElement);this.renderer.domElement.setAttribute('aria-label','Derived electromagnetic field volume. Drag to orbit; hover arrows for diffraction-order or energy-flux data.');
    this.controls=new OrbitControls(this.camera,this.renderer.domElement);this.controls.enableDamping=true;this.controls.addEventListener('change',()=>{this.dirty=true;});
    this.scene.add(this.volume,this.geometry,this.arrows,new THREE.HemisphereLight('#e4efff','#102030',2));
    this.observer=new ResizeObserver(()=>this.resize());this.observer.observe(host);this.intersection=new IntersectionObserver(entries=>{this.visible=entries[0]?.isIntersecting??true;this.dirty=true;});this.intersection.observe(host);
    this.contextLost=(e:Event)=>{e.preventDefault();this.lost=true;onFailure('The volume graphics context was lost. Retry the view; numerical results remain available.');};
    this.renderer.domElement.addEventListener('webglcontextlost',this.contextLost);this.renderer.domElement.addEventListener('pointermove',this.hover);this.renderer.domElement.addEventListener('pointerleave',this.leave);
    this.resize();this.animate();
  }
  private contextLost:(e:Event)=>void;
  private leave=()=>{this.renderer.domElement.title='';};
  private hover=(event:PointerEvent)=>{
    if(event.buttons)return;const rect=this.renderer.domElement.getBoundingClientRect();this.scene.updateMatrixWorld(true);this.camera.updateMatrixWorld();
    this.raycaster.params.Line.threshold=this.radius*.015;this.raycaster.setFromCamera(new THREE.Vector2((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2),this.camera);
    const hit=this.raycaster.intersectObjects(this.arrows.children,true).find(h=>h.object.userData.label);this.renderer.domElement.title=hit?.object.userData.label??'';
  };
  private animate=()=>{if(this.disposed)return;if(this.visible&&!document.hidden&&!this.lost){const changed=this.controls.update();if(changed||this.dirty){this.renderer.render(this.scene,this.camera);this.dirty=false;this.renderer.domElement.dataset.volumeReady=String(!!this.data);}}this.frame=requestAnimationFrame(this.animate);};
  private resize(){const {width,height}=this.host.getBoundingClientRect();this.camera.aspect=Math.max(1,width)/Math.max(1,height);const fit=Math.max(1,1.2/this.camera.aspect);this.camera.position.sub(this.controls.target).multiplyScalar(fit/this.viewportFit).add(this.controls.target);this.viewportFit=fit;this.camera.updateProjectionMatrix();this.renderer.setSize(Math.max(1,width),Math.max(1,height),false);this.dirty=true;}
  private clear(group:THREE.Group){group.traverse(object=>{const mesh=object as THREE.Mesh;if(group!==this.arrows)mesh.geometry?.dispose();if(mesh.material)for(const material of Array.isArray(mesh.material)?mesh.material:[mesh.material]){(material as THREE.SpriteMaterial).map?.dispose();material.dispose();}});group.clear();}
  setVolume(data:DerivedVolume|null){
    const signature=JSON.stringify(data?.bounds),changed=!!data&&signature!==this.framedBounds;this.data=data;if(data)this.framedBounds=signature;this.clear(this.geometry);this.volume.visible=!!data;
    if(!data){this.texture?.dispose();this.texture=null;this.clear(this.arrows);this.dirty=true;return;}
    const b=data.bounds,extent=new THREE.Vector3((b.xMax-b.xMin)/1000,(b.zMax-b.zMin)/1000,(b.yMax-b.yMin)/1000);this.center.set((b.xMin+b.xMax)/2000,-(b.zMin+b.zMax)/2000,(b.yMin+b.yMax)/2000);
    this.volume.position.copy(this.center);this.volume.scale.copy(extent);this.volume.material.uniforms.extent.value.copy(extent);this.radius=Math.max(extent.x,extent.y,extent.z)*1.3;
    for(const box of data.boxes){const g=new THREE.BoxGeometry(box.size[0]/1000,box.size[2]/1000,box.size[1]/1000),mesh=new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:box.color,transparent:true,opacity:.06,depthWrite:false}));mesh.position.set(box.center[0]/1000,-box.center[2]/1000,box.center[1]/1000);this.geometry.add(mesh);const edges=new THREE.LineSegments(new THREE.EdgesGeometry(g),new THREE.LineBasicMaterial({color:box.color,transparent:true,opacity:.35}));edges.position.copy(mesh.position);this.geometry.add(edges);}
    const edges=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(extent.x,extent.y,extent.z)),new THREE.LineBasicMaterial({color:'#708698',transparent:true,opacity:.2}));edges.position.copy(this.center);this.geometry.add(edges);
    this.geometry.visible=this.display.geometry;this.setQuantity(this.quantity);this.rebuildArrows();if(changed)this.setCamera('perspective');this.dirty=true;
  }
  setQuantity(quantity:DerivedQuantity){
    this.quantity=quantity;this.texture?.dispose();this.texture=null;if(!this.data)return;
    const data=this.data,size=data.size,values=data.values[quantity];const finite=quantity==='energy'?Float32Array.from(values,v=>Number.isFinite(v)?v:0):values;
    const texture=new THREE.Data3DTexture(finite,size,size,size);texture.format=THREE.RedFormat;texture.type=THREE.FloatType;texture.minFilter=texture.magFilter=quantity==='energy'||!this.renderer.extensions.has('OES_texture_float_linear')?THREE.NearestFilter:THREE.LinearFilter;texture.needsUpdate=true;this.texture=texture;
    const uniforms=this.volume.material.uniforms;uniforms.intensity.value=texture;uniforms.intensityPeak.value=data.peaks[quantity];uniforms.signedQuantity.value=DERIVED_QUANTITIES[quantity].signed?1:0;this.dirty=true;
  }
  private addArrow(direction:THREE.Vector3,origin:THREE.Vector3,length:number,color:string,label:string){
    if(direction.lengthSq()<1e-15)return;const arrow=new THREE.ArrowHelper(direction.normalize(),origin,length,color,Math.min(length*.24,this.radius*.045),Math.min(length*.11,this.radius*.02));arrow.traverse(object=>{object.userData.label=label;});this.arrows.add(arrow);
  }
  private label(text:string,power:number,position:THREE.Vector3,color:string){
    const canvas=document.createElement('canvas');canvas.width=192;canvas.height=40;const context=canvas.getContext('2d');if(!context)return;
    context.fillStyle='#091728dd';context.fillRect(0,0,192,40);context.textAlign='center';context.fillStyle=color;context.font='600 23px monospace';context.fillText(text,96,28,184);
    const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,depthTest:false,depthWrite:false}));sprite.position.copy(position);sprite.scale.set(this.radius*.28,this.radius*.0583,1);sprite.renderOrder=10;sprite.userData.label=`${text}: ${(power*100).toFixed(3)}% of incident normal power`;this.arrows.add(sprite);
  }
  private rebuildArrows(){
    this.clear(this.arrows);if(!this.data)return;const d=this.data,b=d.bounds,length=this.radius*.33;
    if(this.display.orders)for(const mode of d.modes){if(mode.kind!=='incident'&&mode.power<this.display.minimumPower)continue;
      const direction=new THREE.Vector3(mode.direction[0],-mode.direction[2],mode.direction[1]),origin=new THREE.Vector3(this.center.x,-(mode.kind==='transmission'?b.zMax:b.zMin)/1000,this.center.z);
      if(mode.kind==='incident')origin.addScaledVector(direction,-length);
      this.addArrow(direction,origin,length,mode.kind==='incident'?'#ffcb6b':mode.kind==='reflection'?'#ff8b86':'#7fdbca',`${mode.label}: ${(mode.power*100).toFixed(3)}% of incident normal power. Direction (${mode.direction.map(v=>v.toFixed(3)).join(', ')})`);
      if(this.display.labels)this.label(mode.kind==='incident'?'Incident':mode.label,mode.power,(mode.kind==='incident'?origin.clone().add(new THREE.Vector3(-this.radius*.3,0,0)):origin.clone().addScaledVector(direction,length)).clone().add(new THREE.Vector3(0,mode.kind==='transmission'?-this.radius*.06:this.radius*.06,0)),mode.kind==='incident'?'#ffcb6b':mode.kind==='reflection'?'#ff8b86':'#7fdbca');
    }
    if(this.display.flow){const size=d.size,spacing=Math.min(b.xMax-b.xMin,b.yMax-b.yMin,b.zMax-b.zMin)/1000/5;
      for(let a=1;a<=4;a++)for(let c=1;c<=3;c++)for(let e=1;e<=4;e++){
        const ix=Math.round(a/5*(size-1)),iy=Math.round(c/4*(size-1)),iz=Math.round(e/5*(size-1)),index=ix+size*(iz+size*iy),sx=d.flow[3*index],sy=d.flow[3*index+1],sz=d.flow[3*index+2],magnitude=Math.hypot(sx,sy,sz);
        if(magnitude<Math.max(1e-8,d.peaks.flux*.01))continue;
        const origin=new THREE.Vector3((b.xMin+ix/(size-1)*(b.xMax-b.xMin))/1000,-(b.zMax-iz/(size-1)*(b.zMax-b.zMin))/1000,(b.yMin+iy/(size-1)*(b.yMax-b.yMin))/1000);
        this.addArrow(new THREE.Vector3(sx,-sz,sy),origin,spacing*.8,'#c792ea',`Local ⟨S⟩ / Iref = (${sx.toFixed(3)}, ${sy.toFixed(3)}, ${sz.toFixed(3)})`);
      }
    }
    this.dirty=true;
  }
  setDisplay(display:DerivedDisplay){const redraw=display.orders!==this.display.orders||display.labels!==this.display.labels||display.flow!==this.display.flow||display.minimumPower!==this.display.minimumPower;this.display=display;const u=this.volume.material.uniforms;u.threshold.value=display.threshold;u.density.value=display.density;u.opacity.value=display.opacity;this.geometry.visible=display.geometry;if(redraw)this.rebuildArrows();this.dirty=true;}
  setCamera(view:'perspective'|'front'|'top'){
    this.controls.target.copy(this.center);const r=this.radius*this.viewportFit*1.25,offset=view==='front'?new THREE.Vector3(0,0,r*1.7):view==='top'?new THREE.Vector3(0,r*1.7,.001):new THREE.Vector3(r*.85,r*.65,r*1.2);this.camera.position.copy(this.center).add(offset);this.camera.far=r*30;this.camera.updateProjectionMatrix();this.controls.minDistance=.05;this.controls.maxDistance=r*8;this.controls.update();this.dirty=true;
  }
  zoom(factor:number){this.camera.position.sub(this.controls.target).multiplyScalar(factor).add(this.controls.target);this.controls.update();this.dirty=true;}
  dispose(){this.disposed=true;cancelAnimationFrame(this.frame);this.observer.disconnect();this.intersection.disconnect();this.controls.dispose();this.renderer.domElement.removeEventListener('webglcontextlost',this.contextLost);this.renderer.domElement.removeEventListener('pointermove',this.hover);this.renderer.domElement.removeEventListener('pointerleave',this.leave);this.clear(this.geometry);this.clear(this.arrows);this.volume.geometry.dispose();this.volume.material.dispose();this.texture?.dispose();this.renderer.dispose();this.renderer.forceContextLoss();this.renderer.domElement.remove();}
}
