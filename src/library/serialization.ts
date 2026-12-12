import type { AssetRecord, MeshData, UserPreferences } from '../domain/types';
import { createMaterial } from '../geometry/mesh';

export interface SerializedMesh {
  id: string;
  name: string;
  positions: number[];
  normals: number[];
  uvs: number[];
  indices: number[];
  unitScale: number;
  material: MeshData['material'];
  source: MeshData['source'];
  sourceNote: string;
}

export interface SerializedAsset extends Omit<AssetRecord, 'mesh'> {
  mesh: SerializedMesh;
}

export interface LibraryDocument {
  schema: 'atlas-studio.library';
  schemaVersion: 1;
  savedAt: number;
  assets: SerializedAsset[];
  collections: AssetRecord extends never ? never : Array<{ id: string; name: string; createdAt: number }>;
  preferences: UserPreferences;
}

export function serializeMesh(mesh: MeshData): SerializedMesh {
  return {
    id: mesh.id,
    name: mesh.name,
    positions: Array.from(mesh.positions),
    normals: Array.from(mesh.normals),
    uvs: Array.from(mesh.uvs),
    indices: Array.from(mesh.indices),
    unitScale: mesh.unitScale,
    material: { ...mesh.material, baseColor: [...mesh.material.baseColor] as MeshData['material']['baseColor'] },
    source: mesh.source,
    sourceNote: mesh.sourceNote,
  };
}

export function deserializeMesh(raw: SerializedMesh): MeshData {
  return {
    id: String(raw.id),
    name: String(raw.name || 'Asset'),
    positions: Float32Array.from(raw.positions || []),
    normals: Float32Array.from(raw.normals || []),
    uvs: Float32Array.from(raw.uvs || []),
    indices: Uint32Array.from(raw.indices || []),
    unitScale: typeof raw.unitScale === 'number' ? raw.unitScale : 1,
    material: createMaterial(raw.material),
    source: raw.source,
    sourceNote: String(raw.sourceNote || ''),
  };
}

export function serializeAsset(asset: AssetRecord): SerializedAsset {
  const { mesh, ...rest } = asset;
  return { ...rest, mesh: serializeMesh(mesh) };
}

export function deserializeAsset(raw: SerializedAsset): AssetRecord {
  return {
    ...raw,
    tags: Array.isArray(raw.tags) ? raw.tags.map(String) : [],
    collectionIds: Array.isArray(raw.collectionIds) ? raw.collectionIds.map(String) : [],
    exportHistory: Array.isArray(raw.exportHistory) ? raw.exportHistory : [],
    mesh: deserializeMesh(raw.mesh),
  };
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  appearance: 'dark',
  gridVisible: true,
  axisVisible: true,
  defaultShading: 'material',
  defaultProjection: 'perspective',
  reducedMotion: false,
  measurementUnits: 'meters',
  onboardingComplete: false,
};
