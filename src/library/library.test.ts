import assert from 'node:assert/strict';
import { createIcosphereMesh } from '../geometry/primitives';
import { estimateMeshBytes, polygonCount, vertexCount } from '../geometry/mesh';
import type { AssetRecord } from '../domain/types';
import {
  createCollection,
  deleteCollection,
  setAssetTags,
  toggleAssetInCollection,
} from './collections';
import { deserializeAsset, serializeAsset } from './serialization';
import { emptyLibrary, searchAssets } from './store';
import { MAX_ASSET_VERSIONS, restoreAssetVersion, snapshotAssetVersion } from './versions';

function makeAsset(name: string, now = Date.now()): AssetRecord {
  const mesh = createIcosphereMesh(name, 0.4, 1, 11);
  return {
    id: `asset-${name}`,
    name,
    createdAt: now,
    updatedAt: now,
    category: 'Tests',
    tags: [],
    favorite: false,
    collectionIds: [],
    polygonCount: polygonCount(mesh),
    vertexCount: vertexCount(mesh),
    textureResolution: mesh.material.textureResolution,
    fileSizeBytes: estimateMeshBytes(mesh),
    thumbnailColor: mesh.material.baseColorHex,
    mesh,
    exportHistory: [],
    version: 1,
    versions: [],
    license: 'owner_private',
    notes: '',
  };
}

const collection = createCollection('Props', 'Scan subjects', 1_700_000_000_000);
assert.equal(collection.name, 'Props');
assert.equal(collection.description, 'Scan subjects');

let library = emptyLibrary();
library = { ...library, collections: [collection] };

let asset = makeAsset('Chair');
asset = toggleAssetInCollection(asset, collection.id, 1_700_000_000_100);
assert.deepEqual(asset.collectionIds, [collection.id]);
asset = setAssetTags(asset, ['Wood', ' furniture ', 'wood'], 1_700_000_000_200);
assert.deepEqual(asset.tags, ['wood', 'furniture']);

library = { ...library, assets: [asset, makeAsset('Lamp', 1_700_000_000_050)] };
const byCollection = searchAssets(library.assets, '', { collectionId: collection.id });
assert.equal(byCollection.length, 1);
assert.equal(byCollection[0].name, 'Chair');

const byTag = searchAssets(library.assets, 'furniture');
assert.equal(byTag.length, 1);

const sorted = searchAssets(library.assets, '', { sort: 'name' });
assert.deepEqual(sorted.map((item) => item.name), ['Chair', 'Lamp']);

library = deleteCollection(library, collection.id);
assert.equal(library.collections.length, 0);
assert.deepEqual(library.assets[0].collectionIds, []);

let versioned = makeAsset('Versioned');
const originalPolys = versioned.polygonCount;
versioned = snapshotAssetVersion(versioned, 'before edit', 1_700_000_000_300);
assert.equal(versioned.version, 2);
assert.equal(versioned.versions.length, 1);
assert.equal(versioned.versions[0].version, 1);
assert.equal(versioned.versions[0].note, 'before edit');

// Mutate working mesh polygon count marker via a fresh mesh snapshot restore path.
versioned = {
  ...versioned,
  polygonCount: originalPolys + 10,
  notes: 'edited',
};
versioned = restoreAssetVersion(versioned, 1, 1_700_000_000_400);
assert.equal(versioned.polygonCount, originalPolys);
assert.match(versioned.notes, /Restored from v1/);

for (let i = 0; i < MAX_ASSET_VERSIONS + 2; i += 1) {
  versioned = snapshotAssetVersion(versioned, `snap ${i}`, 1_700_000_000_500 + i);
}
assert.equal(versioned.versions.length, MAX_ASSET_VERSIONS);

const roundTrip = deserializeAsset(serializeAsset(versioned));
assert.equal(roundTrip.version, versioned.version);
assert.equal(roundTrip.versions.length, versioned.versions.length);
assert.equal(roundTrip.versions[0].mesh.positions.length, versioned.versions[0].mesh.positions.length);
assert.equal(roundTrip.tags.join(','), versioned.tags.join(','));

console.log('library.test.ts passed');
