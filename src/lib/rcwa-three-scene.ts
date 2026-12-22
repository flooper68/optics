import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { RCWA2DSettings } from './rcwa-2d';
import type { FieldSlice } from './rcwa-field-slice';
import type { FieldVolume } from './rcwa-field-volume';
import { createVolumeMaterial } from './rcwa-volume-material';

export interface SceneDisplay { mode: 'slice' | 'volume'; component: number; playing: boolean; fieldOpacity: number; structureOpacity: number; showField: boolean; showMedia: boolean; volumeThreshold: number; volumeDensity: number }
const vertexShader = `varying vec2 fieldUV;
void main(){fieldUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`;
const fragmentShader = `precision highp float;
uniform sampler2D realField; uniform sampler2D imaginaryField;
uniform float phase; uniform float peak; uniform float intensityPeak; uniform float opacity;
uniform int component; varying vec2 fieldUV;
void main(){
  vec3 re=texture2D(realField,fieldUV).rgb, im=texture2D(imaginaryField,fieldUV).rgb;
  vec3 wave=re*cos(phase)+im*sin(phase);
  float value=component==0 ? (dot(re,re)+dot(im,im))/max(intensityPeak,1.e-12) :
    (component==1 ? wave.x : component==2 ? wave.y : wave.z)/max(peak,1.e-12);
  vec3 low=vec3(0.003,0.009,0.021);
  vec3 high=component==0 ? vec3(0.905,0.591,0.133) : value>=0.0 ? vec3(0.147,0.745,0.624) : vec3(0.456,0.262,0.831);
  gl_FragColor=vec4(mix(low,high,clamp(abs(value),0.0,1.0)),opacity);
  #include <colorspace_fragment>
}`;

