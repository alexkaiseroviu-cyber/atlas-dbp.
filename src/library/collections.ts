import type { AssetRecord, CollectionRecord } from '../domain/types';
import type { LibraryState } from './store';

export function createCollection(name: string, description = '', now = Date.now()): CollectionRecord {
  const cleaned = name.trim() || 'Untitled collection';
  return {
    id: `col-${now.toString(36)}-${Math.floor(Math.random() * 1e4).toString(36)}`,
    name: cleaned,
    description: description.trim(),
    createdAt: now,
    updatedAt: now,
  };
}

export function renameCollection(
  state: LibraryState,
  collectionId: string,
  name: string,
  now = Date.now(),
): LibraryState {
  const cleaned = name.trim();
  if (!cleaned) throw new Error('Collection name cannot be empty.');
  return {
    ...state,
    collections: state.collections.map((item) =>
      item.id === collectionId ? { ...item, name: cleaned, updatedAt: now } : item,
    ),
  };
}

export function deleteCollection(state: LibraryState, collectionId: string): LibraryState {
  return {
    ...state,
    collections: state.collections.filter((item) => item.id !== collectionId),
    assets: state.assets.map((asset) => ({
      ...asset,
      collectionIds: (asset.collectionIds || []).filter((id) => id !== collectionId),
    })),
  };
}

export function setAssetCollections(
  asset: AssetRecord,
  collectionIds: string[],
  now = Date.now(),
): AssetRecord {
  const unique = Array.from(new Set(collectionIds.map(String)));
  return {
    ...asset,
    collectionIds: unique,
    updatedAt: now,
  };
}

export function toggleAssetInCollection(
  asset: AssetRecord,
  collectionId: string,
  now = Date.now(),
): AssetRecord {
  const set = new Set(asset.collectionIds || []);
  if (set.has(collectionId)) set.delete(collectionId);
  else set.add(collectionId);
  return setAssetCollections(asset, Array.from(set), now);
}

export function setAssetTags(asset: AssetRecord, tags: string[], now = Date.now()): AssetRecord {
  const cleaned = tags
    .map((tag) => tag.trim().toLowerCase())
    .filter(Boolean);
  return {
    ...asset,
    tags: Array.from(new Set(cleaned)),
    updatedAt: now,
  };
}
