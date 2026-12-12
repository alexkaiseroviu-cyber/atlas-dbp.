import type { BoundingBox, MaterialDefinition, MeshData, Vec3 } from '../domain/types';

export function createMaterial(partial?: Partial<MaterialDefinition>): MaterialDefinition {
  return {
    name: partial?.name ?? 'Standard',
    baseColor: partial?.baseColor ?? [0.72, 0.74, 0.78, 1],
    metallic: partial?.metallic ?? 0.05,
    roughness: partial?.roughness ?? 0.55,
    textureResolution: partial?.textureResolution ?? 1024,
    hasBaseColorMap: partial?.hasBaseColorMap ?? false,
    hasNormalMap: partial?.hasNormalMap ?? false,
    hasOcclusionMap: partial?.hasOcclusionMap ?? false,
    baseColorHex: partial?.baseColorHex ?? '#B8BDC6',
  };
}

export function emptyMesh(name = 'Empty'): MeshData {
  return {
    id: `mesh-${Date.now().toString(36)}`,
    name,
    positions: new Float32Array(),
    normals: new Float32Array(),
    uvs: new Float32Array(),
    indices: new Uint32Array(),
    unitScale: 1,
    material: createMaterial(),
    source: 'implemented',
    sourceNote: 'Empty mesh',
  };
}

export function vertexCount(mesh: MeshData): number {
  return Math.floor(mesh.positions.length / 3);
}

export function triangleCount(mesh: MeshData): number {
  return Math.floor(mesh.indices.length / 3);
}

export function polygonCount(mesh: MeshData): number {
  return triangleCount(mesh);
}

export function computeBoundingBox(mesh: MeshData): BoundingBox {
  if (mesh.positions.length < 3) {
    const zero = { x: 0, y: 0, z: 0 };
    return { min: zero, max: zero, size: zero, center: zero };
  }

  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  for (let i = 0; i < mesh.positions.length; i += 3) {
    const x = mesh.positions[i];
    const y = mesh.positions[i + 1];
    const z = mesh.positions[i + 2];
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  }

  const min: Vec3 = { x: minX, y: minY, z: minZ };
  const max: Vec3 = { x: maxX, y: maxY, z: maxZ };
  const size: Vec3 = { x: maxX - minX, y: maxY - minY, z: maxZ - minZ };
  const center: Vec3 = {
    x: (minX + maxX) / 2,
    y: (minY + maxY) / 2,
    z: (minZ + maxZ) / 2,
  };
  return { min, max, size, center };
}

export function centerMeshAtOrigin(mesh: MeshData): MeshData {
  const box = computeBoundingBox(mesh);
  const positions = new Float32Array(mesh.positions);
  for (let i = 0; i < positions.length; i += 3) {
    positions[i] -= box.center.x;
    positions[i + 1] -= box.center.y;
    positions[i + 2] -= box.center.z;
  }
  return { ...mesh, positions };
}

export function scaleMesh(mesh: MeshData, factor: number): MeshData {
  if (!Number.isFinite(factor) || factor === 0) {
    throw new Error('Scale factor must be a finite non-zero number.');
  }
  const positions = new Float32Array(mesh.positions);
  for (let i = 0; i < positions.length; i++) positions[i] *= factor;
  if (factor > 0) return { ...mesh, positions };

  const normals = new Float32Array(mesh.normals);
  for (let i = 0; i < normals.length; i++) normals[i] *= -1;
  const indices = new Uint32Array(mesh.indices);
  for (let t = 0; t < indices.length; t += 3) {
    const tmp = indices[t + 1];
    indices[t + 1] = indices[t + 2];
    indices[t + 2] = tmp;
  }
  return { ...mesh, positions, normals, indices };
}

export function cloneMesh(mesh: MeshData): MeshData {
  return {
    ...mesh,
    positions: new Float32Array(mesh.positions),
    normals: new Float32Array(mesh.normals),
    uvs: new Float32Array(mesh.uvs),
    indices: new Uint32Array(mesh.indices),
    material: { ...mesh.material, baseColor: [...mesh.material.baseColor] as MaterialDefinition['baseColor'] },
  };
}

export function estimateMeshBytes(mesh: MeshData): number {
  return (
    mesh.positions.byteLength +
    mesh.normals.byteLength +
    mesh.uvs.byteLength +
    mesh.indices.byteLength +
    512
  );
}

export function meshStats(mesh: MeshData) {
  const box = computeBoundingBox(mesh);
  return {
    vertices: vertexCount(mesh),
    triangles: triangleCount(mesh),
    polygons: polygonCount(mesh),
    bounds: box,
    units: 'meters' as const,
    byteEstimate: estimateMeshBytes(mesh),
  };
}
