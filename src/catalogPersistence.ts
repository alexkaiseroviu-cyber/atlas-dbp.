/**
 * Vehicle catalog local persistence lifecycle.
 *
 * Prevents the data-loss path where a failed restore still marks the catalog
 * "loaded" and a subsequent persist effect overwrites the original storage with
 * an empty catalog.
 */

import { EMPTY_VEHICLE_CATALOG, importVehicleCatalog, type VehicleCatalog } from './vehicleCatalog.ts';

export const VEHICLE_CATALOG_STORAGE_KEY = '@atlas-dbp/vehicle-catalog/v1';

export type CatalogLifecycleStatus =
  | 'loading'
  | 'empty'
  | 'ready'
  | 'invalid'
  | 'unsupported'
  | 'failed';

export type CatalogLifecycle = {
  status: CatalogLifecycleStatus;
  catalog: VehicleCatalog;
  /** True only after restoration resolved successfully (empty or ready). */
  persistenceEnabled: boolean;
  message: string;
  /** Raw storage payload preserved for recovery when parse/validation fails. */
  preservedRaw: string | null;
  generation: number;
};

export type CatalogStorageLike = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem?(key: string): Promise<void>;
};

export function initialCatalogLifecycle(): CatalogLifecycle {
  return {
    status: 'loading',
    catalog: EMPTY_VEHICLE_CATALOG,
    persistenceEnabled: false,
    message: '',
    preservedRaw: null,
    generation: 0,
  };
}

export function resolveCatalogDocument(raw: string | null): CatalogLifecycle {
  if (raw == null || raw === '') {
    return {
      status: 'empty',
      catalog: EMPTY_VEHICLE_CATALOG,
      persistenceEnabled: true,
      message: '',
      preservedRaw: null,
      generation: 1,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      status: 'failed',
      catalog: EMPTY_VEHICLE_CATALOG,
      persistenceEnabled: false,
      message: 'The saved vehicle catalog could not be parsed and was not loaded. Existing storage was left untouched.',
      preservedRaw: raw,
      generation: 1,
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      status: 'invalid',
      catalog: EMPTY_VEHICLE_CATALOG,
      persistenceEnabled: false,
      message: 'The saved vehicle catalog has an invalid document shape and was not loaded. Existing storage was left untouched.',
      preservedRaw: raw,
      generation: 1,
    };
  }

  const candidate = parsed as Partial<VehicleCatalog>;
  if (candidate.schemaVersion !== 1 || !Array.isArray(candidate.records) || !Array.isArray(candidate.sources)) {
    return {
      status: 'unsupported',
      catalog: EMPTY_VEHICLE_CATALOG,
      persistenceEnabled: false,
      message: 'The saved vehicle catalog has an unsupported schema and was not loaded. Existing storage was left untouched.',
      preservedRaw: raw,
      generation: 1,
    };
  }

  const validated = importVehicleCatalog(
    EMPTY_VEHICLE_CATALOG,
    candidate.records as VehicleCatalog['records'],
    candidate.sources as VehicleCatalog['sources'],
  );
  if (!validated.committed) {
    return {
      status: 'failed',
      catalog: EMPTY_VEHICLE_CATALOG,
      persistenceEnabled: false,
      message: 'The saved vehicle catalog failed validation and was not loaded. Existing storage was left untouched.',
      preservedRaw: raw,
      generation: 1,
    };
  }

  const empty = validated.catalog.records.length === 0 && validated.catalog.sources.length === 0;
  return {
    status: empty ? 'empty' : 'ready',
    catalog: validated.catalog,
    persistenceEnabled: true,
    message: '',
    preservedRaw: null,
    generation: 1,
  };
}

export async function restoreCatalogLifecycle(storage: CatalogStorageLike): Promise<CatalogLifecycle> {
  try {
    const raw = await storage.getItem(VEHICLE_CATALOG_STORAGE_KEY);
    return resolveCatalogDocument(raw);
  } catch {
    return {
      status: 'failed',
      catalog: EMPTY_VEHICLE_CATALOG,
      persistenceEnabled: false,
      message: 'The saved vehicle catalog could not be read from local storage. Existing storage was left untouched.',
      preservedRaw: null,
      generation: 1,
    };
  }
}

