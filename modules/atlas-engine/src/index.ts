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

export type RecommendParameter = {
  parameterId: number;
  currentValue: number;
  proposedValue: number;
  hasCurrent: number;
  hasProposed: number;
  evidence: number;
  confidence: number;
  availability: number;
  unit: string;
  explanation: string;
  expectedEffect: string;
  warning: string;
};

export type RecommendResult = {
  success: boolean;
  error?: string;
  status?: number;
  rangesVerified?: boolean;
  physicalAnalysisComplete?: boolean;
  summary?: string;
  rejectionReason?: string;
  warnings?: string[];
  parameters?: RecommendParameter[];
  engineVersion?: string;
};

export type GearingAnalysisResult = {
  success: boolean;
  error?: string;
  gearCount?: number;
  finalDrive?: number;
  predictedTopSpeedKph?: number;
  ratios?: number[];
  overall?: number[];
  speedAtRedlineKph?: number[];
  rpmAtTargetSpeed?: number[];
  spacingRatio?: number[];
  meanSpacing?: number;
  spacingSpread?: number;
  tractionWarning?: boolean;
  powerBandWarning?: boolean;
  notes?: string;
};

export type RecommendTuneArgs = {
  game: EngineGameId;
  discipline: number;
  vehicle: Record<string, number>;
  cgHeightM?: number | null;
  tireTempFrontC?: number | null;
  tireTempRearC?: number | null;
  targetSpeedKph?: number | null;
  redlineRpm?: number | null;
  gearCount?: number | null;
  upgradeCompatibility?: number;
  requireVerifiedSliders?: boolean;
  baselineValues?: number[];
  baselineHasValue?: number[];
};

type NativeEngineModule = {
  getCapabilities(game: EngineGameId): Promise<EngineCapabilities> | EngineCapabilities;
  composeGripStreet(game: EngineGameId, input: Record<string, number>, requireVerifiedRanges: boolean): Promise<EngineSolution> | EngineSolution;
  recommendTune?(args: RecommendTuneArgs): Promise<RecommendResult> | RecommendResult;
  analyzeGearing?(game: EngineGameId, input: Record<string, number>): Promise<GearingAnalysisResult> | GearingAnalysisResult;
  engineeringEval?(op: number, values: number[], states: number[]): Promise<EngineeringEvalResult> | EngineeringEvalResult;
};

export type EngineeringEvalResult = {
  ok: boolean;
  error?: string;
  classification?: number;
  modelVersion?: string;
  explanation?: string;
  limitations?: string;
  values?: number[];
  present?: number[];
  evidence?: number[];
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

export async function recommendTune(args: RecommendTuneArgs): Promise<RecommendResult> {
  const module = native();
  if (!module) return { success: false, error: 'Native engine module is unavailable. Use an ATLAS development build, not Expo Go.' };
  if (!module.recommendTune) return { success: false, error: 'Native engine build does not expose recommendTune (ABI v3 required).' };
  try { return await module.recommendTune(args); }
  catch (error) { return { success: false, error: error instanceof Error ? error.message : 'Native recommendation failed.' }; }
}

export async function engineeringEval(op: number, values: number[], states: number[]): Promise<EngineeringEvalResult> {
  const module = native();
  if (!module || !module.engineeringEval) {
    return { ok: false, error: 'Native engine module is unavailable. Use an ATLAS development build, not Expo Go.' };
  }
  try { return await module.engineeringEval(op, values, states); }
  catch (error) { return { ok: false, error: error instanceof Error ? error.message : 'Native engineering evaluation failed.' }; }
}

export async function analyzeGearing(game: EngineGameId, input: Record<string, number>): Promise<GearingAnalysisResult> {
  const module = native();
  if (!module) return { success: false, error: 'Native engine module is unavailable. Use an ATLAS development build, not Expo Go.' };
  if (!module.analyzeGearing) return { success: false, error: 'Native engine build does not expose analyzeGearing (ABI v3 required).' };
  try { return await module.analyzeGearing(game, input); }
  catch (error) { return { success: false, error: error instanceof Error ? error.message : 'Native gearing analysis failed.' }; }
}
