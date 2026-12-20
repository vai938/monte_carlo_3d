/**
 * Monte Carlo estimators of π.
 *
 * Every estimator draws points uniformly from a bounding region whose volume is
 * known without reference to π, counts how many land inside a target body, and
 * inverts the expected hit fraction to recover π.
 *
 *   sphere       Unit ball inside the cube [-1, 1]^3. P(hit) = π/6, so π̂ = 6k/n.
 *                The estimator used by the original version of this site.
 *   octahedron   Regular octahedron inscribed in the unit ball, points drawn
 *                uniformly in the ball. P(hit) = (4/3) / (4π/3) = 1/π, so π̂ = n/k.
 *   icosahedron  Regular icosahedron inscribed in the unit ball, same sampling.
 *                P(hit) = V_ico / (4π/3), so π̂ = (3 V_ico / 4) · n/k.
 *
 * Points in the unit ball are produced by rejection from the cube, so no
 * trigonometric (and therefore π-dependent) transform is ever used.
 *
 * The 2D comparison is the classic dartboard: unit disc in [-1, 1]^2,
 * P(hit) = π/4, so π̂ = 4k/n.
 */

import type { Rng } from './rng';

export type EstimatorId = 'sphere' | 'octahedron' | 'icosahedron';
export type BoundingRegion = 'cube' | 'ball';

export type Vec3 = readonly [number, number, number];

export interface Polyhedron {
  vertices: Vec3[];
  /** Pairs of vertex indices. */
  edges: [number, number][];
  /** Outward unit normals and plane offsets: a point p is inside iff n·p ≤ d for every face. */
  faces: { normal: Vec3; offset: number }[];
  volume: number;
}

export interface Estimator {
  id: EstimatorId;
  name: string;
  /** One-line description of target body and bounding region. */
  summary: string;
  /** True for the estimator the original version of this site implemented. */
  original: boolean;
  bounding: BoundingRegion;
  /** Present for the polyhedral estimators; drawn in the scene. */
  polyhedron?: Polyhedron;
  /** Writes a uniformly distributed point of the bounding region into out. */
  sample(rng: Rng, out: Float64Array): void;
  inside(x: number, y: number, z: number): boolean;
  /** π̂ from k hits out of n samples. NaN when undefined (n = 0, or k = 0 for ratio estimators). */
  estimate(hits: number, n: number): number;
  /** Binomial standard error of π̂, evaluated at the observed hit fraction. */
  standardError(hits: number, n: number): number;
  /** Standard deviation of π̂ at sample size n using the exact hit probability. Reference only. */
  expectedSigma(n: number): number;
  /** Formula shown in the interface. */
  formula: string;
}

/* ------------------------------------------------------------------------ */
/* Sampling helpers                                                          */
/* ------------------------------------------------------------------------ */

function sampleCube(rng: Rng, out: Float64Array): void {
  out[0] = 2 * rng() - 1;
  out[1] = 2 * rng() - 1;
  out[2] = 2 * rng() - 1;
}

function sampleBall(rng: Rng, out: Float64Array): void {
  // Rejection from the enclosing cube; accepts with probability π/6 ≈ 0.524.
  for (;;) {
    const x = 2 * rng() - 1;
    const y = 2 * rng() - 1;
    const z = 2 * rng() - 1;
    if (x * x + y * y + z * z <= 1) {
      out[0] = x;
      out[1] = y;
      out[2] = z;
      return;
    }
  }
}

/* ------------------------------------------------------------------------ */
/* Polyhedra (all with circumradius 1)                                       */
/* ------------------------------------------------------------------------ */

const PHI = (1 + Math.sqrt(5)) / 2;

function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function dist2(a: Vec3, b: Vec3): number {
  const d = sub(a, b);
  return dot(d, d);
}

/**
 * Builds edges and face planes of a convex polyhedron whose faces are all
 * equilateral triangles (true for the octahedron and icosahedron). Volume
 * follows from the divergence theorem: V = Σ (1/3) · area · offset.
 */
function buildDeltahedron(raw: Vec3[]): Polyhedron {
  const scale = 1 / Math.sqrt(dot(raw[0], raw[0]));
  const vertices = raw.map((v) => [v[0] * scale, v[1] * scale, v[2] * scale] as Vec3);

  let minD2 = Infinity;
  for (let i = 0; i < vertices.length; i++) {
    for (let j = i + 1; j < vertices.length; j++) minD2 = Math.min(minD2, dist2(vertices[i], vertices[j]));
  }
  const isEdge = (i: number, j: number) => Math.abs(dist2(vertices[i], vertices[j]) - minD2) < 1e-9;

  const edges: [number, number][] = [];
  const faces: Polyhedron['faces'] = [];
  let volume = 0;

  for (let i = 0; i < vertices.length; i++) {
    for (let j = i + 1; j < vertices.length; j++) {
      if (!isEdge(i, j)) continue;
      edges.push([i, j]);
      for (let k = j + 1; k < vertices.length; k++) {
        if (!isEdge(i, k) || !isEdge(j, k)) continue;
        const a = vertices[i];
        let n = cross(sub(vertices[j], a), sub(vertices[k], a));
        if (dot(n, a) < 0) n = [-n[0], -n[1], -n[2]];
        const len = Math.sqrt(dot(n, n));
        const normal: Vec3 = [n[0] / len, n[1] / len, n[2] / len];
        const offset = dot(normal, a);
        faces.push({ normal, offset });
        volume += ((len / 2) * offset) / 3;
      }
    }
  }
  return { vertices, edges, faces, volume };
}

