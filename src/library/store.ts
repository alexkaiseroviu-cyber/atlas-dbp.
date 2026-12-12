import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AssetRecord, CollectionRecord, UserPreferences } from '../domain/types';
import {
  DEFAULT_PREFERENCES,
  deserializeAsset,
  serializeAsset,
  type LibraryDocument,
} from './serialization';

export const LIBRARY_KEY = 'atlas.studio.library.v1';

export interface LibraryState {
  assets: AssetRecord[];
  collections: CollectionRecord[];
  preferences: UserPreferences;
}

export function emptyLibrary(): LibraryState {
  return {
    assets: [],
    collections: [],
    preferences: { ...DEFAULT_PREFERENCES },
  };
}

export async function loadLibrary(): Promise<LibraryState> {
  const raw = await AsyncStorage.getItem(LIBRARY_KEY);
  if (!raw) return emptyLibrary();
  try {
    const parsed = JSON.parse(raw) as LibraryDocument;
    if (parsed.schema !== 'atlas-studio.library' || parsed.schemaVersion !== 1) {
      throw new Error('Unsupported library schema');
    }
    return {
      assets: (parsed.assets || []).map(deserializeAsset),
      collections: Array.isArray(parsed.collections) ? parsed.collections : [],
      preferences: { ...DEFAULT_PREFERENCES, ...(parsed.preferences || {}) },
    };
  } catch (error) {
    throw new Error(`Library restore failed: ${error instanceof Error ? error.message : String(error)}`);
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

export function searchAssets(
  assets: AssetRecord[],
  query: string,
  opts?: { favoritesOnly?: boolean; category?: string },
): AssetRecord[] {
  const q = query.trim().toLowerCase();
  return assets.filter((asset) => {
    if (opts?.favoritesOnly && !asset.favorite) return false;
    if (opts?.category && asset.category !== opts.category) return false;
    if (!q) return true;
    const hay = `${asset.name} ${asset.category} ${asset.tags.join(' ')} ${asset.notes}`.toLowerCase();
    return hay.includes(q);
  });
}
