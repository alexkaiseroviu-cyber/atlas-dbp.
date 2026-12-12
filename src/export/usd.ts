import type { MeshData } from '../domain/types';
import { recalculateNormals } from '../geometry/normals';
import { validateMesh } from '../geometry/validate';
import { createStoreZip } from './zipStore';

/**
 * ASCII USDA export with triangle mesh, normals, UVs, and display color.
 * Suitable for Blender USD import and as the payload inside USDZ.
 */
export function exportUsda(mesh: MeshData): string {
  const prepared = prepareMesh(mesh);
  const validation = validateMesh(prepared);
  if (!validation.ok) {
    throw new Error(`Cannot export invalid mesh: ${validation.issues.map((i) => i.message).join(' ')}`);
  }

  const triCount = prepared.indices.length / 3;
  const faceVertexCounts = Array.from({ length: triCount }, () => 3);
  const faceVertexIndices = Array.from(prepared.indices);
  const points = formatVec3Array(prepared.positions);
  const normals = formatVec3Array(prepared.normals);
  const uvs = formatVec2Array(prepared.uvs);
  const [r, g, b, a] = prepared.material.baseColor;
  const primName = sanitizePrimName(prepared.name);

  return `#usda 1.0
(
    defaultPrim = "${primName}"
    metersPerUnit = 1
    upAxis = "Y"
    doc = "ATLAS Studio USDA export"
)

def Xform "${primName}" (
    kind = "component"
)
{
    def Mesh "Geometry"
    {
        int[] faceVertexCounts = [${faceVertexCounts.join(', ')}]
        int[] faceVertexIndices = [${faceVertexIndices.join(', ')}]
        point3f[] points = [${points}]
        normal3f[] normals = [${normals}] (
            interpolation = "vertex"
        )
        texCoord2f[] primvars:st = [${uvs}] (
            interpolation = "vertex"
        )
        color3f[] primvars:displayColor = [(${fmt(r)}, ${fmt(g)}, ${fmt(b)})] (
            interpolation = "constant"
        )
        float[] primvars:displayOpacity = [${fmt(a)}] (
            interpolation = "constant"
        )
        float metallic = ${fmt(prepared.material.metallic)}
        float roughness = ${fmt(prepared.material.roughness)}
        uniform token subdivisionScheme = "none"
    }
}
`;
}

/**
 * USDZ = uncompressed ZIP containing a .usda payload (geometry + display material).
 * No external texture files in this writer yet — base color factors only.
 */
export function exportUsdz(mesh: MeshData): ArrayBuffer {
  const usda = exportUsda(mesh);
  const base = sanitizeFileStem(mesh.name || 'atlas-asset');
  const payload = new TextEncoder().encode(usda);
  return createStoreZip([{ path: `${base}.usda`, data: payload }]);
}

function prepareMesh(mesh: MeshData): MeshData {
  let prepared = mesh;
  if (prepared.normals.length !== prepared.positions.length) {
    prepared = recalculateNormals(prepared);
  }
  if (prepared.uvs.length !== (prepared.positions.length / 3) * 2) {
    prepared = {
      ...prepared,
      uvs: new Float32Array((prepared.positions.length / 3) * 2),
    };
  }
  return prepared;
}

function formatVec3Array(values: Float32Array): string {
  const parts: string[] = [];
  for (let i = 0; i < values.length; i += 3) {
    parts.push(`(${fmt(values[i])}, ${fmt(values[i + 1])}, ${fmt(values[i + 2])})`);
  }
  return parts.join(', ');
}

function formatVec2Array(values: Float32Array): string {
  const parts: string[] = [];
  for (let i = 0; i < values.length; i += 2) {
    parts.push(`(${fmt(values[i])}, ${fmt(values[i + 1])})`);
  }
  return parts.join(', ');
}

function fmt(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return Number(value.toFixed(6)).toString();
}

function sanitizePrimName(value: string): string {
  const cleaned = value.trim().replace(/[^\w]+/g, '_') || 'AtlasAsset';
  return /^[A-Za-z_]/.test(cleaned) ? cleaned : `Asset_${cleaned}`;
}

function sanitizeFileStem(value: string): string {
  return value.trim().replace(/[^\w.-]+/g, '_').replace(/^_+|_+$/g, '') || 'atlas-asset';
}
