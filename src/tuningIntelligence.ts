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

/** Exhaustive map from every supported Tune organization label to an engine discipline. */
export const UI_DISCIPLINE_TO_ENGINE: Readonly<Record<string, EngineDisciplineId>> = Object.freeze({
  'Circuit / Road Course': 1,
  'Street / Road Sport': 2,
  'Hillclimb / Touge': 2,
  'Oval / Speedway': 8,
  Drag: 3,
  Drift: 4,
  'Rally Stage': 7,
  Rallycross: 6,
  'Cross-Country / Off-Road Racing': 6,
  'Circuit · Grip Race': 1,
  'Circuit · Time Attack / Qualifying': 1,
  'Circuit · Endurance / Race Pace': 1,
  'Oval / Speedway · Sprint': 8,
  'Oval / Speedway · Endurance': 8,
  'Drift · Drift Zone / Score': 4,
  'Drift · Drift Meetup': 4,
});

export type DisciplineMapping =
  | { ok: true; engineId: EngineDisciplineId; uiLabel: string; engineKey: string }
  | { ok: false; uiLabel: string; error: string };

/**
 * Explicit, exhaustive UI→engine discipline mapping.
 * Unknown / empty / nullish labels never silently become circuit.
 */
export function mapUiDisciplineToEngine(label: string | null | undefined): DisciplineMapping {
  if (label == null) {
    return { ok: false, uiLabel: '', error: 'Discipline label is missing.' };
  }
  if (typeof label !== 'string') {
    return { ok: false, uiLabel: String(label), error: 'Discipline label must be a string.' };
  }
  const uiLabel = label.trim();
  if (!uiLabel) {
    return { ok: false, uiLabel: '', error: 'Discipline label is empty.' };
  }
  if (!Object.prototype.hasOwnProperty.call(UI_DISCIPLINE_TO_ENGINE, uiLabel)) {
    return { ok: false, uiLabel, error: `Unsupported organization discipline label: ${uiLabel}` };
  }
  const engineId = UI_DISCIPLINE_TO_ENGINE[uiLabel]!;
  const meta = ENGINE_DISCIPLINES.find(item => item.id === engineId);
  if (!meta) {
    return { ok: false, uiLabel, error: `Engine discipline ${engineId} is not registered.` };
  }
  return { ok: true, engineId, uiLabel, engineKey: meta.key };
}

/** Validate a numeric engine discipline identifier before native calls. */
export function validateEngineDisciplineId(value: unknown):
  | { ok: true; id: EngineDisciplineId }
  | { ok: false; error: string } {
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    return { ok: false, error: 'Engine discipline must be an integer identifier.' };
  }
  if (value < 0 || value >= ENGINE_DISCIPLINES.length) {
    return { ok: false, error: `Unsupported engine discipline id: ${value}` };
  }
  return { ok: true, id: value as EngineDisciplineId };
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

/** Recommendation classification — never conflates physical analysis with verified game settings. */
export type RecommendationClassification =
  | 'verified_game_recommendation'
  | 'physical_analysis_only'
  | 'evidence_insufficient'
  | 'unsupported'
  | 'fixture_only'
  | 'invalid_request'
  | 'native_error';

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
  tradeOffs: string;
  missingEvidence: string;
  assumptions: string;
};

