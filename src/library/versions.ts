import type { AssetRecord, AssetVersionSnapshot } from '../domain/types';
import { cloneMesh, estimateMeshBytes, polygonCount, vertexCount } from '../geometry/mesh';

export const MAX_ASSET_VERSIONS = 5;

export function createVersionSnapshot(
  asset: AssetRecord,
  note = '',
  now = Date.now(),
): AssetVersionSnapshot {
  return {
    version: asset.version,
    createdAt: now,
    note: note.trim() || `Snapshot of v${asset.version}`,
    polygonCount: asset.polygonCount,
    vertexCount: asset.vertexCount,
    textureResolution: asset.textureResolution,
    fileSizeBytes: asset.fileSizeBytes,
    thumbnailColor: asset.thumbnailColor,
    mesh: cloneMesh(asset.mesh),
  };
}

/** Freeze current mesh as a version, then bump current version number. */
export function snapshotAssetVersion(
  asset: AssetRecord,
  note = '',
  now = Date.now(),
): AssetRecord {
  const snapshot = createVersionSnapshot(asset, note, now);
  const versions = [snapshot, ...(asset.versions || [])].slice(0, MAX_ASSET_VERSIONS);
  return {
    ...asset,
    versions,
    version: asset.version + 1,
    updatedAt: now,
  };
}

/** Restore a prior snapshot into the working mesh (keeps history). */
export function restoreAssetVersion(
  asset: AssetRecord,
  versionNumber: number,
  now = Date.now(),
): AssetRecord {
  const snapshot = (asset.versions || []).find((item) => item.version === versionNumber);
  if (!snapshot) {
    throw new Error(`Version v${versionNumber} not found for asset ${asset.id}.`);
  }
  const mesh = cloneMesh(snapshot.mesh);
  return {
    ...asset,
    mesh,
    polygonCount: polygonCount(mesh),
    vertexCount: vertexCount(mesh),
    textureResolution: mesh.material.textureResolution,
    fileSizeBytes: estimateMeshBytes(mesh),
    thumbnailColor: mesh.material.baseColorHex,
    notes: `${asset.notes}\nRestored from v${versionNumber} at ${new Date(now).toISOString()}`.trim(),
    updatedAt: now,
  };
}
