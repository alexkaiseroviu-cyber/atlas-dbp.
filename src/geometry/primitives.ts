import type { MeshData } from '../domain/types';
import { createMaterial } from './mesh';
import { recalculateNormals } from './normals';

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Unit cube centered at origin, 1m edge. */
export function createBoxMesh(name = 'Box', size = 1): MeshData {
  const h = size / 2;
  const positions = new Float32Array([
    -h, -h, h,  h, -h, h,  h, h, h,  -h, h, h,
    -h, -h, -h, -h, h, -h,  h, h, -h,  h, -h, -h,
    -h, h, -h, -h, h, h,  h, h, h,  h, h, -h,
    -h, -h, -h,  h, -h, -h,  h, -h, h, -h, -h, h,
    h, -h, -h,  h, h, -h,  h, h, h,  h, -h, h,
    -h, -h, -h, -h, -h, h, -h, h, h, -h, h, -h,
  ]);
  const uvs = new Float32Array([
    0, 0, 1, 0, 1, 1, 0, 1,
    0, 0, 1, 0, 1, 1, 0, 1,
    0, 0, 1, 0, 1, 1, 0, 1,
    0, 0, 1, 0, 1, 1, 0, 1,
    0, 0, 1, 0, 1, 1, 0, 1,
    0, 0, 1, 0, 1, 1, 0, 1,
  ]);
  const indices = new Uint32Array([
    0, 1, 2, 0, 2, 3,
    4, 5, 6, 4, 6, 7,
    8, 9, 10, 8, 10, 11,
    12, 13, 14, 12, 14, 15,
    16, 17, 18, 16, 18, 19,
    20, 21, 22, 20, 22, 23,
  ]);
  return recalculateNormals({
    id: uid('mesh'),
    name,
    positions,
    normals: new Float32Array(positions.length),
    uvs,
    indices,
    unitScale: 1,
    material: createMaterial({ name: `${name} Material` }),
    source: 'implemented',
    sourceNote: 'Procedural box primitive',
  });
}

/**
 * Icosphere used by the local preview reconstructor.
 * subdivisions 1–3 keep mobile memory reasonable.
 */
export function createIcosphereMesh(
  name = 'ScanPreview',
  radius = 0.5,
  subdivisions = 2,
  deformSeed = 1,
): MeshData {
  const t = (1 + Math.sqrt(5)) / 2;
  let vertices: Array<[number, number, number]> = [
    [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
    [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
    [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
  ].map(([x, y, z]) => normalize3(x, y, z));

  let faces: Array<[number, number, number]> = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];

  const midCache = new Map<string, number>();
  const midpoint = (a: number, b: number): number => {
    const key = a < b ? `${a}:${b}` : `${b}:${a}`;
    const cached = midCache.get(key);
    if (cached !== undefined) return cached;
    const [ax, ay, az] = vertices[a];
    const [bx, by, bz] = vertices[b];
    const index = vertices.length;
    vertices.push(normalize3(ax + bx, ay + by, az + bz));
    midCache.set(key, index);
    return index;
  };

  const levels = Math.max(0, Math.min(3, Math.floor(subdivisions)));
  for (let level = 0; level < levels; level++) {
    const next: Array<[number, number, number]> = [];
    midCache.clear();
    for (const [a, b, c] of faces) {
      const ab = midpoint(a, b);
      const bc = midpoint(b, c);
      const ca = midpoint(c, a);
      next.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    faces = next;
  }

  // Mild deterministic deformation so each capture session produces distinct geometry.
  const rng = mulberry32(deformSeed >>> 0);
  vertices = vertices.map(([x, y, z]) => {
    const noise = 1 + (rng() - 0.5) * 0.12;
    return [x * radius * noise, y * radius * noise, z * radius * noise];
  });

  const positions = new Float32Array(vertices.length * 3);
  const uvs = new Float32Array(vertices.length * 2);
  vertices.forEach(([x, y, z], i) => {
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
    const u = 0.5 + Math.atan2(z, x) / (2 * Math.PI);
    const v = 0.5 - Math.asin(Math.max(-1, Math.min(1, y / (radius || 1)))) / Math.PI;
    uvs[i * 2] = u;
    uvs[i * 2 + 1] = v;
  });

  const indices = new Uint32Array(faces.length * 3);
  faces.forEach(([a, b, c], i) => {
    indices[i * 3] = a;
    indices[i * 3 + 1] = b;
    indices[i * 3 + 2] = c;
  });

  return recalculateNormals({
    id: uid('mesh'),
    name,
    positions,
    normals: new Float32Array(positions.length),
    uvs,
    indices,
    unitScale: 1,
    material: createMaterial({
      name: `${name} Material`,
      baseColorHex: '#8FA3B5',
      baseColor: [0.56, 0.64, 0.71, 1],
      roughness: 0.62,
      metallic: 0.08,
    }),
    source: 'development_fixture',
    sourceNote:
      'Local preview reconstruction mesh (icosphere). Not photogrammetry output. Full SfM/MVS pending licensed engine approval.',
  });
}

function normalize3(x: number, y: number, z: number): [number, number, number] {
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
