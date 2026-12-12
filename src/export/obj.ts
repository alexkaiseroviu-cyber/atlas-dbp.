import type { MeshData } from '../domain/types';
import { validateMesh } from '../geometry/validate';

export function exportObj(mesh: MeshData): string {
  const validation = validateMesh(mesh);
  if (!validation.ok) {
    throw new Error(`Cannot export invalid mesh: ${validation.issues.map((i) => i.message).join(' ')}`);
  }

  const lines: string[] = [
    `# ATLAS Studio OBJ export`,
    `# ${mesh.name}`,
    `mtllib ${sanitize(mesh.name)}.mtl`,
    `o ${sanitize(mesh.name)}`,
    `usemtl ${sanitize(mesh.material.name)}`,
  ];

  for (let i = 0; i < mesh.positions.length; i += 3) {
    lines.push(`v ${fmt(mesh.positions[i])} ${fmt(mesh.positions[i + 1])} ${fmt(mesh.positions[i + 2])}`);
  }
  for (let i = 0; i < mesh.uvs.length; i += 2) {
    lines.push(`vt ${fmt(mesh.uvs[i])} ${fmt(mesh.uvs[i + 1])}`);
  }
  for (let i = 0; i < mesh.normals.length; i += 3) {
    lines.push(`vn ${fmt(mesh.normals[i])} ${fmt(mesh.normals[i + 1])} ${fmt(mesh.normals[i + 2])}`);
  }

  const hasUv = mesh.uvs.length > 0;
  const hasN = mesh.normals.length > 0;
  for (let t = 0; t < mesh.indices.length; t += 3) {
    const a = mesh.indices[t] + 1;
    const b = mesh.indices[t + 1] + 1;
    const c = mesh.indices[t + 2] + 1;
    if (hasUv && hasN) {
      lines.push(`f ${a}/${a}/${a} ${b}/${b}/${b} ${c}/${c}/${c}`);
    } else if (hasN) {
      lines.push(`f ${a}//${a} ${b}//${b} ${c}//${c}`);
    } else if (hasUv) {
      lines.push(`f ${a}/${a} ${b}/${b} ${c}/${c}`);
    } else {
      lines.push(`f ${a} ${b} ${c}`);
    }
  }

  return `${lines.join('\n')}\n`;
}

export function exportMtl(mesh: MeshData): string {
  const [r, g, b] = mesh.material.baseColor;
  return [
    `# ATLAS Studio MTL export`,
    `newmtl ${sanitize(mesh.material.name)}`,
    `Kd ${fmt(r)} ${fmt(g)} ${fmt(b)}`,
    `Ks ${fmt(mesh.material.metallic)} ${fmt(mesh.material.metallic)} ${fmt(mesh.material.metallic)}`,
    `Ns ${fmt((1 - mesh.material.roughness) * 256)}`,
    `d ${fmt(mesh.material.baseColor[3])}`,
    `illum 2`,
    '',
  ].join('\n');
}

function fmt(value: number): string {
  return Number(value.toFixed(6)).toString();
}

function sanitize(value: string): string {
  return value.trim().replace(/[^\w.-]+/g, '_').replace(/^_+|_+$/g, '') || 'atlas-asset';
}