/**
 * Persist only when restoration explicitly enabled persistence.
 * Returns false when persistence is blocked (failed/invalid/unsupported/loading).
 */
export async function persistCatalogLifecycle(
  storage: CatalogStorageLike,
  lifecycle: CatalogLifecycle,
  catalog: VehicleCatalog,
  expectedGeneration: number,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  if (!lifecycle.persistenceEnabled) {
    return { ok: false, reason: 'Catalog persistence is blocked until restoration succeeds.' };
  }
  if (lifecycle.status === 'loading' || lifecycle.status === 'failed' || lifecycle.status === 'invalid' || lifecycle.status === 'unsupported') {
    return { ok: false, reason: `Catalog persistence is blocked while status is ${lifecycle.status}.` };
  }
  if (lifecycle.generation !== expectedGeneration) {
    return { ok: false, reason: 'Stale catalog generation; persist skipped.' };
  }
  try {
    await storage.setItem(VEHICLE_CATALOG_STORAGE_KEY, JSON.stringify(catalog));
    return { ok: true };
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : 'storage error' };
  }
}

export function applyImportedCatalog(
  lifecycle: CatalogLifecycle,
  catalog: VehicleCatalog,
): CatalogLifecycle {
  // Import is allowed after loading finishes even if previous restore failed,
  // because import creates a new validated document replacing the blocked state.
  if (lifecycle.status === 'loading') {
    throw new Error('Catalog import is blocked while restore is still loading.');
  }
  const empty = catalog.records.length === 0 && catalog.sources.length === 0;
  return {
    status: empty ? 'empty' : 'ready',
    catalog,
    persistenceEnabled: true,
    message: '',
    preservedRaw: null,
    generation: lifecycle.generation + 1,
  };
}

export type CatalogImportApplyResult =
  | {
    ok: true;
    lifecycle: CatalogLifecycle;
    report: ReturnType<typeof importVehicleCatalog>;
  }
  | { ok: false; error: string };

/**
 * Atomically validate and apply a catalog document against the current catalog.
 * Failed imports never mutate the existing catalog.
 */
export function importCatalogDocument(
  lifecycle: CatalogLifecycle,
  currentCatalog: VehicleCatalog,
  parsed: unknown,
): CatalogImportApplyResult {
  if (lifecycle.status === 'loading') {
    return { ok: false, error: 'Catalog restore is still in progress. Import is blocked until restore resolves.' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Catalog import must be a JSON object with schemaVersion, sources, and records.' };
  }
  const input = parsed as Partial<VehicleCatalog>;
  if (input.schemaVersion !== 1 || !Array.isArray(input.sources) || !Array.isArray(input.records)) {
    return { ok: false, error: 'Expected schemaVersion 1 with sources and records arrays.' };
  }
  const report = importVehicleCatalog(currentCatalog, input.records, input.sources);
  if (!report.committed) {
    const details = report.issues.map(issue => issue.message).concat(
      report.duplicateCandidates.map(item => 'Duplicate identity: ' + item.candidateId + ' matches ' + item.existingId + '.'),
    );
    return { ok: false, error: details.slice(0, 8).join(' ') || 'Catalog import was rejected. No records were changed.' };
  }
  return {
    ok: true,
    lifecycle: applyImportedCatalog(lifecycle, report.catalog),
    report,
  };
}

/** Reproduce the original data-loss scenario for regression tests. */
export function wouldOverwriteStorageOnFailedRestore(raw: string): boolean {
  const resolved = resolveCatalogDocument(raw);
  // Old buggy path: always set catalogLoaded=true and persist EMPTY.
  // Correct path: persistenceEnabled must be false when restore fails.
  return resolved.persistenceEnabled === false;
}
