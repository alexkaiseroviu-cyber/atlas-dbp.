import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AssetRecord, CollectionRecord, UserPreferences } from '../domain/types';
import {
  DEFAULT_PREFERENCES,
  deserializeAsset,
  normalizeCollection,
  serializeAsset,
  type LibraryDocument,
} from './serialization';

export const LIBRARY_KEY = 'atlas.studio.library.v1';

export interface LibraryState {
  assets: AssetRecord[];
  collections: CollectionRecord[];
  preferences: UserPreferences;
}

export type LibraryLoadResult =
  | { ok: true; state: LibraryState }
  | { ok: false; error: string; preserveStoredDocument: true };

export function emptyLibrary(): LibraryState {
  return {
    assets: [],
    collections: [],
    preferences: { ...DEFAULT_PREFERENCES },
  };
}

export async function loadLibrary(): Promise<LibraryLoadResult> {
  const raw = await AsyncStorage.getItem(LIBRARY_KEY);
  if (!raw) return { ok: true, state: emptyLibrary() };
  try {
    const parsed = JSON.parse(raw) as LibraryDocument;
    if (parsed.schema !== 'atlas-studio.library' || parsed.schemaVersion !== 1) {
      return {
        ok: false,
        error: `Unsupported library schema (${String(parsed.schema)} v${String(parsed.schemaVersion)})`,
        preserveStoredDocument: true,
      };
    }
    return {
      ok: true,
      state: {
        assets: (parsed.assets || []).map(deserializeAsset),
        collections: Array.isArray(parsed.collections)
          ? parsed.collections.map((item) => normalizeCollection(item as { id: string; name: string }))
          : [],
        preferences: { ...DEFAULT_PREFERENCES, ...(parsed.preferences || {}) },
      },
    };
  } catch (error) {
    return {
      ok: false,
      error: `Library restore failed: ${error instanceof Error ? error.message : String(error)}`,
      preserveStoredDocument: true,
    };
  }
}

export async function saveLibrary(state: LibraryState): Promise<void> {
  const document: LibraryDocument = {
    schema: 'atlas-studio.library',
    schemaVersion: 1,
    savedAt: Date.now(),
    assets: state.assets.map(serializeAsset),
    collections: state.collections,
    preferences: state.preferences,
  };
  await AsyncStorage.setItem(LIBRARY_KEY, JSON.stringify(document));
}

export function upsertAsset(state: LibraryState, asset: AssetRecord): LibraryState {
  const index = state.assets.findIndex((item) => item.id === asset.id);
  const assets = [...state.assets];
  if (index >= 0) assets[index] = asset;
  else assets.unshift(asset);
  return { ...state, assets };
}

export function removeAsset(state: LibraryState, assetId: string): LibraryState {
  return {
    ...state,
    assets: state.assets.filter((item) => item.id !== assetId),
  };
}

export type AssetSortKey = 'updated' | 'name' | 'polygons' | 'created';

export function searchAssets(
  assets: AssetRecord[],
  query: string,
  opts?: {
    favoritesOnly?: boolean;
    category?: string;
    collectionId?: string;
    sort?: AssetSortKey;
  },
): AssetRecord[] {
  const q = query.trim().toLowerCase();
  const filtered = assets.filter((asset) => {
    if (opts?.favoritesOnly && !asset.favorite) return false;
    if (opts?.category && asset.category !== opts.category) return false;
    if (opts?.collectionId && !(asset.collectionIds || []).includes(opts.collectionId)) return false;
    if (!q) return true;
    const hay = `${asset.name} ${asset.category} ${asset.tags.join(' ')} ${asset.notes}`.toLowerCase();
    return hay.includes(q);
  });

  const sort = opts?.sort ?? 'updated';
  return [...filtered].sort((a, b) => {
    switch (sort) {
      case 'name':
        return a.name.localeCompare(b.name);
      case 'polygons':
        return b.polygonCount - a.polygonCount;
      case 'created':
        return b.createdAt - a.createdAt;
      case 'updated':
      default:
        return b.updatedAt - a.updatedAt;
    }
  });
}