export const OCTAHEDRON = buildDeltahedron([
  [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
]);

// Cyclic permutations of (±1, ±φ, 0); the same orientation three.js uses.
export const ICOSAHEDRON = buildDeltahedron([
  [-1, PHI, 0], [1, PHI, 0], [-1, -PHI, 0], [1, -PHI, 0],
  [0, -1, PHI], [0, 1, PHI], [0, -1, -PHI], [0, 1, -PHI],
  [PHI, 0, -1], [PHI, 0, 1], [-PHI, 0, -1], [-PHI, 0, 1],
]);

/** Closed forms, used by the tests to check the constructed polyhedra. */
export const OCTAHEDRON_VOLUME = 4 / 3;
export const ICOSAHEDRON_EDGE = 4 / Math.sqrt(10 + 2 * Math.sqrt(5));
export const ICOSAHEDRON_VOLUME = (5 / 12) * (3 + Math.sqrt(5)) * ICOSAHEDRON_EDGE ** 3;

const ICO_FACES = ICOSAHEDRON.faces.flatMap((f) => [f.normal[0], f.normal[1], f.normal[2], f.offset]);

function insideIcosahedron(x: number, y: number, z: number): boolean {
  for (let i = 0; i < ICO_FACES.length; i += 4) {
    if (ICO_FACES[i] * x + ICO_FACES[i + 1] * y + ICO_FACES[i + 2] * z > ICO_FACES[i + 3]) return false;
  }
  return true;
}

/* ------------------------------------------------------------------------ */
/* Estimators                                                                */
/* ------------------------------------------------------------------------ */

/** Estimator of the form π̂ = c · k/n (hit probability p = π/c). */
function linear(c: number, p: number) {
  return {
    estimate: (k: number, n: number) => (n > 0 ? (c * k) / n : NaN),
    standardError: (k: number, n: number) => {
      if (n < 2) return NaN;
      const q = k / n;
      return c * Math.sqrt((q * (1 - q)) / n);
    },
    expectedSigma: (n: number) => c * Math.sqrt((p * (1 - p)) / n),
  };
}

/** Estimator of the form π̂ = c · n/k (hit probability p = c/π). Delta-method standard error. */
function reciprocal(c: number, p: number) {
  return {
    estimate: (k: number, n: number) => (k > 0 ? (c * n) / k : NaN),
    standardError: (k: number, n: number) => {
      if (k < 1 || n < 2) return NaN;
      const q = k / n;
      return ((c * n) / k) * Math.sqrt((1 - q) / (q * n));
    },
    expectedSigma: (n: number) => (c / p) * Math.sqrt((1 - p) / (p * n)),
  };
}

const ICO_CONSTANT = (3 * ICOSAHEDRON.volume) / 4;

export const ESTIMATORS: Record<EstimatorId, Estimator> = {
  sphere: {
    id: 'sphere',
    name: 'Sphere in cube',
    summary: 'Unit sphere inside the cube [−1, 1]³',
    original: true,
    bounding: 'cube',
    sample: sampleCube,
    inside: (x, y, z) => x * x + y * y + z * z <= 1,
    ...linear(6, Math.PI / 6),
    formula: 'π ≈ 6k / n',
  },
  octahedron: {
    id: 'octahedron',
    name: 'Octahedron in sphere',
    summary: 'Regular octahedron inscribed in the unit sphere',
    original: false,
    bounding: 'ball',
    polyhedron: OCTAHEDRON,
    sample: sampleBall,
    inside: (x, y, z) => Math.abs(x) + Math.abs(y) + Math.abs(z) <= 1,
    ...reciprocal(1, 1 / Math.PI),
    formula: 'π ≈ n / k',
  },
  icosahedron: {
    id: 'icosahedron',
    name: 'Icosahedron in sphere',
    summary: 'Regular icosahedron inscribed in the unit sphere',
    original: false,
    bounding: 'ball',
    polyhedron: ICOSAHEDRON,
    sample: sampleBall,
    inside: insideIcosahedron,
    ...reciprocal(ICO_CONSTANT, ICO_CONSTANT / Math.PI),
    formula: `π ≈ ${ICO_CONSTANT.toFixed(5)} n / k`,
  },
};

export const ESTIMATOR_ORDER: EstimatorId[] = ['sphere', 'octahedron', 'icosahedron'];

/** The classic 2D dartboard estimator, run alongside every 3D run for comparison. */
export const DARTBOARD = {
  name: '2D dartboard',
  formula: 'π ≈ 4k / n',
  /** Draws one point in [-1, 1]^2 and reports whether it falls in the unit disc. */
  hit(rng: Rng): boolean {
    const x = 2 * rng() - 1;
    const y = 2 * rng() - 1;
    return x * x + y * y <= 1;
  },
  ...linear(4, Math.PI / 4),
};
