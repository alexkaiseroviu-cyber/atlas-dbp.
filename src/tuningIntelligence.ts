/**
 * Phase 5 Tuning Intelligence adapter.
 *
 * Maps application inputs to the C++ ABI v3 recommendation pipeline.
 * Does not reimplement solver math in TypeScript — the native engine is authoritative.
 */

export type EngineGameId = 0 | 1 | 2;
export type EngineDisciplineId = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export const ENGINE_DISCIPLINES: { id: EngineDisciplineId; key: string; label: string }[] = [
  { id: 0, key: 'road', label: 'Road racing' },
  { id: 1, key: 'circuit', label: 'Circuit racing' },
  { id: 2, key: 'street', label: 'Street racing' },
  { id: 3, key: 'drag', label: 'Drag racing' },
  { id: 4, key: 'drift', label: 'Drift' },
  { id: 5, key: 'off_road', label: 'Off-road' },
  { id: 6, key: 'cross_country', label: 'Cross-country' },
  { id: 7, key: 'rally', label: 'Rally' },
  { id: 8, key: 'speed', label: 'Speed-focused' },
];

/** Map UI organization labels onto engine discipline IDs without inventing game modes. */
export function mapUiDisciplineToEngine(label: string): EngineDisciplineId {
  const s = label.toLowerCase();
  if (s.includes('drag')) return 3;
  if (s.includes('drift')) return 4;
  if (s.includes('rallycross') || s.includes('cross-country') || s.includes('cross country') || s.includes('off-road') || s.includes('off road')) {
    if (s.includes('rally') && !s.includes('cross')) return 7;
    if (s.includes('cross')) return 6;
    return 5;
  }
  if (s.includes('rally')) return 7;
  if (s.includes('oval') || s.includes('speedway') || s.includes('speed')) return 8;
  if (s.includes('street') || s.includes('road sport') || s.includes('hillclimb') || s.includes('touge')) return 2;
  if (s.includes('circuit') || s.includes('time attack') || s.includes('endurance') || s.includes('grip race')) return 1;
  if (s.includes('road')) return 0;
  return 1;
}

export type IntelligenceVehicleInput = {
  mass_kg: number;
  front_weight_fraction: number;
  wheelbase_m: number;
  track_m: number;
  tire_diameter_m: number;
  drivetrain: number;
  adjustable_aero: number;
  power_kw: number;
  torque_nm: number;
};

