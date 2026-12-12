import assert from 'node:assert/strict';
import {
  VEHICLE_CATALOG_STORAGE_KEY,
  applyImportedCatalog,
  importCatalogDocument,
  initialCatalogLifecycle,
  persistCatalogLifecycle,
  resolveCatalogDocument,
  restoreCatalogLifecycle,
  wouldOverwriteStorageOnFailedRestore,
} from './catalogPersistence.ts';
import {
  EMPTY_VEHICLE_CATALOG,
  importVehicleCatalog,
  stableVehicleId,
  type FieldEvidence,
  type SourceReference,
  type VehicleCatalogRecord,
} from './vehicleCatalog.ts';

const source: SourceReference = {
  id: 'source-official-test',
  title: 'Official vehicle specification',
  publisher: 'Test Publisher',
  sourceType: 'official',
  license: 'Redistribution permitted for test fixture',
  retrievedAt: '2026-12-01T00:00:00.000Z',
};
const ev = <T>(value: T | null, status: FieldEvidence<T>['status'] = value === null ? 'MISSING' : 'VERIFIED'): FieldEvidence<T> => ({
  value,
  status,
  sourceIds: value === null ? [] : [source.id],
  confidence: value === null ? null : 1,
});
const record: VehicleCatalogRecord = {
  id: stableVehicleId('FH5', 'Example Motors', 'Example Coupe', 2020),
  gameId: 'FH5',
  manufacturer: ev('Example Motors'),
  model: ev('Example Coupe'),
  modelYear: ev(2020),
  displayName: ev('2020 Example Motors Example Coupe'),
  classification: ev<string>(null),
  category: ev<string>(null),
  dlc: ev<string[]>(null),
  engineConfiguration: ev<string>(null),
  displacementLitres: ev<number>(null),
  aspiration: ev<string>(null),
  drivetrain: ev<'FWD' | 'RWD' | 'AWD'>(null),
  powerKilowatts: ev<number>(null),
  torqueNewtonMetres: ev<number>(null),
  massKilograms: ev<number>(null),
  frontWeightFraction: ev<number>(null),
  cylinderCount: ev<number>(null),
  transmission: ev<string>(null),
  gearCount: ev<number>(null),
  upgrades: [],
  conflicts: [],
  notes: [],
  recordStatus: 'PARTIALLY_VERIFIED',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

const imported = importVehicleCatalog(EMPTY_VEHICLE_CATALOG, [record], [source]);
assert.equal(imported.committed, true);
const saved = JSON.stringify(imported.catalog);

const ready = resolveCatalogDocument(saved);
assert.equal(ready.status, 'ready');
assert.equal(ready.persistenceEnabled, true);
assert.equal(ready.catalog.records.length, 1);

const empty = resolveCatalogDocument(null);
assert.equal(empty.status, 'empty');
assert.equal(empty.persistenceEnabled, true);

const badJson = '{not-json';
assert.equal(wouldOverwriteStorageOnFailedRestore(badJson), true);
const failed = resolveCatalogDocument(badJson);
assert.equal(failed.status, 'failed');
assert.equal(failed.persistenceEnabled, false);
assert.equal(failed.preservedRaw, badJson);

const invalid = resolveCatalogDocument(JSON.stringify([]));
assert.equal(invalid.status, 'invalid');
assert.equal(invalid.persistenceEnabled, false);

const unsupported = resolveCatalogDocument(JSON.stringify({ schemaVersion: 99, records: [], sources: [] }));
assert.equal(unsupported.status, 'unsupported');
assert.equal(unsupported.persistenceEnabled, false);

const memory = new Map<string, string>();
memory.set(VEHICLE_CATALOG_STORAGE_KEY, badJson);
const storage = {
  async getItem(key: string) { return memory.has(key) ? memory.get(key)! : null; },
  async setItem(key: string, value: string) { memory.set(key, value); },
};
const restoredFail = await restoreCatalogLifecycle(storage);
assert.equal(restoredFail.persistenceEnabled, false);
const blocked = await persistCatalogLifecycle(storage, restoredFail, EMPTY_VEHICLE_CATALOG, restoredFail.generation);
assert.equal(blocked.ok, false);
assert.equal(memory.get(VEHICLE_CATALOG_STORAGE_KEY), badJson, 'failed restore must not overwrite original storage');

memory.set(VEHICLE_CATALOG_STORAGE_KEY, saved);
const restoredOk = await restoreCatalogLifecycle(storage);
assert.equal(restoredOk.status, 'ready');
const next = applyImportedCatalog(restoredOk, imported.catalog);
const written = await persistCatalogLifecycle(storage, next, next.catalog, next.generation);
assert.equal(written.ok, true);

const stale = await persistCatalogLifecycle(storage, next, EMPTY_VEHICLE_CATALOG, next.generation - 1);
assert.equal(stale.ok, false);

const recovered = applyImportedCatalog(restoredFail, imported.catalog);
assert.equal(recovered.persistenceEnabled, true);
assert.equal(recovered.status, 'ready');
assert.ok(recovered.generation > restoredFail.generation);

assert.equal(initialCatalogLifecycle().status, 'loading');
assert.equal(initialCatalogLifecycle().persistenceEnabled, false);

const loadingBlocked = importCatalogDocument(initialCatalogLifecycle(), EMPTY_VEHICLE_CATALOG, imported.catalog);
assert.equal(loadingBlocked.ok, false);

const rejectedImport = importCatalogDocument(restoredOk, imported.catalog, { schemaVersion: 1, sources: [], records: [{ gameId: 'FH5' }] });
assert.equal(rejectedImport.ok, false);
assert.equal(memory.get(VEHICLE_CATALOG_STORAGE_KEY), JSON.stringify(next.catalog));

const atomicImport = importCatalogDocument(restoredFail, EMPTY_VEHICLE_CATALOG, imported.catalog);
assert.equal(atomicImport.ok, true);
if (atomicImport.ok) {
  assert.equal(atomicImport.lifecycle.persistenceEnabled, true);
  assert.ok(atomicImport.lifecycle.generation > restoredFail.generation);
  assert.equal(atomicImport.lifecycle.catalog.records.length, 1);
}

console.log('catalogPersistence.test.ts: ok');
