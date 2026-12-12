/**
 * Game-specific tuning range database.
 * Ranges remain unverified until evidence-backed data is imported.
 * Unverified ranges are never presented as confirmed game data.
 * Production composition paths must call isProductionRangeVerified before use.
 */
import type { EvidenceStatus } from './domain.ts';
import type { GameId } from './vehicleData.ts';

export type TuningParameter = 
  | 'tire_pressure' | 'gear_ratios' | 'final_drive' | 'camber' | 'toe' | 'caster'
  | 'anti_roll_bars' | 'springs' | 'ride_height' | 'rebound_damping' | 'bump_damping'
  | 'front_aero' | 'rear_aero' | 'brake_balance' | 'brake_pressure' | 'differential';

export type TuningRange = {
  gameId: GameId;
  parameter: TuningParameter;
  min: number;
  max: number;
  increment: number;
  displayUnit: string;
  internalUnit: string;
  verificationStatus: EvidenceStatus;
  source: string;
  applicability: string;
};

// Empty until captured game data is supplied. Engine fixtures stay isolated in third_party data.
export const RANGE_REGISTRY: TuningRange[] = [];

export function getRangesForGame(gameId: GameId): TuningRange[] {
  return RANGE_REGISTRY.filter(r => r.gameId === gameId);
}

export function isProductionRangeVerified(gameId: GameId, parameter: TuningParameter): boolean {
  const range = RANGE_REGISTRY.find(r => r.gameId === gameId && r.parameter === parameter);
  return Boolean(range && range.verificationStatus === 'verified');
}

export function validateRange(range: TuningRange): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (range.min >= range.max) errors.push('min must be < max');
  if (range.increment <= 0) errors.push('increment must be > 0');
  if (range.verificationStatus === 'verified' && !range.source) errors.push('verified ranges require a source');
  return { valid: errors.length === 0, errors };
}