/** Physical coordinates (x,y,z) map to Three.js (x,-z,y), in micrometres. */
export class RCWAThreeScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(42, 1, .01, 200);
  private controls: OrbitControls;
  private structure = new THREE.Group();
  private media = new THREE.Group();
  private guides = new THREE.Group();
  private fieldMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private volumeMesh: THREE.Mesh<THREE.BoxGeometry, THREE.ShaderMaterial>;
  private volumeTexture: THREE.Data3DTexture | null = null;
  private observer: ResizeObserver;
  private intersection: IntersectionObserver;
  private frame = 0;
  private disposed = false;
  private visible = true;
  private lost = false;
  private dirty = true;
  private phase = 0;
  private previous = 0;
  private radius = 4;
  private settings: RCWA2DSettings | null = null;
  private textureReal: THREE.DataTexture | null = null;
  private textureImaginary: THREE.DataTexture | null = null;
  private display: SceneDisplay = { mode: 'slice', component: 0, playing: false, fieldOpacity: .9, structureOpacity: .45, showField: true, showMedia: true, volumeThreshold: .35, volumeDensity: 4 };
  private contextLost: (event: Event) => void;

  constructor(private host: HTMLElement, onFailure: (message: string) => void) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'default' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setClearColor(0x081827);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.setAttribute('aria-label', 'Interactive 3D grating and calculated electric field in slice or volume mode. Drag to orbit; use the camera buttons for keyboard control.');
    this.renderer.domElement.setAttribute('role', 'img');
    this.renderer.domElement.tabIndex = 0;
    this.host.appendChild(this.renderer.domElement);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true; this.controls.dampingFactor = .12;
    this.controls.minDistance = .3; this.controls.maxDistance = 40;
    this.controls.listenToKeyEvents(this.renderer.domElement);
    this.controls.addEventListener('change', () => { this.dirty = true; });
    this.scene.add(this.structure, this.media, this.guides);
    this.scene.add(new THREE.HemisphereLight(0xcceeff, 0x132237, 2));
    const key = new THREE.DirectionalLight(0xffffff, 2.5); key.position.set(3, 5, 4); this.scene.add(key);
    const fill = new THREE.DirectionalLight(0x8b9eff, 1.3); fill.position.set(-3, 1, -4); this.scene.add(fill);
    const material = new THREE.ShaderMaterial({ vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { realField: { value: null }, imaginaryField: { value: null }, phase: { value: 0 }, peak: { value: 1 }, intensityPeak: { value: 1 }, opacity: { value: .9 }, component: { value: 0 } } });
    this.fieldMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material); this.fieldMesh.visible = false; this.fieldMesh.name = 'calculated-field-slice'; this.scene.add(this.fieldMesh);
    this.volumeMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), createVolumeMaterial()); this.volumeMesh.visible = false; this.volumeMesh.name = 'calculated-field-volume'; this.scene.add(this.volumeMesh);
    this.observer = new ResizeObserver(() => this.resize()); this.observer.observe(host);
    this.intersection = new IntersectionObserver(entries => { this.visible = entries[0]?.isIntersecting ?? true; this.dirty = true; }); this.intersection.observe(host);
    this.contextLost = (event: Event) => { event.preventDefault(); this.lost = true; onFailure('The browser lost the 3D graphics context. Retry the 3D view; the numerical results and 2D plots remain available.'); };
    this.renderer.domElement.addEventListener('webglcontextlost', this.contextLost);
    this.resize(); this.animate(0);
  }

  private resize() {
    const { width, height } = this.host.getBoundingClientRect();
    this.camera.aspect = Math.max(1, width) / Math.max(1, height); this.camera.updateProjectionMatrix();
    this.renderer.setSize(Math.max(1, width), Math.max(1, height), false); this.dirty = true;
  }
  private animate = (now: number) => {
    if (this.disposed) return;
    const elapsed = this.previous ? Math.min(.05, (now - this.previous) / 1000) : 0; this.previous = now;
    if (this.visible && !document.hidden && !this.lost) {
      const changed = this.controls.update();
      const animated = this.display.mode === 'slice' && this.display.playing && this.display.component !== 0 && this.fieldMesh.visible;
      if (animated) { this.phase += elapsed * 2; this.fieldMesh.material.uniforms.phase.value = this.phase; }
      if (this.dirty || changed || animated) {
        this.renderer.render(this.scene, this.camera); this.dirty = false;
        this.renderer.domElement.dataset.rendered = 'true';
      }
    }
    this.frame = requestAnimationFrame(this.animate);
  };

  private release(root: THREE.Object3D) {
    const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>(), textures = new Set<THREE.Texture>();
    root.traverse(object => {
      const mesh = object as THREE.Mesh;
      if (mesh.geometry) geometries.add(mesh.geometry);
      if (mesh.material) for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) { materials.add(m); if ((m as THREE.SpriteMaterial).map) textures.add((m as THREE.SpriteMaterial).map!); }
    });
    geometries.forEach(g => g.dispose()); textures.forEach(t => t.dispose()); materials.forEach(m => m.dispose()); root.clear();
  }
  private box(group: THREE.Group, dimensions: number[], position: number[], color: number, opacity: number, solid = true) {
    const geometry = new THREE.BoxGeometry(dimensions[0], dimensions[1], dimensions[2]);
    if (solid) {
      const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: .45, metalness: .05, transparent: true, opacity, depthWrite: false }));
      mesh.position.set(position[0], position[1], position[2]); group.add(mesh);
    }
    const outline = new THREE.LineSegments(new THREE.EdgesGeometry(geometry), new THREE.LineBasicMaterial({ color, transparent: true, opacity: solid ? .7 : .3 }));
    outline.position.set(position[0], position[1], position[2]); group.add(outline);
    if (!solid) geometry.dispose();
  }
  private label(text: string, position: THREE.Vector3, color: string) {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 96;
    const context = canvas.getContext('2d')!; context.fillStyle = color; context.font = 'bold 60px system-ui'; context.textAlign = 'center'; context.textBaseline = 'middle'; context.fillText(text, 48, 48);
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false })); sprite.position.copy(position); sprite.scale.setScalar(.2); this.guides.add(sprite);
  }

  setGeometry(s: RCWA2DSettings) {
    const initial = this.settings === null; this.settings = s;
    this.setSlice(null); this.setVolume(null);
    this.release(this.structure); this.release(this.media); this.release(this.guides);
    const px = s.periodX / 1000, py = s.periodY / 1000, h = s.thickness / 1000, extension = s.wavelength / 1000, width = 3 * px, depth = 3 * py;
    this.radius = Math.max(width, depth, h + 2 * extension) * 1.25;
    this.box(this.media, [width, extension, depth], [0, extension / 2, 0], 0xa7b7d3, .025);
    this.box(this.media, [width, extension, depth], [0, -h - extension / 2, 0], 0x82aaff, .09);
    if (h > 0) {
      this.box(this.media, [width, h, depth], [0, -h / 2, 0], 0xd4c4a1, .035);
      if (s.pillarIndex === s.gapIndex || (s.fillX === 1 && s.fillY === 1)) this.box(this.structure, [width, h, depth], [0, -h / 2, 0], 0x64d9c5, this.display.structureOpacity);
      else if (s.fillX > 0 && s.fillY > 0) {
        const xs = s.fillX === 1 ? [0] : [-1, 0, 1], ys = s.fillY === 1 ? [0] : [-1, 0, 1];
        for (const x of xs) for (const y of ys) this.box(this.structure, [s.fillX === 1 ? width : px * s.fillX, h, s.fillY === 1 ? depth : py * s.fillY], [x * px, -h / 2, y * py], x === 0 && y === 0 ? 0x7fffe0 : 0x4dbfad, this.display.structureOpacity);
      }
    }
    const points: THREE.Vector3[] = [];
    for (let i = 0; i <= 3; i++) {
      points.push(new THREE.Vector3(-width / 2 + i * px, 0, -depth / 2), new THREE.Vector3(-width / 2 + i * px, 0, depth / 2));
      points.push(new THREE.Vector3(-width / 2, 0, -depth / 2 + i * py), new THREE.Vector3(width / 2, 0, -depth / 2 + i * py));
    }
    this.guides.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color: 0x7295a8, transparent: true, opacity: .5 })));
    const origin = new THREE.Vector3(-width / 2 - .12, 0, depth / 2 + .12), length = Math.min(px, py) * .55;
    for (const [label, direction, color] of [['x', new THREE.Vector3(1, 0, 0), 0xff8e96], ['y', new THREE.Vector3(0, 0, 1), 0x9ee493], ['z', new THREE.Vector3(0, -1, 0), 0x90baff]] as const) {
      this.guides.add(new THREE.ArrowHelper(direction, origin, length, color, length * .2, length * .1)); this.label(label, origin.clone().addScaledVector(direction, length * 1.2), `#${color.toString(16)}`);
    }
    const theta = s.theta * Math.PI / 180, phi = s.phi * Math.PI / 180, direction = new THREE.Vector3(Math.sin(theta) * Math.cos(phi), -Math.cos(theta), Math.sin(theta) * Math.sin(phi));
    const rayLength = extension * .8; this.guides.add(new THREE.ArrowHelper(direction, direction.clone().multiplyScalar(-rayLength), rayLength, 0xf7d080, .12, .06));
    this.media.visible = this.display.showMedia;
    this.fieldMesh.visible = false;
    this.volumeMesh.visible = false;
    this.renderer.domElement.dataset.sliceReady = 'false';
    this.renderer.domElement.dataset.volumeReady = 'false';
    if (initial) this.setCamera('perspective');
    this.dirty = true;
  }

  setSlice(field: FieldSlice | null) {
    this.textureReal?.dispose(); this.textureImaginary?.dispose(); this.textureReal = this.textureImaginary = null;
    this.fieldMesh.visible = false;
    this.renderer.domElement.dataset.sliceReady = 'false';
    if (!field || !this.settings) { this.dirty = true; return; }
    const texture = (data: Float32Array) => {
      const t = new THREE.DataTexture(data, field.width, field.height, THREE.RGBAFormat, THREE.FloatType);
      t.minFilter = t.magFilter = this.renderer.extensions.has('OES_texture_float_linear') ? THREE.LinearFilter : THREE.NearestFilter;
      t.needsUpdate = true; return t;
    };
    this.textureReal = texture(field.real); this.textureImaginary = texture(field.imaginary);
    const s = this.settings, width = 3 * s.periodX / 1000, depth = 3 * s.periodY / 1000, h = s.thickness / 1000, ext = s.wavelength / 1000;
    this.fieldMesh.geometry.dispose(); this.fieldMesh.rotation.set(0, 0, 0);
    if (field.plane === 'xy') {
      this.fieldMesh.geometry = new THREE.PlaneGeometry(width, depth); this.fieldMesh.rotation.x = Math.PI / 2;
      this.fieldMesh.position.set(0, ext - field.position * (h + 2 * ext), 0);
    } else if (field.plane === 'xz') {
      this.fieldMesh.geometry = new THREE.PlaneGeometry(width, h + 2 * ext); this.fieldMesh.position.set(0, -h / 2, (field.position - .5) * depth);
    } else {
      this.fieldMesh.geometry = new THREE.PlaneGeometry(depth, h + 2 * ext); this.fieldMesh.rotation.y = -Math.PI / 2; this.fieldMesh.position.set((field.position - .5) * width, -h / 2, 0);
    }
    const u = this.fieldMesh.material.uniforms; u.realField.value = this.textureReal; u.imaginaryField.value = this.textureImaginary;
    u.peak.value = field.peak; u.intensityPeak.value = field.intensityPeak;
    this.fieldMesh.visible = this.display.mode === 'slice' && this.display.showField; this.dirty = true;
    this.renderer.domElement.dataset.sliceReady = 'true';
    this.renderer.domElement.dataset.slicePlane = field.plane;
    this.renderer.domElement.dataset.slicePosition = String(field.position);
  }
  setVolume(volume: FieldVolume | null) {
    this.volumeTexture?.dispose(); this.volumeTexture = null; this.volumeMesh.visible = false;
    this.renderer.domElement.dataset.volumeReady = 'false';
    if (!volume || !this.settings) { this.dirty = true; return; }
    const texture = new THREE.Data3DTexture(volume.intensity, volume.size, volume.size, volume.size);
    texture.format = THREE.RedFormat; texture.type = THREE.FloatType;
    texture.minFilter = texture.magFilter = this.renderer.extensions.has('OES_texture_float_linear') ? THREE.LinearFilter : THREE.NearestFilter;
    texture.needsUpdate = true; this.volumeTexture = texture;
    const s = this.settings;
    this.volumeMesh.scale.set(3 * s.periodX / 1000, (s.thickness + 2 * s.wavelength) / 1000, 3 * s.periodY / 1000);
    this.volumeMesh.position.set(0, -s.thickness / 2000, 0);
    this.volumeMesh.material.uniforms.intensity.value = texture;
    this.volumeMesh.material.uniforms.intensityPeak.value = volume.intensityPeak;
    this.volumeMesh.material.uniforms.extent.value.copy(this.volumeMesh.scale);
    this.volumeMesh.visible = this.display.mode === 'volume' && this.display.showField;
    this.renderer.domElement.dataset.volumeReady = 'true';
    this.renderer.domElement.dataset.volumeSize = String(volume.size);
    this.dirty = true;
  }
  setDisplay(display: SceneDisplay) {
    const changedMode = this.display.mode !== display.mode;
    this.display = display;
    const u = this.fieldMesh.material.uniforms; u.component.value = display.component; u.opacity.value = display.fieldOpacity;
    this.fieldMesh.visible = display.mode === 'slice' && display.showField && !!this.textureReal; this.media.visible = display.showMedia;
    this.volumeMesh.visible = display.mode === 'volume' && display.showField && !!this.volumeTexture;
    const volume = this.volumeMesh.material.uniforms; volume.threshold.value = display.volumeThreshold; volume.density.value = display.volumeDensity; volume.opacity.value = display.fieldOpacity;
    this.renderer.domElement.dataset.fieldMode = display.mode;
    if (changedMode) { this.renderer.setPixelRatio(display.mode === 'volume' ? 1 : Math.min(window.devicePixelRatio || 1, 1.5)); this.resize(); }
    this.structure.traverse(object => { if (object instanceof THREE.Mesh && object.material instanceof THREE.MeshStandardMaterial) object.material.opacity = display.structureOpacity; });
    this.dirty = true;
  }
  setCamera(view: 'perspective' | 'top' | 'front' | 'side') {
    const target = new THREE.Vector3(0, -(this.settings?.thickness ?? 0) / 2000, 0);
    this.controls.target.copy(target); const r = this.radius;
    const offset = view === 'top' ? new THREE.Vector3(0, r * 1.8, .001) : view === 'front' ? new THREE.Vector3(0, .05, r * 1.8) : view === 'side' ? new THREE.Vector3(r * 1.8, .05, 0) : new THREE.Vector3(r * 1.05, r * .95, r * 1.3);
    this.camera.position.copy(target).add(offset); this.controls.update(); this.dirty = true;
  }
  zoom(factor: number) { this.camera.position.sub(this.controls.target).multiplyScalar(factor).add(this.controls.target); this.controls.update(); this.dirty = true; }
  rotate(angle: number) { this.camera.position.sub(this.controls.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), angle).add(this.controls.target); this.controls.update(); this.dirty = true; }
  dispose() {
    this.disposed = true; cancelAnimationFrame(this.frame); this.observer.disconnect(); this.intersection.disconnect(); this.controls.dispose();
    this.renderer.domElement.removeEventListener('webglcontextlost', this.contextLost);
    this.textureReal?.dispose(); this.textureImaginary?.dispose(); this.volumeTexture?.dispose(); this.release(this.scene);
    this.renderer.dispose(); this.renderer.domElement.remove();
  }
}
