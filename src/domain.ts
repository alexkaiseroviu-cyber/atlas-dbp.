export type EvidenceStatus = 'verified' | 'user_entered' | 'unverified' | 'unconfirmed_fixture' | 'missing' | 'unsupported';
export type Evidence<T> = { value: T | null; status: EvidenceStatus; source?: string };
export type Game = { id: string; name: string; status: EvidenceStatus; engineGameId?: 0 | 1 | 2 };
export type Discipline = { id: string; gameId: string; name: string; status: EvidenceStatus; engineSupported: boolean };
export type Compatibility = 'verified_compatible' | 'verified_incompatible' | 'unknown';
export type Upgrade = { id: string; name: string; category: string; compatibility: Compatibility; evidence: EvidenceStatus };
export type Vehicle = {
  id: string;
  gameId: Evidence<string>;
  year: Evidence<number>;
  make: Evidence<string>;
  model: Evidence<string>;
  pi: Evidence<string>;
  mass: Evidence<number>;
  frontWeightPercent: Evidence<number>;
  drivetrain: Evidence<'FWD' | 'RWD' | 'AWD'>;
  power: Evidence<number>;
  torque: Evidence<number>;
  wheelbase: Evidence<number>;
  track: Evidence<number>;
  tireDiameter: Evidence<number>;
  adjustableAero: Evidence<boolean>;
};
export type BuildConfiguration = { id: string; vehicleId: string; name: string; upgrades: Upgrade[]; updatedAt: number };
export type TuningRequest = { game: Game; vehicle: Vehicle; build: BuildConfiguration; discipline: Discipline; physicalUnits: 'Metric' | 'Imperial' };
export type TuningSolution = { status: 'success' | 'unavailable' | 'error' | 'fixture_blocked' | 'unsupported'; values?: Record<string, number>; message?: string; evidence?: EvidenceStatus };
export type ValidationResult = { valid: boolean; errors: string[] };
export const missing = <T>(): Evidence<T> => ({ value: null, status: 'missing' });
export function validateTuningRequest(request: TuningRequest): ValidationResult {
  const errors: string[] = [];
  if (!request.game || request.game.status === 'unsupported' || request.game.status === 'missing') errors.push('Game is missing or unsupported.');
  if (request.vehicle.gameId.value !== request.game.id) errors.push('Vehicle does not have a matching game identity.');
  for (const [name, field] of Object.entries({
    make: request.vehicle.make, model: request.vehicle.model, drivetrain: request.vehicle.drivetrain,
    mass: request.vehicle.mass, frontWeightPercent: request.vehicle.frontWeightPercent,
    power: request.vehicle.power, torque: request.vehicle.torque, wheelbase: request.vehicle.wheelbase,
    track: request.vehicle.track, tireDiameter: request.vehicle.tireDiameter, adjustableAero: request.vehicle.adjustableAero,
  })) if (field.value === null || field.status === 'missing' || field.status === 'unsupported') errors.push(`${name} is missing or unsupported.`);
  if (!request.discipline || request.discipline.gameId !== request.game.id || !request.discipline.engineSupported || request.discipline.status === 'unsupported' || request.discipline.status === 'missing') errors.push('Discipline is unsupported or inapplicable to this game.');
  if (request.build.vehicleId !== request.vehicle.id) errors.push('Build does not belong to this vehicle.');
  if (request.build.upgrades.some(u => u.compatibility === 'verified_incompatible')) errors.push('Build contains a verified incompatible upgrade.');
  if (request.build.upgrades.some(u => u.compatibility === 'unknown')) errors.push('Upgrade compatibility is unknown; verify the configuration before tuning.');
  return { valid: errors.length === 0, errors };
}
export function classifySolution(result: { success: boolean; error?: string; values?: Record<string, number> }, fixtureOnly: boolean): TuningSolution {
  if (fixtureOnly) return { status: 'fixture_blocked', message: 'Fixture-only engine output is blocked from production use.', evidence: 'unconfirmed_fixture' };
  if (!result.success) return { status: 'error', message: result.error || 'Engine rejected the request.' };
  return { status: 'success', values: result.values, evidence: 'verified' };
}
export function isVerifiedCompatible(value: Compatibility): boolean { return value === 'verified_compatible'; }
