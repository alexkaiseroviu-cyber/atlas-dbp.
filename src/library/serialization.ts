import type {
  AssetRecord,
  AssetVersionSnapshot,
  CollectionRecord,
  MeshData,
  UserPreferences,
} from '../domain/types';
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

export interface SerializedVersionSnapshot extends Omit<AssetVersionSnapshot, 'mesh'> {
  mesh: SerializedMesh;
}

export interface SerializedAsset extends Omit<AssetRecord, 'mesh' | 'versions'> {
  mesh: SerializedMesh;
  versions?: SerializedVersionSnapshot[];
}

export interface LibraryDocument {
  schema: 'atlas-studio.library';
  schemaVersion: 1;
  savedAt: number;
  assets: SerializedAsset[];
  collections: CollectionRecord[];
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
  const { mesh, versions, ...rest } = asset;
  return {
    ...rest,
    mesh: serializeMesh(mesh),
    versions: (versions || []).map((snapshot) => ({
      ...snapshot,
      mesh: serializeMesh(snapshot.mesh),
    })),
  };
}

export function deserializeAsset(raw: SerializedAsset): AssetRecord {
  return {
    ...raw,
    tags: Array.isArray(raw.tags) ? raw.tags.map(String) : [],
    collectionIds: Array.isArray(raw.collectionIds) ? raw.collectionIds.map(String) : [],
    exportHistory: Array.isArray(raw.exportHistory) ? raw.exportHistory : [],
    versions: Array.isArray(raw.versions)
      ? raw.versions.map((snapshot) => ({
          ...snapshot,
          note: String(snapshot.note || ''),
          mesh: deserializeMesh(snapshot.mesh),
        }))
      : [],
    version: typeof raw.version === 'number' ? raw.version : 1,
    mesh: deserializeMesh(raw.mesh),
  };
}

export function normalizeCollection(raw: Partial<CollectionRecord> & { id: string; name: string }): CollectionRecord {
  return {
    id: String(raw.id),
    name: String(raw.name || 'Collection'),
    description: String(raw.description || ''),
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : (typeof raw.createdAt === 'number' ? raw.createdAt : Date.now()),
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
