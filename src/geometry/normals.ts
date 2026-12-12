import type { MeshData } from '../domain/types';

function cross(
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number,
): [number, number, number] {
  return [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
}

function normalize(x: number, y: number, z: number): [number, number, number] {
  const len = Math.hypot(x, y, z);
  if (len < 1e-12) return [0, 1, 0];
  return [x / len, y / len, z / len];
}

/** Recalculate smooth vertex normals from triangle winding. */
export function recalculateNormals(mesh: MeshData): MeshData {
  const normals = new Float32Array(mesh.positions.length);
  const pos = mesh.positions;
  const idx = mesh.indices;

  for (let t = 0; t < idx.length; t += 3) {
    const i0 = idx[t] * 3;
    const i1 = idx[t + 1] * 3;
    const i2 = idx[t + 2] * 3;
    const ax = pos[i1] - pos[i0];
    const ay = pos[i1 + 1] - pos[i0 + 1];
    const az = pos[i1 + 2] - pos[i0 + 2];
    const bx = pos[i2] - pos[i0];
    const by = pos[i2 + 1] - pos[i0 + 1];
    const bz = pos[i2 + 2] - pos[i0 + 2];
    const [nx, ny, nz] = cross(ax, ay, az, bx, by, bz);
    for (const base of [i0, i1, i2]) {
      normals[base] += nx;
      normals[base + 1] += ny;
      normals[base + 2] += nz;
    }
  }

  for (let i = 0; i < normals.length; i += 3) {
    const [nx, ny, nz] = normalize(normals[i], normals[i + 1], normals[i + 2]);
    normals[i] = nx;
    normals[i + 1] = ny;
    normals[i + 2] = nz;
  }

  return { ...mesh, normals };
}

export function flipNormals(mesh: MeshData): MeshData {
  const normals = new Float32Array(mesh.normals);
  for (let i = 0; i < normals.length; i++) normals[i] *= -1;
  const indices = new Uint32Array(mesh.indices);
  for (let t = 0; t < indices.length; t += 3) {
    const tmp = indices[t + 1];
    indices[t + 1] = indices[t + 2];
    indices[t + 2] = tmp;
  }
  return { ...mesh, normals, indices };
}