export type IntelligenceRequest = {
  game: EngineGameId;
  discipline: EngineDisciplineId;
  vehicle: IntelligenceVehicleInput;
  cgHeightM?: number | null;
  tireTempFrontC?: number | null;
  tireTempRearC?: number | null;
  targetSpeedKph?: number | null;
  redlineRpm?: number | null;
  gearCount?: number | null;
  upgradeCompatibility?: 0 | 1 | 2;
  requireVerifiedSliders?: boolean;
  baselineValues?: Partial<Record<string, number>>;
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

export type IntelligenceParameterView = {
  id: string;
  parameterId: number;
  current: number | null;
  proposed: number | null;
  unit: string;
  evidence: string;
  confidence: string;
  availability: string;
  explanation: string;
  expectedEffect: string;
  warning: string;
};

export type IntelligenceView = {
  ok: boolean;
  status: 'success' | 'partial' | 'unavailable' | 'error';
  summary: string;
  rejectionReason: string;
  rangesVerified: boolean;
  physicalAnalysisComplete: boolean;
  warnings: string[];
  parameters: IntelligenceParameterView[];
  error?: string;
};

const PARAM_NAMES: Record<number, string> = {
  0: 'pressure_front', 1: 'pressure_rear', 2: 'spring_front', 3: 'spring_rear',
  4: 'ride_front', 5: 'ride_rear', 6: 'bump_front', 7: 'bump_rear',
  8: 'rebound_front', 9: 'rebound_rear', 10: 'arb_front', 11: 'arb_rear',
  12: 'camber_front', 13: 'camber_rear', 14: 'toe_front', 15: 'toe_rear',
  16: 'caster', 17: 'diff_accel', 18: 'diff_decel', 19: 'diff_center',
  20: 'brake_balance', 21: 'brake_pressure', 22: 'final_drive', 23: 'aero_front', 24: 'aero_rear',
};

const TUNE_VALUE_ORDER = [
  'spring_front', 'spring_rear', 'ride_front', 'ride_rear',
  'bump_front', 'bump_rear', 'rebound_front', 'rebound_rear',
  'arb_front', 'arb_rear', 'camber_front', 'camber_rear',
  'toe_front', 'toe_rear', 'caster', 'pressure_front', 'pressure_rear',
  'diff_accel', 'diff_decel', 'brake_balance', 'brake_pressure',
] as const;

export function buildBaselinePayload(values?: Partial<Record<string, number>>) {
  return {
    values: TUNE_VALUE_ORDER.map(key => values?.[key] ?? 0),
    hasValue: TUNE_VALUE_ORDER.map(key => (values && values[key] !== undefined && Number.isFinite(values[key]!) ? 1 : 0)),
  };
}

function mapStatus(code: number | undefined): IntelligenceView['status'] {
  if (code === 0) return 'success';
  if (code === 1) return 'partial';
  if (code === 2) return 'unavailable';
  return 'error';
}

export function mapRecommendResult(raw: RecommendResult): IntelligenceView {
  if (!raw.success && raw.status === undefined) {
    return {
      ok: false,
      status: 'error',
      summary: '',
      rejectionReason: raw.error || 'Native recommendation failed.',
      rangesVerified: false,
      physicalAnalysisComplete: false,
      warnings: [],
      parameters: [],
      error: raw.error || 'Native recommendation failed.',
    };
  }
  return {
    ok: raw.success,
    status: mapStatus(raw.status),
    summary: raw.summary || '',
    rejectionReason: raw.rejectionReason || '',
    rangesVerified: Boolean(raw.rangesVerified),
    physicalAnalysisComplete: Boolean(raw.physicalAnalysisComplete),
    warnings: raw.warnings || [],
    parameters: (raw.parameters || []).map(p => ({
      id: PARAM_NAMES[p.parameterId] || `param_${p.parameterId}`,
      parameterId: p.parameterId,
      current: p.hasCurrent ? p.currentValue : null,
      proposed: p.hasProposed ? p.proposedValue : null,
      unit: p.unit || '',
      evidence: evidenceLabel(p.evidence),
      confidence: confidenceLabel(p.confidence),
      availability: availabilityLabel(p.availability),
      explanation: p.explanation || '',
      expectedEffect: p.expectedEffect || '',
      warning: p.warning || '',
    })),
    error: raw.error,
  };
}

export function evidenceLabel(code: number): string {
  switch (code) {
    case 0: return 'missing';
    case 1: return 'unconfirmed_fixture';
    case 2: return 'verified';
    case 3: return 'user_entered';
    case 4: return 'unverified';
    case 5: return 'unsupported';
    default: return 'unknown';
  }
}

export function confidenceLabel(code: number): string {
  switch (code) {
    case 0: return 'none';
    case 1: return 'low';
    case 2: return 'medium';
    case 3: return 'high';
    default: return 'unknown';
  }
}

export function availabilityLabel(code: number): string {
  switch (code) {
    case 0: return 'available';
    case 1: return 'physical_only';
    case 2: return 'evidence_insufficient';
    case 3: return 'unsupported';
    case 4: return 'invalid_input';
    case 5: return 'not_applicable';
    default: return 'unknown';
  }
}

export async function requestTuningIntelligence(request: IntelligenceRequest): Promise<IntelligenceView> {
  const baseline = request.baselineValues ? buildBaselinePayload(request.baselineValues) : undefined;
  try {
    const engine = await import('expo-atlas-engine');
    const raw = await engine.recommendTune({
      game: request.game,
      discipline: request.discipline,
      vehicle: request.vehicle,
      cgHeightM: request.cgHeightM ?? null,
      tireTempFrontC: request.tireTempFrontC ?? null,
      tireTempRearC: request.tireTempRearC ?? null,
      targetSpeedKph: request.targetSpeedKph ?? null,
      redlineRpm: request.redlineRpm ?? null,
      gearCount: request.gearCount ?? 6,
      upgradeCompatibility: request.upgradeCompatibility ?? 0,
      requireVerifiedSliders: request.requireVerifiedSliders ?? true,
      baselineValues: baseline?.values,
      baselineHasValue: baseline?.hasValue,
    });
    return mapRecommendResult(raw);
  } catch (error) {
    return mapRecommendResult({
      success: false,
      error: error instanceof Error ? error.message : 'Native recommendation failed.',
    });
  }
}

export async function requestGearingAnalysis(input: {
  game: EngineGameId;
  gearCount: number;
  drivetrain: number;
  redlineRpm: number;
  tireDiameterM: number;
  targetSpeedKph: number;
  torqueNm: number;
}): Promise<GearingAnalysisResult> {
  try {
    const engine = await import('expo-atlas-engine');
    return await engine.analyzeGearing(input.game, {
      gear_count: input.gearCount,
      drivetrain: input.drivetrain,
      redline_rpm: input.redlineRpm,
      tire_diameter_m: input.tireDiameterM,
      target_speed_kph: input.targetSpeedKph,
      torque_nm: input.torqueNm,
    });
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : 'Native gearing analysis failed.' };
  }
}

/** Compare baseline vs proposed for parameters that have both. */
export function compareIntelligenceParameters(view: IntelligenceView): { id: string; from: number; to: number; delta: number }[] {
  return view.parameters
    .filter(p => p.current !== null && p.proposed !== null)
    .map(p => ({ id: p.id, from: p.current!, to: p.proposed!, delta: p.proposed! - p.current! }));
}