export type IntelligenceView = {
  ok: boolean;
  status: 'success' | 'partial' | 'unavailable' | 'unsupported' | 'invalid_request' | 'error';
  classification: RecommendationClassification;
  summary: string;
  rejectionReason: string;
  rangesVerified: boolean;
  physicalAnalysisComplete: boolean;
  warnings: string[];
  parameters: IntelligenceParameterView[];
  engineVersion?: string;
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

const ENGINE_STATUS = {
  SUCCESS: 0,
  PARTIAL: 1,
  UNAVAILABLE: 2,
  ERROR: 3,
} as const;

export function buildBaselinePayload(values?: Partial<Record<string, number>>) {
  return {
    values: TUNE_VALUE_ORDER.map(key => values?.[key] ?? 0),
    hasValue: TUNE_VALUE_ORDER.map(key => (values && values[key] !== undefined && Number.isFinite(values[key]!) ? 1 : 0)),
  };
}

function errorView(
  status: IntelligenceView['status'],
  classification: RecommendationClassification,
  message: string,
  extras: Partial<IntelligenceView> = {},
): IntelligenceView {
  return {
    ok: false,
    status,
    classification,
    summary: extras.summary || '',
    rejectionReason: extras.rejectionReason || message,
    rangesVerified: false,
    physicalAnalysisComplete: false,
    warnings: extras.warnings || [],
    parameters: extras.parameters || [],
    engineVersion: extras.engineVersion,
    error: message,
  };
}

export function evidenceLabel(code: number): string | null {
  switch (code) {
    case 0: return 'missing';
    case 1: return 'unconfirmed_fixture';
    case 2: return 'verified';
    case 3: return 'user_entered';
    case 4: return 'unverified';
    case 5: return 'unsupported';
    default: return null;
  }
}

export function confidenceLabel(code: number): string | null {
  switch (code) {
    case 0: return 'none';
    case 1: return 'low';
    case 2: return 'medium';
    case 3: return 'high';
    default: return null;
  }
}

export function availabilityLabel(code: number): string | null {
  switch (code) {
    case 0: return 'available';
    case 1: return 'physical_only';
    case 2: return 'evidence_insufficient';
    case 3: return 'unsupported';
    case 4: return 'invalid_input';
    case 5: return 'not_applicable';
    default: return null;
  }
}

function mapEngineStatus(code: number): IntelligenceView['status'] | null {
  if (code === ENGINE_STATUS.SUCCESS) return 'success';
  if (code === ENGINE_STATUS.PARTIAL) return 'partial';
  if (code === ENGINE_STATUS.UNAVAILABLE) return 'unavailable';
  if (code === ENGINE_STATUS.ERROR) return 'error';
  return null;
}

function deriveClassification(
  status: IntelligenceView['status'],
  rangesVerified: boolean,
  parameters: IntelligenceParameterView[],
): RecommendationClassification {
  if (status === 'error') return 'native_error';
  if (status === 'invalid_request') return 'invalid_request';
  if (status === 'unsupported') return 'unsupported';
  if (status === 'unavailable') return 'evidence_insufficient';

  const hasAvailable = parameters.some(p => p.availability === 'available' && p.proposed !== null);
  const hasPhysical = parameters.some(p => p.availability === 'physical_only');
  const hasFixture = parameters.some(p => p.evidence === 'unconfirmed_fixture');
  const hasUnsupported = parameters.length > 0 && parameters.every(p =>
    p.availability === 'unsupported' || p.availability === 'not_applicable');

  if (status === 'success' && rangesVerified && hasAvailable) return 'verified_game_recommendation';
  if (hasUnsupported && !hasPhysical && !hasAvailable) return 'unsupported';
  if (hasFixture && !hasPhysical && !hasAvailable) return 'fixture_only';
  if (hasPhysical || status === 'partial') return 'physical_analysis_only';
  if (status === 'success' && rangesVerified) return 'verified_game_recommendation';
  return 'evidence_insufficient';
}

function validateParameter(raw: RecommendParameter, index: number): { ok: true; value: IntelligenceParameterView } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: `Parameter ${index} is missing.` };
  }
  if (typeof raw.parameterId !== 'number' || !Number.isInteger(raw.parameterId) || raw.parameterId < 0 || raw.parameterId > 24) {
    return { ok: false, error: `Parameter ${index} has an invalid parameterId.` };
  }
  const evidence = evidenceLabel(raw.evidence);
  const confidence = confidenceLabel(raw.confidence);
  const availability = availabilityLabel(raw.availability);
  if (!evidence || !confidence || !availability) {
    return { ok: false, error: `Parameter ${raw.parameterId} has an unknown evidence/confidence/availability code.` };
  }
  const hasCurrent = Boolean(raw.hasCurrent);
  const hasProposed = Boolean(raw.hasProposed);
  if (hasCurrent && !Number.isFinite(raw.currentValue)) {
    return { ok: false, error: `Parameter ${raw.parameterId} current value is non-finite.` };
  }
  if (hasProposed && !Number.isFinite(raw.proposedValue)) {
    return { ok: false, error: `Parameter ${raw.parameterId} proposed value is non-finite.` };
  }
  const missingEvidence = evidence === 'missing' || availability === 'evidence_insufficient'
    ? 'Verified game range or calibration evidence is missing for this parameter.'
    : '';
  const assumptions = availability === 'physical_only'
    ? 'Physical SI analysis only; not a verified Forza slider recommendation.'
    : '';
  const tradeOffs = raw.expectedEffect || '';
  return {
    ok: true,
    value: {
      id: PARAM_NAMES[raw.parameterId] || `param_${raw.parameterId}`,
      parameterId: raw.parameterId,
      current: hasCurrent ? raw.currentValue : null,
      proposed: hasProposed ? raw.proposedValue : null,
      unit: typeof raw.unit === 'string' ? raw.unit : '',
      evidence,
      confidence,
      availability,
      explanation: typeof raw.explanation === 'string' ? raw.explanation : '',
      expectedEffect: typeof raw.expectedEffect === 'string' ? raw.expectedEffect : '',
      warning: typeof raw.warning === 'string' ? raw.warning : '',
      tradeOffs,
      missingEvidence,
      assumptions,
    },
  };
}

