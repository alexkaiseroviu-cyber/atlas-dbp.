import type { MeshData } from '../domain/types';
import { recalculateNormals } from './normals';
import { triangleCount, vertexCount } from './mesh';

/**
 * Vertex-clustering decimation.
 * Cell resolution is sized from the target vertex count so surface meshes
 * (planes/thin shells) do not collapse far below the requested ratio.
 */
export function decimateMesh(mesh: MeshData, targetRatio: number): MeshData {
  if (!(targetRatio > 0 && targetRatio <= 1)) {
    throw new Error('targetRatio must be in (0, 1].');
  }
  if (triangleCount(mesh) === 0 || targetRatio === 1) {
    return {
      ...mesh,
      positions: new Float32Array(mesh.positions),
      normals: new Float32Array(mesh.normals),
      uvs: new Float32Array(mesh.uvs),
      indices: new Uint32Array(mesh.indices),
    };
  }

  const verts = vertexCount(mesh);
  const targetVerts = Math.max(8, Math.ceil(verts * targetRatio));
  // Prefer a denser grid than cube-root volume so thin surfaces keep resolution.
  const cellCount = Math.max(4, Math.ceil(Math.sqrt(targetVerts * 1.35)));

  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < mesh.positions.length; i += 3) {
    minX = Math.min(minX, mesh.positions[i]);
    minY = Math.min(minY, mesh.positions[i + 1]);
    minZ = Math.min(minZ, mesh.positions[i + 2]);
    maxX = Math.max(maxX, mesh.positions[i]);
    maxY = Math.max(maxY, mesh.positions[i + 1]);
    maxZ = Math.max(maxZ, mesh.positions[i + 2]);
  }

  const sx = (maxX - minX) || 1;
  const sy = (maxY - minY) || 1;
  const sz = (maxZ - minZ) || 1;

  type Cluster = {
    count: number;
    x: number; y: number; z: number;
    u: number; v: number;
  };

  const clusters = new Map<string, Cluster>();
  const keyToIndex = new Map<string, number>();
  const vertexToCluster: number[] = new Array(verts);
  const clusterKeys: string[] = [];

  for (let vi = 0; vi < verts; vi++) {
    const px = mesh.positions[vi * 3];
    const py = mesh.positions[vi * 3 + 1];
    const pz = mesh.positions[vi * 3 + 2];
    const cx = Math.min(cellCount - 1, Math.floor(((px - minX) / sx) * cellCount));
    const cy = Math.min(cellCount - 1, Math.floor(((py - minY) / sy) * cellCount));
    const cz = Math.min(cellCount - 1, Math.floor(((pz - minZ) / sz) * cellCount));
    const key = `${cx}:${cy}:${cz}`;
    let clusterIndex = keyToIndex.get(key);
    if (clusterIndex === undefined) {
      clusterIndex = clusterKeys.length;
      keyToIndex.set(key, clusterIndex);
      clusterKeys.push(key);
      clusters.set(key, { count: 0, x: 0, y: 0, z: 0, u: 0, v: 0 });
    }
    const cluster = clusters.get(key)!;
    cluster.count += 1;
    cluster.x += px;
    cluster.y += py;
    cluster.z += pz;
    cluster.u += mesh.uvs[vi * 2] ?? 0;
    cluster.v += mesh.uvs[vi * 2 + 1] ?? 0;
    vertexToCluster[vi] = clusterIndex;
  }

  const positions = new Float32Array(clusterKeys.length * 3);
  const uvs = new Float32Array(clusterKeys.length * 2);
  clusterKeys.forEach((key, index) => {
    const c = clusters.get(key)!;
    positions[index * 3] = c.x / c.count;
    positions[index * 3 + 1] = c.y / c.count;
    positions[index * 3 + 2] = c.z / c.count;
    uvs[index * 2] = c.u / c.count;
    uvs[index * 2 + 1] = c.v / c.count;
  });

  const remapped: number[] = [];
  for (let t = 0; t < mesh.indices.length; t += 3) {
    const a = vertexToCluster[mesh.indices[t]];
    const b = vertexToCluster[mesh.indices[t + 1]];
    const c = vertexToCluster[mesh.indices[t + 2]];
    if (a === b || b === c || a === c) continue;
    remapped.push(a, b, c);
  }

  if (remapped.length < 3) {
    throw new Error('Decimation removed all triangles. Increase targetRatio.');
  }

  const result: MeshData = {
    ...mesh,
    positions,
    uvs,
    normals: new Float32Array(positions.length),
    indices: Uint32Array.from(remapped),
    sourceNote: `${mesh.sourceNote} · decimated to ~${Math.round(targetRatio * 100)}%`,
  };
  return recalculateNormals(result);
}
