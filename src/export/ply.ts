import type { MeshData } from '../domain/types';
import { validateMesh } from '../geometry/validate';
import { vertexCount } from '../geometry/mesh';

export function exportPly(mesh: MeshData): string {
  const validation = validateMesh(mesh);
  if (!validation.ok) {
    throw new Error(`Cannot export invalid mesh: ${validation.issues.map((i) => i.message).join(' ')}`);
  }

  const verts = vertexCount(mesh);
  const faces = mesh.indices.length / 3;
  const lines: string[] = [
    'ply',
    'format ascii 1.0',
    `comment ATLAS Studio export — ${mesh.name}`,
    `element vertex ${verts}`,
    'property float x',
    'property float y',
    'property float z',
    'property float nx',
    'property float ny',
    'property float nz',
    'property float s',
    'property float t',
    `element face ${faces}`,
    'property list uchar int vertex_indices',
    'end_header',
  ];

  for (let i = 0; i < verts; i++) {
    const px = mesh.positions[i * 3];
    const py = mesh.positions[i * 3 + 1];
    const pz = mesh.positions[i * 3 + 2];
    const nx = mesh.normals[i * 3] ?? 0;
    const ny = mesh.normals[i * 3 + 1] ?? 1;
    const nz = mesh.normals[i * 3 + 2] ?? 0;
    const u = mesh.uvs[i * 2] ?? 0;
    const v = mesh.uvs[i * 2 + 1] ?? 0;
    lines.push(`${px} ${py} ${pz} ${nx} ${ny} ${nz} ${u} ${v}`);
  }

  for (let t = 0; t < mesh.indices.length; t += 3) {
    lines.push(`3 ${mesh.indices[t]} ${mesh.indices[t + 1]} ${mesh.indices[t + 2]}`);
  }

  return `${lines.join('\n')}\n`;
}
