import type { MeshData } from '../domain/types';
import { validateMesh } from '../geometry/validate';

/** Binary STL export (geometry only; materials are not part of STL). */
export function exportStlBinary(mesh: MeshData): ArrayBuffer {
  const validation = validateMesh(mesh);
  if (!validation.ok) {
    throw new Error(`Cannot export invalid mesh: ${validation.issues.map((i) => i.message).join(' ')}`);
  }

  const triCount = mesh.indices.length / 3;
  const buffer = new ArrayBuffer(84 + triCount * 50);
  const view = new DataView(buffer);
  const header = 'ATLAS Studio STL';
  for (let i = 0; i < 80; i++) {
    view.setUint8(i, i < header.length ? header.charCodeAt(i) : 0);
  }
  view.setUint32(80, triCount, true);

  let offset = 84;
  for (let t = 0; t < mesh.indices.length; t += 3) {
    const i0 = mesh.indices[t] * 3;
    const i1 = mesh.indices[t + 1] * 3;
    const i2 = mesh.indices[t + 2] * 3;
    const ax = mesh.positions[i0];
    const ay = mesh.positions[i0 + 1];
    const az = mesh.positions[i0 + 2];
    const bx = mesh.positions[i1];
    const by = mesh.positions[i1 + 1];
    const bz = mesh.positions[i1 + 2];
    const cx = mesh.positions[i2];
    const cy = mesh.positions[i2 + 1];
    const cz = mesh.positions[i2 + 2];
    const ux = bx - ax;
    const uy = by - ay;
    const uz = bz - az;
    const vx = cx - ax;
    const vy = cy - ay;
    const vz = cz - az;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;

    view.setFloat32(offset, nx, true); offset += 4;
    view.setFloat32(offset, ny, true); offset += 4;
    view.setFloat32(offset, nz, true); offset += 4;
    view.setFloat32(offset, ax, true); offset += 4;
    view.setFloat32(offset, ay, true); offset += 4;
    view.setFloat32(offset, az, true); offset += 4;
    view.setFloat32(offset, bx, true); offset += 4;
    view.setFloat32(offset, by, true); offset += 4;
    view.setFloat32(offset, bz, true); offset += 4;
    view.setFloat32(offset, cx, true); offset += 4;
    view.setFloat32(offset, cy, true); offset += 4;
    view.setFloat32(offset, cz, true); offset += 4;
    view.setUint16(offset, 0, true); offset += 2;
  }

  return buffer;
}

export function exportStlAscii(mesh: MeshData): string {
  const validation = validateMesh(mesh);
  if (!validation.ok) throw new Error('Cannot export invalid mesh.');
  const name = mesh.name.replace(/\s+/g, '_') || 'atlas';
  const lines = [`solid ${name}`];
  for (let t = 0; t < mesh.indices.length; t += 3) {
    const i0 = mesh.indices[t] * 3;
    const i1 = mesh.indices[t + 1] * 3;
    const i2 = mesh.indices[t + 2] * 3;
    const ax = mesh.positions[i0];
    const ay = mesh.positions[i0 + 1];
    const az = mesh.positions[i0 + 2];
    const bx = mesh.positions[i1];
    const by = mesh.positions[i1 + 1];
    const bz = mesh.positions[i1 + 2];
    const cx = mesh.positions[i2];
    const cy = mesh.positions[i2 + 1];
    const cz = mesh.positions[i2 + 2];
    let nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay);
    let ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    let nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    lines.push(`  facet normal ${nx} ${ny} ${nz}`);
    lines.push('    outer loop');
    lines.push(`      vertex ${ax} ${ay} ${az}`);
    lines.push(`      vertex ${bx} ${by} ${bz}`);
    lines.push(`      vertex ${cx} ${cy} ${cz}`);
    lines.push('    endloop');
    lines.push('  endfacet');
  }
  lines.push(`endsolid ${name}`);
  return `${lines.join('\n')}\n`;
}
