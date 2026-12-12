/**
 * Forwards engineering inputs to ABI v4. This file does not evaluate
 * aerodynamic, tire, or simulation formulas.
 */
import { engineeringEval, type EngineeringEvalResult } from 'expo-atlas-engine';

export const ENG_DYNAMIC_PRESSURE = 1;
export const PROVENANCE_USER_ENTERED = 1;
export const PROVENANCE_MISSING = 5;

export async function evaluateDynamicPressure(airDensityKgM3: number | null, speedMps: number | null): Promise<EngineeringEvalResult> {
  const values = [airDensityKgM3 ?? 0, speedMps ?? 0];
  const states = [
    airDensityKgM3 == null ? PROVENANCE_MISSING : PROVENANCE_USER_ENTERED,
    speedMps == null ? PROVENANCE_MISSING : PROVENANCE_USER_ENTERED,
  ];
  return engineeringEval(ENG_DYNAMIC_PRESSURE, values, states);
}
