import type { MeshData } from '../domain/types';
import { triangleCount, vertexCount } from './mesh';

export interface MeshValidationIssue {
  code: string;
  severity: 'error' | 'warning';
  message: string;
}

export interface MeshValidationResult {
  ok: boolean;
  issues: MeshValidationIssue[];
  vertices: number;
  triangles: number;
}

export function validateMesh(mesh: MeshData): MeshValidationResult {
  const issues: MeshValidationIssue[] = [];
  const vertices = vertexCount(mesh);
  const triangles = triangleCount(mesh);

  if (vertices === 0) {
    issues.push({ code: 'empty', severity: 'error', message: 'Mesh has no vertices.' });
  }
  if (triangles === 0) {
    issues.push({ code: 'no_triangles', severity: 'error', message: 'Mesh has no triangles.' });
  }
  if (mesh.positions.length % 3 !== 0) {
    issues.push({ code: 'positions_stride', severity: 'error', message: 'Positions length must be a multiple of 3.' });
  }
  if (mesh.normals.length !== mesh.positions.length && mesh.normals.length !== 0) {
    issues.push({ code: 'normals_mismatch', severity: 'error', message: 'Normals length must match positions.' });
  }
  if (mesh.uvs.length !== vertices * 2 && mesh.uvs.length !== 0) {
    issues.push({ code: 'uvs_mismatch', severity: 'error', message: 'UVs length must be vertexCount * 2.' });
  }
  if (mesh.indices.length % 3 !== 0) {
    issues.push({ code: 'indices_stride', severity: 'error', message: 'Indices length must be a multiple of 3.' });
  }

  let degenerate = 0;
  let outOfRange = 0;
  for (let t = 0; t < mesh.indices.length; t += 3) {
    const a = mesh.indices[t];
    const b = mesh.indices[t + 1];
    const c = mesh.indices[t + 2];
    if (a >= vertices || b >= vertices || c >= vertices) outOfRange += 1;
    if (a === b || b === c || a === c) degenerate += 1;
  }
  if (outOfRange > 0) {
    issues.push({
      code: 'index_oob',
      severity: 'error',
      message: `${outOfRange} triangles reference out-of-range vertices.`,
    });
  }
  if (degenerate > 0) {
    issues.push({
      code: 'degenerate',
      severity: 'warning',
      message: `${degenerate} degenerate triangles detected.`,
    });
  }

  if (mesh.normals.length === 0 && triangles > 0) {
    issues.push({
      code: 'missing_normals',
      severity: 'warning',
      message: 'Mesh has no normals. Recalculate before export to PBR destinations.',
    });
  }

  let nonFinite = 0;
  for (let i = 0; i < mesh.positions.length; i++) {
    if (!Number.isFinite(mesh.positions[i])) nonFinite += 1;
  }
  for (let i = 0; i < mesh.normals.length; i++) {
    if (!Number.isFinite(mesh.normals[i])) nonFinite += 1;
  }
  if (nonFinite > 0) {
    issues.push({
      code: 'non_finite',
      severity: 'error',
      message: `${nonFinite} non-finite position/normal components detected.`,
    });
  }

  const ok = !issues.some((issue) => issue.severity === 'error');
  return { ok, issues, vertices, triangles };
}

export function detectDuplicateVertices(mesh: MeshData, epsilon = 1e-6): number {
  const seen = new Set<string>();
  let duplicates = 0;
  for (let i = 0; i < mesh.positions.length; i += 3) {
    const key = [
      Math.round(mesh.positions[i] / epsilon),
      Math.round(mesh.positions[i + 1] / epsilon),
      Math.round(mesh.positions[i + 2] / epsilon),
    ].join(',');
    if (seen.has(key)) duplicates += 1;
    else seen.add(key);
  }
  return duplicates;
}
