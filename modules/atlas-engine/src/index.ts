import { requireNativeModule } from 'expo-modules-core';

export type EngineGameId = 0 | 1 | 2;
export type EngineCapabilities = {
  available: boolean;
  error?: string;
  engineVersion?: string;
  abiVersion?: number;
  game?: string;
  featureMask?: number;
  features?: Record<string, boolean>;
  rangesVerified?: boolean;
  catalogEvidence?: number;
  catalogCount?: number;
  rangeEvidence?: number[];
  rangeMinimum?: number[];
  rangeMaximum?: number[];
};
export type EngineSolution = {
  success: boolean;
  error?: string;
  engineVersion?: string;
  rangeEvidenceStatus?: string;
  notes?: string;
  values?: Record<string, number>;
};
type NativeEngineModule = {
  getCapabilities(game: EngineGameId): Promise<EngineCapabilities> | EngineCapabilities;
  composeGripStreet(game: EngineGameId, input: Record<string, number>, requireVerifiedRanges: boolean): Promise<EngineSolution> | EngineSolution;
};

let nativeModule: NativeEngineModule | null | undefined;
function native(): NativeEngineModule | null {
  if (nativeModule === undefined) {
    try { nativeModule = requireNativeModule<NativeEngineModule>('AtlasDBPEngine'); }
    catch { nativeModule = null; }
  }
  return nativeModule;
}

export async function getEngineCapabilities(game: EngineGameId): Promise<EngineCapabilities> {
  const module = native();
  if (!module) return { available: false, error: 'Native engine module is unavailable. Use an ATLAS development build, not Expo Go.' };
  try { return await module.getCapabilities(game); }
  catch (error) { return { available: false, error: error instanceof Error ? error.message : 'Native engine call failed.' }; }
}

export async function composeGripStreet(game: EngineGameId, input: Record<string, number>, requireVerifiedRanges = true): Promise<EngineSolution> {
  const module = native();
  if (!module) return { success: false, error: 'Native engine module is unavailable. Use an ATLAS development build, not Expo Go.' };
  try { return await module.composeGripStreet(game, input, requireVerifiedRanges); }
  catch (error) { return { success: false, error: error instanceof Error ? error.message : 'Native engine call failed.' }; }
}
