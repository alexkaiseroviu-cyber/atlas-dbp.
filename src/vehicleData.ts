/**
 * Vehicle data foundation for ATLAS-D.B.P.
 * Supports verified, user-entered, imported, and unverified records.
 * Does not fabricate specifications. Missing authoritative data is explicitly marked.
 */
import { missing, type Evidence, type EvidenceStatus } from './domain.ts';

export type GameId = 'FH5' | 'FH6' | 'FM2023';

export type Provenance = {
  source: string; // e.g. 'user', 'import', 'official-roster', 'technical-db'
  retrievedAt?: string; // ISO date
  notes?: string;
};

export type VehicleRecord = {
  id: string;
  gameId: GameId;
  verificationStatus: EvidenceStatus;
  provenance: Provenance[];
  // Core identity
  manufacturer: Evidence<string>;
  model: Evidence<string>;
  year: Evidence<number>;
  // Configuration
  drivetrain: Evidence<'FWD' | 'RWD' | 'AWD' | 'Unknown'>;
  engineConfiguration: Evidence<string>; // e.g. "V8", "I4"
  displacementL: Evidence<number>;
  aspiration: Evidence<string>; // "NA", "Turbo", "Supercharged"
  // Performance
  powerKw: Evidence<number>;
  torqueNm: Evidence<number>;
  // Physical
  massKg: Evidence<number>;
  frontWeightFraction: Evidence<number>; // 0-1
  wheelbaseM: Evidence<number>;
  trackM: Evidence<number>;
  tireDiameterM: Evidence<number>;
  // Additional
  pi: Evidence<string>;
  className: Evidence<string>;
  adjustableAero: Evidence<boolean>;
  notes?: string;
  updatedAt: number;
};

export type CreateUserVehicleInput =
  Omit<Partial<VehicleRecord>, 'gameId' | 'manufacturer' | 'model'> & {
    gameId: GameId;
    manufacturer: string;
    model: string;
  };

export function createUserVehicle(partial: CreateUserVehicleInput): VehicleRecord {
  const now = Date.now();
  return {
    id: partial.id || `user-${now}-${Math.random().toString(36).slice(2, 8)}`,
    gameId: partial.gameId,
    verificationStatus: 'user_entered',
    provenance: partial.provenance || [{ source: 'user', retrievedAt: new Date().toISOString() }],
    manufacturer: partial.manufacturer ? { value: partial.manufacturer, status: 'user_entered' } : missing(),
    model: partial.model ? { value: partial.model, status: 'user_entered' } : missing(),
    year: partial.year || missing(),
    drivetrain: partial.drivetrain || missing(),
    engineConfiguration: partial.engineConfiguration || missing(),
    displacementL: partial.displacementL || missing(),
    aspiration: partial.aspiration || missing(),
    powerKw: partial.powerKw || missing(),
    torqueNm: partial.torqueNm || missing(),
    massKg: partial.massKg || missing(),
    frontWeightFraction: partial.frontWeightFraction || missing(),
    wheelbaseM: partial.wheelbaseM || missing(),
    trackM: partial.trackM || missing(),
    tireDiameterM: partial.tireDiameterM || missing(),
    pi: partial.pi || missing(),
    className: partial.className || missing(),
    adjustableAero: partial.adjustableAero || missing(),
    notes: partial.notes,
    updatedAt: now,
  };
}

export function validateVehicleRecord(record: VehicleRecord): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!record.id) errors.push('id is required');
  if (!['FH5', 'FH6', 'FM2023'].includes(record.gameId)) errors.push('invalid gameId');
  if (!record.manufacturer.value) errors.push('manufacturer is required');
  if (!record.model.value) errors.push('model is required');
  if (record.year.value !== null && (record.year.value < 1880 || record.year.value > 2030)) errors.push('year out of plausible range');
  if (record.massKg.value !== null && (record.massKg.value < 100 || record.massKg.value > 10000)) errors.push('massKg out of range');
  if (record.frontWeightFraction.value !== null && (record.frontWeightFraction.value < 0.05 || record.frontWeightFraction.value > 0.95)) errors.push('frontWeightFraction out of range');
  if (record.powerKw.value !== null && record.powerKw.value < 0) errors.push('powerKw negative');
  if (record.torqueNm.value !== null && record.torqueNm.value < 0) errors.push('torqueNm negative');
  // Do not invent missing values; just validate present ones.
  return { valid: errors.length === 0, errors };
}

export function importVehicleRecords(raw: unknown[]): { accepted: VehicleRecord[]; rejected: { index: number; errors: string[] }[] } {
  const accepted: VehicleRecord[] = [];
  const rejected: { index: number; errors: string[] }[] = [];
  raw.forEach((item, index) => {
    if (!item || typeof item !== 'object') {
      rejected.push({ index, errors: ['not an object'] });
      return;
    }
    const rec = item as Partial<VehicleRecord>;
    if (!rec.gameId || !rec.manufacturer || !rec.model) {
      rejected.push({ index, errors: ['missing required gameId, manufacturer, or model'] });
      return;
    }
    const vehicle = createUserVehicle(rec as any);
    const v = validateVehicleRecord(vehicle);
    if (v.valid) accepted.push(vehicle);
    else rejected.push({ index, errors: v.errors });
  });
  return { accepted, rejected };
}