/**
 * Validate the complete native recommendation response before accepting it.
 * Ensures ok agrees with status and rejects unknown / malformed payloads.
 */
export function mapRecommendResult(raw: RecommendResult | null | undefined): IntelligenceView {
  if (raw == null || typeof raw !== 'object') {
    return errorView('error', 'native_error', 'Native recommendation response is missing.');
  }

  if (raw.success !== true && raw.success !== false) {
    return errorView('error', 'native_error', 'Native recommendation response is missing success flag.');
  }

  // Hard native failure without a structured status.
  if (!raw.success && (raw.status === undefined || raw.status === null)) {
    return errorView('error', 'native_error', raw.error || 'Native recommendation failed.');
  }

  if (typeof raw.status !== 'number' || !Number.isInteger(raw.status)) {
    return errorView('error', 'native_error', 'Native recommendation status is missing or non-integer.');
  }

  const status = mapEngineStatus(raw.status);
  if (!status) {
    return errorView('error', 'native_error', `Unknown native recommendation status: ${raw.status}`);
  }

  // success flag must agree with status.
  if (raw.success && (status === 'error')) {
    return errorView('error', 'native_error', 'Native response claimed success with an error status.');
  }
  if (!raw.success && (status === 'success' || status === 'partial')) {
    return errorView('error', 'native_error', 'Native response reported failure with a success/partial status.');
  }

  if (status === 'error') {
    return errorView('error', 'native_error', raw.error || raw.rejectionReason || 'Native recommendation failed.', {
      summary: raw.summary || '',
      rejectionReason: raw.rejectionReason || '',
      warnings: Array.isArray(raw.warnings) ? raw.warnings.filter(w => typeof w === 'string') : [],
      engineVersion: raw.engineVersion,
    });
  }

  if (status === 'unavailable' && !raw.success) {
    // Soft rejection at ABI (Unavailable return path can still fill the struct).
  }

  const parameters: IntelligenceParameterView[] = [];
  if (raw.parameters !== undefined) {
    if (!Array.isArray(raw.parameters)) {
      return errorView('error', 'native_error', 'Native parameters payload is not an array.');
    }
    for (let i = 0; i < raw.parameters.length; i += 1) {
      const mapped = validateParameter(raw.parameters[i]!, i);
      if (!mapped.ok) return errorView('error', 'native_error', mapped.error);
      parameters.push(mapped.value);
    }
  }

  const rangesVerified = Boolean(raw.rangesVerified);
  const physicalAnalysisComplete = Boolean(raw.physicalAnalysisComplete);
  const warnings = Array.isArray(raw.warnings) ? raw.warnings.filter(w => typeof w === 'string') : [];
  const classification = deriveClassification(status, rangesVerified, parameters);

  // ok is true only when the engine filled a usable analysis result (success or partial).
  // Unavailable / unsupported / invalid / error never report ok:true.
  const ok = status === 'success' || status === 'partial';

  if (ok && !physicalAnalysisComplete && parameters.length === 0 && !raw.summary) {
    return errorView('error', 'native_error', 'Native response marked success/partial without analysis content.');
  }

  return {
    ok,
    status,
    classification,
    summary: typeof raw.summary === 'string' ? raw.summary : '',
    rejectionReason: typeof raw.rejectionReason === 'string' ? raw.rejectionReason : '',
    rangesVerified,
    physicalAnalysisComplete,
    warnings,
    parameters,
    engineVersion: typeof raw.engineVersion === 'string' ? raw.engineVersion : undefined,
    error: ok ? undefined : (raw.error || raw.rejectionReason || undefined),
  };
}

