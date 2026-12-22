import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { rectangularCell } from './rcwa-coherent-structure';
import { layoutStructure, type StructureLayer, type StructureRegion } from './rcwa-incoherent-structure';

export interface StructureDisplay { physical: boolean; exploded: boolean; showMedia: boolean; isolate: boolean; opacity: number }
export class IncoherentStructureScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(38, 1, .01, 2000);
  private controls: OrbitControls;
  private group = new THREE.Group();
  private observer: ResizeObserver;
  private intersection: IntersectionObserver;
  private frame = 0;
  private dirty = true;
  private visible = true;
  private disposed = false;
  private lost = false;
  private radius = 5;
  private viewportFit = 1;
  private insets = { left: 0, right: 0 };
  private lightTarget: THREE.Mesh | null = null;
  private lightArrow: THREE.ArrowHelper | null = null;
  private selected = '';
  private hovered = '';
  private pointer: { x: number; y: number } | null = null;
  private display: StructureDisplay = { physical: false, exploded: false, showMedia: false, isolate: false, opacity: .65 };
  private meshes: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>[] = [];
  private outlines: THREE.LineSegments[] = [];
  private down: { x: number; y: number } | null = null;
  private multiplePointers = new Set<number>();
  private dragged = false;
  private lastShape = '';
  private raycaster = new THREE.Raycaster();
  private center = new THREE.Vector3();

  constructor(private host: HTMLDivElement, private onSelect: (id: string) => void, onFailure: (message: string) => void) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setClearColor('#091728');
    this.renderer.domElement.setAttribute('aria-label', 'Interactive 3D optical stack. Drag to orbit; select materials with the layer buttons.');
    this.host.appendChild(this.renderer.domElement);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true; this.controls.dampingFactor = .1;
    this.controls.addEventListener('change', this.invalidate);
    this.scene.add(this.group, new THREE.HemisphereLight(0xddeeff, 0x263343, 2));
    const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(4, 8, 6); this.scene.add(key);
    const back = new THREE.DirectionalLight(0xabc5ff, 1.2); back.position.set(-4, 1, -4); this.scene.add(back);
    this.observer = new ResizeObserver(() => this.resize()); this.observer.observe(host);
    this.intersection = new IntersectionObserver(entries => { this.visible = entries[0]?.isIntersecting ?? true; this.dirty = true; }); this.intersection.observe(host);
    this.contextLost = event => { event.preventDefault(); this.lost = true; onFailure('The 3D graphics context was lost. Layer selection and material properties are still available.'); };
    const canvas = this.renderer.domElement;
    canvas.addEventListener('webglcontextlost', this.contextLost);
    canvas.addEventListener('pointerdown', this.pointerDown); canvas.addEventListener('pointermove', this.pointerMove);
    canvas.addEventListener('pointerup', this.pointerUp); canvas.addEventListener('pointercancel', this.pointerCancel);
    canvas.addEventListener('pointerleave', this.pointerLeave);
    this.resize(); this.animate();
  }
  private invalidate = () => { this.dirty = true; };
  private contextLost: (event: Event) => void;
  private pointerDown = (event: PointerEvent) => {
    this.multiplePointers.add(event.pointerId);
    this.setHover('');
    if (this.multiplePointers.size > 1 || event.button !== 0) { this.dragged = true; return; }
    this.down = { x: event.clientX, y: event.clientY }; this.dragged = false;
  };
  private pointerMove = (event: PointerEvent) => {
    this.pointer = event.pointerType === 'touch' ? null : { x: event.clientX, y: event.clientY };
    if (this.down && Math.hypot(event.clientX - this.down.x, event.clientY - this.down.y) > 5) this.dragged = true;
    this.refreshHover();
  };
  private pointerLeave = () => { this.pointer = null; this.setHover(''); };
  private pointerCancel = (event: PointerEvent) => {
    this.multiplePointers.delete(event.pointerId); this.down = null; this.dragged = true; this.pointerLeave();
  };
  private pointerUp = (event: PointerEvent) => {
    this.multiplePointers.delete(event.pointerId);
    const click = this.down && !this.dragged && !this.multiplePointers.size && event.button === 0;
    this.down = null;
    this.pointer = event.pointerType === 'touch' ? null : { x: event.clientX, y: event.clientY };
    if (click) {
      const hit = this.pick(event.clientX, event.clientY);
      if (hit) this.onSelect(hit.userData.regionId);
    }
    this.refreshHover();
  };
  private pick(x: number, y: number) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height || x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) return null;
    this.scene.updateMatrixWorld(true); this.camera.updateMatrixWorld();
    this.raycaster.setFromCamera(new THREE.Vector2((x - rect.left) / rect.width * 2 - 1, 1 - (y - rect.top) / rect.height * 2), this.camera);
    return this.raycaster.intersectObjects([...this.meshes.filter(m => m.visible), ...(this.lightTarget ? [this.lightTarget] : [])], false)[0]?.object ?? null;
  }
  private refreshHover() {
    const hit = this.pointer && !this.multiplePointers.size ? this.pick(this.pointer.x, this.pointer.y) : null;
    this.setHover(hit?.userData.regionId ?? '');
  }
  private setHover(id: string) {
    const canvas = this.renderer.domElement;
    canvas.style.cursor = this.multiplePointers.size ? 'grabbing' : id ? 'pointer' : 'grab';
    const region = id === 'illumination' ? this.lightTarget : this.meshes.find(m => m.userData.regionId === id);
    canvas.title = region ? `${region.userData.label} · Click to inspect` : '';
    if (this.hovered === id) return;
    this.hovered = id; this.applyAppearance();
  }
  private resize() {
    const { width, height } = this.host.getBoundingClientRect();
    const available = Math.max(220, width - this.insets.left - this.insets.right);
    this.camera.aspect = available / Math.max(1, height);
    this.camera.setViewOffset(available, Math.max(1, height), -this.insets.left, 0, Math.max(1, width), Math.max(1, height));
    const fit = Math.max(1, 1.35 / this.camera.aspect);
    this.camera.position.sub(this.controls.target).multiplyScalar(fit / this.viewportFit).add(this.controls.target);
    this.viewportFit = fit; this.camera.updateProjectionMatrix();
    this.renderer.setSize(Math.max(1, width), Math.max(1, height), false); this.dirty = true;
  }
  setInsets(left: number, right: number) {
    if (left === this.insets.left && right === this.insets.right) return;
    this.insets = { left, right }; this.resize();
  }
  private animate = () => {
    if (this.disposed) return;
    if (this.visible && !document.hidden && !this.lost) {
      const moved = this.controls.update();
      if (this.dirty || moved) this.refreshHover();
      if (this.dirty || moved) { this.renderer.render(this.scene, this.camera); this.dirty = false; this.renderer.domElement.dataset.rendered = 'true'; }
    }
    this.frame = requestAnimationFrame(this.animate);
  };
  private release() {
    this.group.traverse(object => {
      const mesh = object as THREE.Mesh;
      mesh.geometry?.dispose();
      if (mesh.material) for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) m.dispose();
    });
    this.group.clear(); this.meshes = []; this.outlines = []; this.lightTarget = null; this.lightArrow = null;
  }
  setGeometry(layers: StructureLayer[], period: number, angle: number, display: StructureDisplay, azimuth = 0) {
    this.display = display;
    const layout = layoutStructure(layers, period, display.physical, display.exploded);
    const lattice = layers.find(l=>l.lattice)?.lattice, width = lattice ? 3 : 5, depth = lattice ? 3*lattice.ratioY : 2.7;
    // Camera framing stays put while editing materials, wavelength, or selection.
    const shape = JSON.stringify([layout.map(l => [l.top, l.height]), display.physical, width, depth]);
    const reframe = !this.lastShape || shape !== this.lastShape; this.lastShape = shape;
    this.release();
    const height = layout.at(-1)!.top + layout.at(-1)!.height;
    for (const { layer, top, height: h } of layout) {
      if (layer.geometry === 'uniform' && layer.thickness === 0) continue;
      for (const region of layer.regions) {
        if (layer.kind !== 'thin' || layer.geometry === 'uniform') this.box([width, h, depth], [0, -top - h / 2, 0], region, layer);
        else if (layer.lattice) {
          const {ratioY,fillX:fx,fillY:fy}=layer.lattice;
          for(let ix=-1;ix<=1;ix++)for(let iy=-1;iy<=1;iy++){
            const add=(x0:number,x1:number,y0:number,y1:number)=>{
              if(x1<=x0||y1<=y0)return;
              this.box([x1-x0,h,(y1-y0)*ratioY],[ix+(x0+x1)/2,-top-h/2,(iy+(y0+y1)/2)*ratioY],region,layer);
            };
            for(const rectangle of rectangularCell(fx,fy,region.id.endsWith(':solid')))add(...rectangle);
          }
        } else {
          // Five complete centered unit cells. Split gap regions at window edges.
          for (let cell = -3; cell <= 2; cell++) {
            const start = Math.max(-2.5, cell + region.start), end = Math.min(2.5, cell + region.end);
            if (end > start) this.box([end - start, h, 2.7], [(start + end) / 2, -top - h / 2, 0], region, layer);
          }
        }
      }
    }
    this.center.set(0, -height / 2, 0); this.radius = Math.max(width, depth, height) * 1.1;
    const direction = new THREE.Vector3(Math.sin(angle * Math.PI / 180)*Math.cos(azimuth*Math.PI/180), -Math.cos(angle * Math.PI / 180), Math.sin(angle*Math.PI/180)*Math.sin(azimuth*Math.PI/180));
    const arrow = new THREE.ArrowHelper(direction, new THREE.Vector3(-width*.44, .8, .3), .9, '#ffcb6b', .18, .08); this.group.add(arrow); this.lightArrow = arrow;
    const target = new THREE.Mesh(new THREE.CylinderGeometry(.13, .13, 1.1, 10), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    target.position.set(-width*.44, .8, .3).addScaledVector(direction, .45);
    target.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
    target.userData = { regionId: 'illumination', label: 'Incident light' }; this.lightTarget = target; this.group.add(target);
    // Physical x / depth z / groove y map to Three.js x / -y / z.
    const origin = new THREE.Vector3(-width/2-.5, -height, depth/2+.45);
    for (const [direction, color] of [[new THREE.Vector3(1, 0, 0), '#7fdbca'], [new THREE.Vector3(0, -1, 0), '#ffcb6b'], [new THREE.Vector3(0, 0, 1), '#c792ea']] as const) this.group.add(new THREE.ArrowHelper(direction, origin, .6, color, .12, .06));
    this.setSelection(this.selected);
    if (reframe) this.setCamera('perspective'); this.dirty = true;
  }
  private box(size: number[], position: number[], region: StructureRegion, layer: StructureLayer) {
    const geometry = new THREE.BoxGeometry(size[0], size[1], size[2]);
    const material = new THREE.MeshStandardMaterial({ color: region.color, transparent: true, opacity: .6, roughness: .36, metalness: .08, depthWrite: false });
    const mesh = new THREE.Mesh(geometry, material); mesh.position.set(position[0], position[1], position[2]);
    mesh.userData = { regionId: region.id, layerId: layer.id, kind: layer.kind, gap: region.name === 'Gap' || region.name === 'Gap material', label: `${layer.name} · ${region.name}` };
    this.meshes.push(mesh); this.group.add(mesh);
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geometry), new THREE.LineBasicMaterial({ color: region.color, transparent: true, opacity: .35 }));
    edge.position.copy(mesh.position); edge.userData = { ...mesh.userData }; this.outlines.push(edge); this.group.add(edge);
  }
  setSelection(id: string) {
    this.selected = id; this.applyAppearance(); this.refreshHover();
  }
  private applyAppearance() {
    this.lightArrow?.setColor(this.hovered === 'illumination' || this.selected === 'illumination' ? new THREE.Color('#ffffff') : new THREE.Color('#ffcb6b'));
    for (const mesh of this.meshes) {
      const selected = mesh.userData.regionId === this.selected, hovered = mesh.userData.regionId === this.hovered;
      mesh.visible = (!this.display.isolate || selected) && (mesh.userData.kind !== 'exterior' || this.display.showMedia || selected);
      const translucent = mesh.userData.kind === 'exterior' || mesh.userData.gap;
      mesh.material.opacity = selected ? .95 : hovered ? (translucent ? .3 : Math.max(.8, this.display.opacity)) : translucent ? .045 : this.display.opacity;
      mesh.material.emissive.set(selected || hovered ? mesh.material.color : '#000000');
      mesh.material.emissiveIntensity = hovered ? .5 : selected ? .22 : 0;
    }
    for (const edge of this.outlines) {
      const selected = edge.userData.regionId === this.selected, hovered = edge.userData.regionId === this.hovered;
      edge.visible = (!this.display.isolate || selected) && (edge.userData.kind !== 'exterior' || this.display.showMedia || selected);
      const material = edge.material as THREE.LineBasicMaterial; material.color.set(hovered ? '#7fdbca' : selected ? '#ffffff' : '#8baac5'); material.opacity = selected || hovered ? 1 : edge.userData.kind === 'exterior' ? .15 : .25;
    }
    this.dirty = true;
  }
  setCamera(view: 'perspective' | 'front' | 'top') {
    this.controls.target.copy(this.center);
    const offset = view === 'top' ? new THREE.Vector3(0, this.radius * 1.6, .001) : view === 'front' ? new THREE.Vector3(0, 0, this.radius * 1.65) : new THREE.Vector3(this.radius, this.radius * .68, this.radius * 1.2);
    this.camera.position.copy(this.center).add(offset.multiplyScalar(this.viewportFit)); this.camera.near = .001; this.camera.far = this.radius * 30; this.camera.updateProjectionMatrix();
    this.controls.minDistance = .2; this.controls.maxDistance = this.radius * 8; this.controls.update(); this.dirty = true;
  }
  rotate(delta: number) { const offset = this.camera.position.clone().sub(this.controls.target); offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), delta); this.camera.position.copy(this.controls.target).add(offset); this.controls.update(); this.dirty = true; }
  zoom(factor: number) { this.camera.position.sub(this.controls.target).multiplyScalar(factor).add(this.controls.target); this.controls.update(); this.dirty = true; }
  dispose() {
    this.disposed = true; cancelAnimationFrame(this.frame); this.observer.disconnect(); this.intersection.disconnect(); this.controls.dispose();
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('webglcontextlost', this.contextLost); canvas.removeEventListener('pointerdown', this.pointerDown); canvas.removeEventListener('pointermove', this.pointerMove); canvas.removeEventListener('pointerup', this.pointerUp); canvas.removeEventListener('pointercancel', this.pointerCancel); canvas.removeEventListener('pointerleave', this.pointerLeave);
    this.release(); this.renderer.dispose(); this.renderer.forceContextLoss(); canvas.remove();
  }
}
