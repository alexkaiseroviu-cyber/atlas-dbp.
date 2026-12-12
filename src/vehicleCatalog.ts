export const VEHICLE_GAMES = ['FH5', 'FH6', 'FM2023'] as const;
export type VehicleGameId = (typeof VEHICLE_GAMES)[number];
export type VerificationStatus = 'VERIFIED' | 'PARTIALLY_VERIFIED' | 'UNVERIFIED' | 'CONFLICTED' | 'MISSING';
export type EvidenceStatus = VerificationStatus | 'USER_ENTERED';
export type SourceType = 'official' | 'licensed_database' | 'technical_reference' | 'user_supplied' | 'other';
export type SourceReference = { id: string; title: string; publisher: string; uri?: string; sourceType: SourceType; license: string; retrievedAt: string; attribution?: string };
export type FieldEvidence<T> = { value: T | null; status: EvidenceStatus; sourceIds: string[]; confidence: number | null; limitations?: string };
export type VehicleConflict<T = unknown> = { field: string; candidates: Array<{ value: T; sourceIds: string[] }>; detectedAt: string };
export type UpgradeCompatibility = { category: 'engine_swap' | 'aspiration' | 'transmission' | 'tire' | 'chassis' | 'handling' | 'aero' | 'other'; optionId: string; label: string; compatibility: 'supported' | 'unsupported' | 'unknown'; sourceIds: string[]; limitation?: string };
export type VehicleCatalogRecord = {
  id: string; gameId: VehicleGameId;
  manufacturer: FieldEvidence<string>; model: FieldEvidence<string>; modelYear: FieldEvidence<number>; displayName: FieldEvidence<string>;
  classification: FieldEvidence<string>; category: FieldEvidence<string>; dlc: FieldEvidence<string[]>;
  engineConfiguration: FieldEvidence<string>; displacementLitres: FieldEvidence<number>; aspiration: FieldEvidence<string>;
  drivetrain: FieldEvidence<'FWD' | 'RWD' | 'AWD'>; powerKilowatts: FieldEvidence<number>; torqueNewtonMetres: FieldEvidence<number>;
  massKilograms: FieldEvidence<number>; frontWeightFraction: FieldEvidence<number>; cylinderCount: FieldEvidence<number>;
  transmission: FieldEvidence<string>; gearCount: FieldEvidence<number>; upgrades: UpgradeCompatibility[];
  conflicts: VehicleConflict[]; notes: string[]; recordStatus: VerificationStatus; createdAt: string; updatedAt: string;
};
export type VehicleCatalog = { schemaVersion: 1; sources: SourceReference[]; records: VehicleCatalogRecord[] };
export type VehicleImportIssue = { index: number; code: string; message: string; field?: string };
export type VehicleImportReport = {
  committed: boolean; acceptedCount: number; rejectedCount: number;
  duplicateCandidates: Array<{ index: number; existingId: string; candidateId: string }>;
  conflicts: Array<{ index: number; vehicleId: string; fields: string[] }>;
  missingFields: Array<{ index: number; fields: string[] }>; reviewRequired: number[]; issues: VehicleImportIssue[]; catalog: VehicleCatalog;
};

export const EMPTY_VEHICLE_CATALOG: VehicleCatalog = Object.freeze({ schemaVersion: 1, sources: Object.freeze([]) as unknown as SourceReference[], records: Object.freeze([]) as unknown as VehicleCatalogRecord[] });
const REQUIRED_FIELDS = ['manufacturer', 'model', 'displayName'] as const;
const FIELD_NAMES = ['manufacturer','model','modelYear','displayName','classification','category','dlc','engineConfiguration','displacementLitres','aspiration','drivetrain','powerKilowatts','torqueNewtonMetres','massKilograms','frontWeightFraction','cylinderCount','transmission','gearCount'] as const;
type FieldName = (typeof FIELD_NAMES)[number];
function isObject(value: unknown): value is Record<string, unknown> { return value !== null && typeof value === 'object' && !Array.isArray(value); }
function normalized(value: string): string { return value.normalize('NFKC').trim().toLocaleLowerCase('en-US').replace(/[^a-z0-9]+/g, ' ').trim(); }

