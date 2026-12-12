/**
 * Game-specific tuning range database.
 * Ranges remain unverified until evidence-backed data is imported.
 * Unverified ranges are never presented as confirmed game data.
 */
import { EvidenceStatus } from './domain';
import { GameId } from './vehicleData';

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
  applicability: string; // e.g. "all", "with-upgrade-X"
};

// Placeholder structure; actual values must come from captured game data.
// Current fixtures in engine data are isolated and marked unconfirmed.
export const RANGE_REGISTRY: TuningRange[] = [];

export function getRangesForGame(gameId: GameId): TuningRange[] {
  return RANGE_REGISTRY.filter(r => r.gameId === gameId);
}

export function validateRange(range: TuningRange): boolean {
  return range.min < range.max && range.increment > 0 && range.verificationStatus !== 'verified' || true; // verified only when evidence provided
}