export async function requestTuningIntelligence(request: IntelligenceRequest): Promise<IntelligenceView> {
  const discipline = validateEngineDisciplineId(request.discipline);
  if (!discipline.ok) {
    return errorView('invalid_request', 'invalid_request', discipline.error);
  }
  if (request.game !== 0 && request.game !== 1 && request.game !== 2) {
    return errorView('invalid_request', 'invalid_request', `Unsupported engine game id: ${request.game}`);
  }
  for (const [key, value] of Object.entries(request.vehicle || {})) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return errorView('invalid_request', 'invalid_request', `Vehicle field ${key} must be finite.`);
    }
  }
  const baseline = request.baselineValues ? buildBaselinePayload(request.baselineValues) : undefined;
  try {
    const engine = await import('expo-atlas-engine');
    const raw = await engine.recommendTune({
      game: request.game,
      discipline: discipline.id,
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

/** Build a versioned intelligence snapshot for local persistence (does not overwrite typed values). */
export function buildIntelligenceSnapshot(input: {
  game: string;
  vehicleId: string;
  buildId: string;
  disciplineLabel: string;
  engineDisciplineId: EngineDisciplineId;
  view: IntelligenceView;
  assumptions: Record<string, string | number | boolean | null>;
  calculatedAt: number;
  engineVersion: string;
  abiVersion: number;
}): IntelligenceSnapshot {
  return {
    schemaVersion: 1,
    game: input.game,
    vehicleId: input.vehicleId,
    buildId: input.buildId,
    disciplineLabel: input.disciplineLabel,
    engineDisciplineId: input.engineDisciplineId,
    engineVersion: input.engineVersion,
    abiVersion: input.abiVersion,
    calculatedAt: input.calculatedAt,
    status: input.view.status,
    classification: input.view.classification,
    rangesVerified: input.view.rangesVerified,
    physicalAnalysisComplete: input.view.physicalAnalysisComplete,
    summary: input.view.summary,
    warnings: [...input.view.warnings],
    assumptions: { ...input.assumptions },
    parameters: input.view.parameters.map(p => ({
      id: p.id,
      parameterId: p.parameterId,
      current: p.current,
      proposed: p.proposed,
      unit: p.unit,
      evidence: p.evidence,
      confidence: p.confidence,
      availability: p.availability,
      explanation: p.explanation,
      expectedEffect: p.expectedEffect,
      warning: p.warning,
      tradeOffs: p.tradeOffs,
      missingEvidence: p.missingEvidence,
      assumptions: p.assumptions,
    })),
  };
}

export type IntelligenceSnapshotParameter = {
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
  tradeOffs: string;
  missingEvidence: string;
  assumptions: string;
};

export type IntelligenceSnapshot = {
  schemaVersion: 1;
  game: string;
  vehicleId: string;
  buildId: string;
  disciplineLabel: string;
  engineDisciplineId: EngineDisciplineId;
  engineVersion: string;
  abiVersion: number;
  calculatedAt: number;
  status: IntelligenceView['status'];
  classification: RecommendationClassification;
  rangesVerified: boolean;
  physicalAnalysisComplete: boolean;
  summary: string;
  warnings: string[];
  assumptions: Record<string, string | number | boolean | null>;
  parameters: IntelligenceSnapshotParameter[];
};

/** Extract numeric engineValues map from a snapshot without inventing slider numbers. */
export function engineValuesFromSnapshot(snapshot: IntelligenceSnapshot): Record<string, number> {
  const values: Record<string, number> = {};
  for (const parameter of snapshot.parameters) {
    if (
      parameter.proposed !== null
      && Number.isFinite(parameter.proposed)
      && parameter.availability !== 'evidence_insufficient'
      && parameter.availability !== 'not_applicable'
      && parameter.availability !== 'unsupported'
      && parameter.availability !== 'invalid_input'
    ) {
      values[parameter.id] = parameter.proposed;
    }
  }
  return values;
}