export function stableVehicleId(gameId: VehicleGameId, manufacturer: string, model: string, year: number | null): string {
  const identity = [gameId, normalized(manufacturer), normalized(model), year === null ? 'unknown-year' : String(year)].join('|');
  let hash = 2166136261;
  for (let i = 0; i < identity.length; i += 1) { hash ^= identity.charCodeAt(i); hash = Math.imul(hash, 16777619); }
  return 'veh-' + gameId.toLowerCase() + '-' + (hash >>> 0).toString(16).padStart(8, '0');
}

function isIsoTimestamp(value: unknown): value is string { return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(value) && Number.isFinite(Date.parse(value)); }

function validateSource(source: unknown, index: number, issues: VehicleImportIssue[]): source is SourceReference {
  if (!isObject(source)) { issues.push({ index, code: 'SOURCE_INVALID', message: 'Source reference must be an object.' }); return false; }
  for (const key of ['id','title','publisher','sourceType','license','retrievedAt']) {
    if (typeof source[key] !== 'string' || !(source[key] as string).trim()) { issues.push({ index, code: 'SOURCE_FIELD_REQUIRED', field: key, message: 'Source ' + key + ' is required.' }); return false; }
  }
  if (!['official','licensed_database','technical_reference','user_supplied','other'].includes(String(source.sourceType))) { issues.push({ index, code: 'SOURCE_TYPE_INVALID', field: 'sourceType', message: 'Unsupported source type.' }); return false; }
  if (source.uri !== undefined && (typeof source.uri !== 'string' || !/^https?:\/\//i.test(source.uri))) { issues.push({ index, code: 'SOURCE_URI_INVALID', field: 'uri', message: 'Source URI must be an HTTP(S) URL.' }); return false; }
  return true;
}

function validateEvidence(value: unknown, field: string, sources: Set<string>, issues: VehicleImportIssue[], index: number): value is FieldEvidence<unknown> {
  if (!isObject(value) || !('value' in value) || typeof value.status !== 'string' || !Array.isArray(value.sourceIds)) { issues.push({ index, code: 'EVIDENCE_INVALID', field, message: 'Field ' + field + ' must use the FieldEvidence structure.' }); return false; }
  const allowed: EvidenceStatus[] = ['VERIFIED','PARTIALLY_VERIFIED','UNVERIFIED','CONFLICTED','MISSING','USER_ENTERED'];
  if (!allowed.includes(value.status as EvidenceStatus)) { issues.push({ index, code: 'EVIDENCE_STATUS_INVALID', field, message: 'Field ' + field + ' has an invalid verification status.' }); return false; }
  if (!value.sourceIds.every(id => typeof id === 'string' && sources.has(id))) { issues.push({ index, code: 'EVIDENCE_SOURCE_UNKNOWN', field, message: 'Field ' + field + ' references an unknown source.' }); return false; }
  if (value.value === null && !['MISSING','UNVERIFIED','CONFLICTED'].includes(value.status as string)) { issues.push({ index, code: 'EVIDENCE_VALUE_MISSING', field, message: 'Field ' + field + ' has a null value with a non-missing status.' }); return false; }
  if (value.value !== null && value.status === 'MISSING') { issues.push({ index, code: 'EVIDENCE_STATUS_MISMATCH', field, message: 'Field ' + field + ' has a value marked MISSING.' }); return false; }
  if (!('confidence' in value) || (value.confidence !== null && (typeof value.confidence !== 'number' || !Number.isFinite(value.confidence) || value.confidence < 0 || value.confidence > 1))) { issues.push({ index, code: 'EVIDENCE_CONFIDENCE_INVALID', field, message: 'Field ' + field + ' confidence must be between 0 and 1.' }); return false; }
  if (value.status === 'VERIFIED' && value.value !== null && value.sourceIds.length === 0) { issues.push({ index, code: 'VERIFIED_WITHOUT_SOURCE', field, message: 'Verified field ' + field + ' requires at least one source.' }); return false; }
  return true;
}

function validateFieldValue(field: FieldName, value: unknown): string | null {
  if (value === null) return null;
  if (['manufacturer','model','displayName','classification','category','engineConfiguration','aspiration','transmission'].includes(field)) return typeof value === 'string' && value.trim() ? null : field + ' must be a non-empty string.';
  if (field === 'dlc') return Array.isArray(value) && value.every(item => typeof item === 'string') ? null : 'dlc must be an array of strings.';
  if (field === 'drivetrain') return ['FWD','RWD','AWD'].includes(String(value)) ? null : 'drivetrain must be FWD, RWD, or AWD.';
  if (typeof value !== 'number' || !Number.isFinite(value)) return field + ' must be a finite number.';
  const ranges: Partial<Record<FieldName, [number,number]>> = { modelYear:[1880,2100], displacementLitres:[0.1,20], powerKilowatts:[0,3000], torqueNewtonMetres:[0,5000], massKilograms:[100,10000], frontWeightFraction:[0.05,0.95], cylinderCount:[1,24], gearCount:[1,16] };
  const range = ranges[field];
  return range && (value < range[0] || value > range[1]) ? field + ' is outside the accepted validation range.' : null;
}

export function validateVehicleCatalogRecord(input: unknown, sources: SourceReference[], index = 0): { valid: boolean; record?: VehicleCatalogRecord; issues: VehicleImportIssue[]; missingFields: string[] } {
  const issues: VehicleImportIssue[] = [];
  const missingFields: string[] = [];
  if (!isObject(input)) {
    return { valid: false, issues: [{ index, code: 'RECORD_INVALID', message: 'Vehicle record must be an object.' }], missingFields: [...REQUIRED_FIELDS] };
  }

  if (!VEHICLE_GAMES.includes(input.gameId as VehicleGameId)) {
    issues.push({ index, code: 'GAME_INVALID', field: 'gameId', message: 'Unsupported game identifier.' });
  }
  const sourceIds = new Set(sources.map(source => source.id));

  for (const field of FIELD_NAMES) {
    const evidence = input[field];
    if (evidence === undefined) {
      if ((REQUIRED_FIELDS as readonly string[]).includes(field)) missingFields.push(field);
      issues.push({ index, code: 'FIELD_REQUIRED', field, message: 'Field ' + field + ' must be represented explicitly, including when missing.' });
      continue;
    }
    if (validateEvidence(evidence, field, sourceIds, issues, index) && evidence.value !== null) {
      const valueError = validateFieldValue(field, evidence.value);
      if (valueError) issues.push({ index, code: 'FIELD_VALUE_INVALID', field, message: valueError });
    }
  }

  for (const field of REQUIRED_FIELDS) {
    const evidence = input[field];
    if (!isObject(evidence) || typeof evidence.value !== 'string' || !evidence.value.trim()) {
      if (!missingFields.includes(field)) missingFields.push(field);
      issues.push({ index, code: 'IDENTITY_FIELD_REQUIRED', field, message: 'Vehicle identity field ' + field + ' must contain a non-empty value.' });
    }
  }

  if (typeof input.id !== 'string' || !input.id.trim()) {
    issues.push({ index, code: 'ID_REQUIRED', field: 'id', message: 'Stable vehicle ID is required.' });
  } else if (
    VEHICLE_GAMES.includes(input.gameId as VehicleGameId) &&
    isObject(input.manufacturer) && typeof input.manufacturer.value === 'string' &&
    isObject(input.model) && typeof input.model.value === 'string' &&
    isObject(input.modelYear) && (input.modelYear.value === null || typeof input.modelYear.value === 'number')
  ) {
    const expectedId = stableVehicleId(input.gameId as VehicleGameId, input.manufacturer.value, input.model.value, input.modelYear.value as number | null);
    if (input.id !== expectedId) issues.push({ index, code: 'ID_NOT_STABLE', field: 'id', message: 'Vehicle ID does not match its deterministic game/manufacturer/model/year identity.' });
  }

  const allowedRecordStatuses = ['VERIFIED', 'PARTIALLY_VERIFIED', 'UNVERIFIED', 'CONFLICTED', 'MISSING'];
  if (typeof input.recordStatus !== 'string' || !allowedRecordStatuses.includes(input.recordStatus)) {
    issues.push({ index, code: 'RECORD_STATUS_INVALID', field: 'recordStatus', message: 'Invalid record verification status.' });
  }
  if (!isIsoTimestamp(input.createdAt) || !isIsoTimestamp(input.updatedAt)) {
    issues.push({ index, code: 'RECORD_TIMESTAMP_INVALID', field: 'createdAt/updatedAt', message: 'Record timestamps must be valid UTC ISO-8601 timestamps.' });
  }

  if (!Array.isArray(input.upgrades)) {
    issues.push({ index, code: 'UPGRADES_INVALID', field: 'upgrades', message: 'Upgrades must be an array.' });
  } else {
    for (const upgrade of input.upgrades) {
      if (
        !isObject(upgrade) ||
        typeof upgrade.optionId !== 'string' || !upgrade.optionId.trim() ||
        typeof upgrade.label !== 'string' || !upgrade.label.trim() ||
        !['engine_swap', 'aspiration', 'transmission', 'tire', 'chassis', 'handling', 'aero', 'other'].includes(String(upgrade.category)) ||
        !['supported', 'unsupported', 'unknown'].includes(String(upgrade.compatibility)) ||
        !Array.isArray(upgrade.sourceIds) ||
        !upgrade.sourceIds.every(sourceId => typeof sourceId === 'string' && sourceIds.has(sourceId))
      ) {
        issues.push({ index, code: 'UPGRADE_INVALID', field: 'upgrades', message: 'Upgrade compatibility entry is invalid or references an unknown source.' });
        break;
      }
    }
  }

  if (!Array.isArray(input.conflicts)) {
    issues.push({ index, code: 'CONFLICTS_INVALID', field: 'conflicts', message: 'Conflicts must be an array.' });
  } else {
    for (const conflict of input.conflicts) {
      if (
        !isObject(conflict) ||
        typeof conflict.field !== 'string' || !conflict.field.trim() ||
        !Array.isArray(conflict.candidates) || conflict.candidates.length < 2 ||
        !isIsoTimestamp(conflict.detectedAt) ||
        !conflict.candidates.every(candidate => isObject(candidate) && Array.isArray(candidate.sourceIds) && candidate.sourceIds.every(sourceId => typeof sourceId === 'string' && sourceIds.has(sourceId)))
      ) {
        issues.push({ index, code: 'CONFLICT_INVALID', field: 'conflicts', message: 'Conflicts must preserve at least two candidates, valid timestamps, and known source references.' });
        break;
      }
    }
  }

  if (Array.isArray(input.conflicts) && input.conflicts.length > 0 && input.recordStatus !== 'CONFLICTED') {
    issues.push({ index, code: 'CONFLICT_STATUS_MISMATCH', field: 'recordStatus', message: 'Records with unresolved conflicts must remain CONFLICTED.' });
  }
  if (input.recordStatus === 'CONFLICTED' && (!Array.isArray(input.conflicts) || input.conflicts.length === 0)) {
    issues.push({ index, code: 'CONFLICT_EVIDENCE_REQUIRED', field: 'conflicts', message: 'A CONFLICTED record must preserve at least one conflict with competing candidates.' });
  }
  if (!Array.isArray(input.notes) || !input.notes.every(note => typeof note === 'string')) {
    issues.push({ index, code: 'NOTES_INVALID', field: 'notes', message: 'Notes must be an array of strings.' });
  }

  const valid = issues.length === 0;
  return { valid, record: valid ? input as unknown as VehicleCatalogRecord : undefined, issues, missingFields };
}

function identityKey(record: VehicleCatalogRecord): string {
  return [record.gameId, normalized(record.manufacturer.value || ''), normalized(record.model.value || ''), record.modelYear.value ?? 'unknown'].join('|');
}
export function findDuplicateCandidates(records: VehicleCatalogRecord[]): Array<{ firstId: string; secondId: string; identity: string }> {
  const seen = new Map<string,string>();
  const duplicates: Array<{ firstId:string; secondId:string; identity:string }> = [];
  for (const record of records) { const key = identityKey(record); const first = seen.get(key); if (first) duplicates.push({ firstId:first, secondId:record.id, identity:key }); else seen.set(key,record.id); }
  return duplicates;
}

export function importVehicleCatalog(current: VehicleCatalog, rawRecords: unknown[], incomingSources: SourceReference[]): VehicleImportReport {
  const issues: VehicleImportIssue[] = [];
  const rejected: number[] = [];
  const accepted: VehicleCatalogRecord[] = [];
  const duplicateCandidates: VehicleImportReport['duplicateCandidates'] = [];
  const conflicts: VehicleImportReport['conflicts'] = [];
  const missingFields: VehicleImportReport['missingFields'] = [];
  const reviewRequired: number[] = [];
  const mergedSources = new Map(current.sources.map(source => [source.id, source]));

  for (const source of incomingSources) {
    if (!validateSource(source, -1, issues)) continue;
    const existing = mergedSources.get(source.id);
    if (existing && JSON.stringify(existing) !== JSON.stringify(source)) {
      issues.push({ index: -1, code: 'SOURCE_ID_CONFLICT', message: 'Source ID ' + source.id + ' already exists with different metadata.' });
    } else {
      mergedSources.set(source.id, source);
    }
  }

  const availableSources = [...mergedSources.values()];
  const identities = new Map<string, string>();
  for (const existing of current.records) identities.set(identityKey(existing), existing.id);

  rawRecords.forEach((raw, index) => {
    const result = validateVehicleCatalogRecord(raw, availableSources, index);
    issues.push(...result.issues);
    if (!result.valid || !result.record) {
      rejected.push(index);
      if (result.missingFields.length) missingFields.push({ index, fields: result.missingFields });
      return;
    }

    const record = result.record;
    const identity = identityKey(record);
    const existingId = identities.get(identity);
    if (existingId) {
      duplicateCandidates.push({ index, existingId, candidateId: record.id });
      reviewRequired.push(index);
      return;
    }

    identities.set(identity, record.id);
    if (record.recordStatus === 'CONFLICTED' || record.conflicts.length > 0) {
      conflicts.push({ index, vehicleId: record.id, fields: record.conflicts.map(item => item.field) });
      reviewRequired.push(index);
    }
    accepted.push(record);
    if (record.recordStatus !== 'VERIFIED') reviewRequired.push(index);
  });

  const sourceErrors = issues.some(issue => issue.index === -1);
  const committed = rejected.length === 0 && duplicateCandidates.length === 0 && !sourceErrors;
  const catalog = committed
    ? {
        schemaVersion: 1 as const,
        sources: [...mergedSources.values()].sort((a, b) => a.id.localeCompare(b.id)),
        records: [...current.records, ...accepted].sort((a, b) => a.id.localeCompare(b.id)),
      }
    : current;

  return {
    committed,
    acceptedCount: committed ? accepted.length : 0,
    rejectedCount: rejected.length,
    duplicateCandidates,
    conflicts,
    missingFields,
    reviewRequired: [...new Set(reviewRequired)].sort((a, b) => a - b),
    issues,
    catalog,
  };
}

export function searchVehicleCatalog(catalog: VehicleCatalog, query: string, filters: { gameId?:VehicleGameId; manufacturer?:string; category?:string; drivetrain?:string; verification?:VerificationStatus } = {}): VehicleCatalogRecord[] {
  const needle = normalized(query);
  return catalog.records.filter(record => {
    if (filters.gameId && record.gameId !== filters.gameId) return false;
    if (filters.manufacturer && normalized(record.manufacturer.value || '') !== normalized(filters.manufacturer)) return false;
    if (filters.category && normalized(record.category.value || '') !== normalized(filters.category)) return false;
    if (filters.drivetrain && record.drivetrain.value !== filters.drivetrain) return false;
    if (filters.verification && record.recordStatus !== filters.verification) return false;
    if (!needle) return true;
    return normalized([record.manufacturer.value,record.model.value,record.displayName.value,record.category.value].filter(Boolean).join(' ')).includes(needle);
  }).sort((a,b)=>(a.manufacturer.value || '').localeCompare(b.manufacturer.value || '') || (a.model.value || '').localeCompare(b.model.value || '') || a.id.localeCompare(b.id));
}

export function createGarageVehicleReference(catalogRecord: VehicleCatalogRecord, garageVehicleId: string, createdAt: string) {
  return { id:garageVehicleId, catalogVehicleId:catalogRecord.id, gameId:catalogRecord.gameId, customName:null as string | null, createdAt, buildIds:[] as string[], tuneIds:[] as string[], notes:'' };
}
export function emptyEmbeddedCatalog(): VehicleCatalog { return { schemaVersion:1, sources:[], records:[] }; }
