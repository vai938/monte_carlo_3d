import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Simulation } from '../sim/engine';
import type { Estimator } from '../sim/estimators';
import { palette } from '../lib/palette';

export function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

/** sRGB hex to a vec3 the point shader writes out unchanged. */
function srgb(hex: string): THREE.Vector3 {
  const v = parseInt(hex.slice(1), 16);
  return new THREE.Vector3(((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255);
}

const POINT_VERTEX = /* glsl */ `
  attribute float inside;
  uniform float uSize;
  uniform float uPixelRatio;
  varying float vInside;
  void main() {
    vInside = inside;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * uPixelRatio * mix(0.8, 1.0, inside) * (5.0 / -mv.z);
  }
`;

const POINT_FRAGMENT = /* glsl */ `
  uniform vec3 uHit;
  uniform vec3 uMiss;
  varying float vInside;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    if (dot(c, c) > 0.25) discard;
    gl_FragColor = vec4(mix(uMiss, uHit, vInside), 1.0);
  }
`;

/** Latitude and longitude circles of the unit sphere as line segments. */
function sphereGraticule(): THREE.BufferGeometry {
  const segments = 96;
  const points: number[] = [];
  const ring = (fn: (t: number) => [number, number, number]) => {
    for (let i = 0; i < segments; i++) {
      points.push(...fn((i / segments) * Math.PI * 2), ...fn(((i + 1) / segments) * Math.PI * 2));
    }
  };
  for (const lat of [-60, -30, 0, 30, 60]) {
    const phi = (lat * Math.PI) / 180;
    const r = Math.cos(phi);
    const y = Math.sin(phi);
    ring((t) => [r * Math.cos(t), y, r * Math.sin(t)]);
  }
  for (const lon of [0, 30, 60, 90, 120, 150]) {
    const theta = (lon * Math.PI) / 180;
    ring((t) => [Math.cos(t) * Math.cos(theta), Math.sin(t), Math.cos(t) * Math.sin(theta)]);
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
}

function polyhedronEdges(estimator: Estimator): THREE.BufferGeometry | null {
  const poly = estimator.polyhedron;
  if (!poly) return null;
  const points = poly.edges.flatMap(([a, b]) => [...poly.vertices[a], ...poly.vertices[b]]);
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
}

function lines(geometry: THREE.BufferGeometry, color: string, opacity: number): THREE.LineSegments {
  return new THREE.LineSegments(
    geometry,
    new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: false }),
  );
}

/** Point size in CSS pixels, smaller as the cloud gets denser. */
function pointSize(count: number): number {
  if (count < 1) return 4;
  return Math.min(4.5, Math.max(1.5, 5.2 - 0.7 * Math.log10(count)));
}

export interface SceneOptions {
  autoRotate: boolean;
}

/**
 * Renders the stored sample points of a Simulation together with its bounding
 * region and target body. The position buffer wraps the simulation's own
 * Float32Array, so new samples are uploaded as a sub-range without copying.
 */
export class SampleScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  private readonly controls: OrbitControls;
  private readonly frame = new THREE.Group();
  private readonly material: THREE.ShaderMaterial;
  private points: THREE.Points | null = null;
  private sim: Simulation | null = null;
  private uploaded = 0;
  private dirty = true;
  private visible = true;
  private raf = 0;
  private readonly resizeObserver: ResizeObserver;
  private readonly intersectionObserver: IntersectionObserver;

  constructor(
    private readonly container: HTMLElement,
    private readonly getSim: () => Simulation,
    options: SceneOptions,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.domElement.setAttribute('aria-hidden', 'true');
    container.appendChild(this.renderer.domElement);

    this.camera.position.setFromSphericalCoords(6.9, THREE.MathUtils.degToRad(64), THREE.MathUtils.degToRad(36));
    this.camera.lookAt(0, 0, 0);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = false;
    this.controls.minDistance = 3.6;
    this.controls.maxDistance = 11;
    this.controls.autoRotateSpeed = 0.6;
    this.controls.autoRotate = options.autoRotate;
    this.controls.addEventListener('change', () => (this.dirty = true));

    // A plain wheel scrolls the page; only ctrl/⌘ + wheel (and trackpad pinch,
    // which arrives as ctrl + wheel) reaches OrbitControls and zooms. The
    // listener runs in the capture phase on the container, before the canvas.
    container.addEventListener('wheel', this.onWheel, { capture: true, passive: true });
    // Vertical one-finger swipes scroll the page; horizontal drags rotate and
    // two-finger pinch zooms. OrbitControls sets 'none' on connect.
    this.renderer.domElement.style.touchAction = 'pan-y';

    this.material = new THREE.ShaderMaterial({
      vertexShader: POINT_VERTEX,
      fragmentShader: POINT_FRAGMENT,
      uniforms: {
        uSize: { value: 4 },
        uPixelRatio: { value: this.renderer.getPixelRatio() },
        uHit: { value: srgb(palette.hit) },
        uMiss: { value: srgb(palette.miss) },
      },
    });

    this.scene.add(this.frame);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.intersectionObserver = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
    });
    this.intersectionObserver.observe(container);

    this.resize();
    this.loop();
  }

  setAutoRotate(on: boolean): void {
    this.controls.autoRotate = on;
    this.dirty = true;
  }

  /** Keyboard orbiting: angles in radians. */
  orbit(azimuth: number, polar: number): void {
    const offset = this.camera.position.clone().sub(this.controls.target);
    const spherical = new THREE.Spherical().setFromVector3(offset);
    spherical.theta += azimuth;
    spherical.phi = THREE.MathUtils.clamp(spherical.phi + polar, 0.15, Math.PI - 0.15);
    offset.setFromSpherical(spherical);
    this.camera.position.copy(this.controls.target).add(offset);
    this.camera.lookAt(this.controls.target);
    this.dirty = true;
  }

  zoom(factor: number): void {
    const offset = this.camera.position.clone().sub(this.controls.target);
    const length = THREE.MathUtils.clamp(offset.length() * factor, this.controls.minDistance, this.controls.maxDistance);
    this.camera.position.copy(this.controls.target).add(offset.setLength(length));
    this.dirty = true;
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.container.removeEventListener('wheel', this.onWheel, { capture: true });
    this.resizeObserver.disconnect();
    this.intersectionObserver.disconnect();
    this.controls.dispose();
    this.clearFrame();
    this.points?.geometry.dispose();
    this.material.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private onWheel = (event: WheelEvent): void => {
    if (!event.ctrlKey && !event.metaKey) event.stopPropagation();
  };

  private loop = (): void => {
    this.raf = requestAnimationFrame(this.loop);
    if (!this.visible) return;

    const sim = this.getSim();
    if (sim !== this.sim) this.attach(sim);
    this.upload(sim);

    this.controls.update();
    if (this.dirty) {
      this.renderer.render(this.scene, this.camera);
      this.dirty = false;
    }
  };

  private attach(sim: Simulation): void {
    const estimatorChanged = !this.sim || this.sim.estimator.id !== sim.estimator.id;
    this.sim = sim;
    this.uploaded = 0;

    if (this.points) {
      this.scene.remove(this.points);
      this.points.geometry.dispose();
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(sim.positions, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('inside', new THREE.BufferAttribute(sim.insideFlags, 1).setUsage(THREE.DynamicDrawUsage));
    geometry.setDrawRange(0, 0);
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Math.sqrt(3));
    this.points = new THREE.Points(geometry, this.material);
    this.points.frustumCulled = false;
    this.scene.add(this.points);

    if (estimatorChanged) this.buildFrame(sim.estimator);
    this.dirty = true;
  }

  private upload(sim: Simulation): void {
    const stored = sim.stored;
    if (!this.points || stored === this.uploaded) return;
    const geometry = this.points.geometry;
    const position = geometry.getAttribute('position') as THREE.BufferAttribute;
    const inside = geometry.getAttribute('inside') as THREE.BufferAttribute;
    const start = this.uploaded;
    const count = stored - start;
    position.clearUpdateRanges();
    position.addUpdateRange(start * 3, count * 3);
    position.needsUpdate = true;
    inside.clearUpdateRanges();
    inside.addUpdateRange(start, count);
    inside.needsUpdate = true;
    geometry.setDrawRange(0, stored);
    this.material.uniforms.uSize.value = pointSize(stored);
    this.uploaded = stored;
    this.dirty = true;
  }

  private buildFrame(estimator: Estimator): void {
    this.clearFrame();
    if (estimator.bounding === 'cube') {
      this.frame.add(lines(new THREE.EdgesGeometry(new THREE.BoxGeometry(2, 2, 2)), palette.ink, 0.7));
      this.frame.add(lines(sphereGraticule(), palette.hit, 0.32));
    } else {
      this.frame.add(lines(sphereGraticule(), palette.ink, 0.22));
      const edges = polyhedronEdges(estimator);
      if (edges) this.frame.add(lines(edges, palette.hit, 0.85));
    }
  }

  private clearFrame(): void {
    for (const child of [...this.frame.children]) {
      const line = child as THREE.LineSegments;
      line.geometry.dispose();
      (line.material as THREE.Material).dispose();
      this.frame.remove(child);
    }
  }

  private resize(): void {
    const { clientWidth: width, clientHeight: height } = this.container;
    if (width === 0 || height === 0) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    // Keep the whole unit cube in view on tall, narrow screens.
    this.camera.fov = width / height < 0.9 ? 30 / Math.max(width / height, 0.6) : 30;
    this.camera.updateProjectionMatrix();
    this.material.uniforms.uPixelRatio.value = this.renderer.getPixelRatio();
    this.dirty = true;
  }
}
