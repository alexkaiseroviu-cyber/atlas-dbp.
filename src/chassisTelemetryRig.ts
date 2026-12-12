/**
 * Chassis / balance telemetry rig adapted from the FORZALAB HTML prototype.
 *
 * ATLAS adaptations (do not reverse these):
 * - No bundled car catalog, invented lap times, PI gains, or benchmark tower.
 * - No UDP/WebSocket networking — live game telemetry stays behind lapAnalysis.
 * - Every derived number is labeled unconfirmed_fixture or user_entered.
 * - Style "presets" only mutate StyleControls; they never invent sector times.
 */
import type { EvidenceStatus } from './domain.ts';
import type { ProvisionalSolution, StyleControls } from './provisionalComposer.ts';
import { DEFAULT_STYLE_CONTROLS } from './provisionalComposer.ts';

export type TelemetrySourceKind = 'calc_model' | 'user_entered' | 'parser_not_present' | 'imported_dash_packet';

export type TelemetrySourceTag = {
  kind: TelemetrySourceKind;
  evidence: EvidenceStatus;
  label: string;
};

export type BalanceReadout = {
  /** Negative = understeer bias, positive = oversteer bias (fixture index). */
  index: number;
  /** 0–100 position for the balance marker. */
  markerPercent: number;
  text: string;
  evidence: EvidenceStatus;
  formulaNote: string;
};

export type CornerCallout = {
  fl: string;
  fr: string;
  rl: string;
  rr: string;
  evidence: EvidenceStatus;
};

export type ChassisRigModel = {
  source: TelemetrySourceTag;
  drivetrain: string;
  frontWeightPercent: number | null;
  massLabel: string;
  powerLabel: string;
  torqueLabel: string;
  balance: BalanceReadout | null;
  corners: CornerCallout | null;
  springs: { front: number; rear: number; evidence: EvidenceStatus } | null;
  arbs: { front: number; rear: number; evidence: EvidenceStatus } | null;
  gearingNote: string;
  notes: string[];
};

export type StylePresetId =
  | 'NEUTRAL'
  | 'META'
  | 'GRIP'
  | 'BAL'
  | 'ENTRY'
  | 'EXIT'
  | 'SOFT'
  | 'STIFF'
  | 'CUSTOM';

export type StylePreset = {
  id: StylePresetId;
  label: string;
  /** Accent for UI only — not a performance claim. */
  color: string;
  style: StyleControls;
  note: string;
};

/** Style-only presets. No lap deltas, PI deltas, or fabricated parts lists. */
export const STYLE_PRESETS: StylePreset[] = [
  {
    id: 'NEUTRAL',
    label: 'NEUTRAL',
    color: '#8a99b2',
    style: { ...DEFAULT_STYLE_CONTROLS },
    note: 'Baseline style biases (all zero / ride·roll = 1).',
  },
  {
    id: 'META',
    label: 'META',
    color: '#00e5ff',
    style: { overallBalance: 0.05, turnEntryBalance: 0.1, turnExitBalance: 0.05, rideStiffness: 1.05, rollStiffness: 1.1 },
    note: 'Slightly stiffer roll with mild entry stability — style only.',
  },
  {
    id: 'GRIP',
    label: 'GRIP',
    color: '#00e676',
    style: { overallBalance: -0.05, turnEntryBalance: 0.2, turnExitBalance: 0.15, rideStiffness: 0.95, rollStiffness: 0.9 },
    note: 'Softer roll, stabler entry/exit — style only.',
  },
  {
    id: 'BAL',
    label: 'BAL',
    color: '#3b82f6',
    style: { overallBalance: 0, turnEntryBalance: 0, turnExitBalance: 0, rideStiffness: 1, rollStiffness: 1 },
    note: 'Same as neutral; kept as an explicit balanced label.',
  },
  {
    id: 'ENTRY',
    label: 'ENTRY',
    color: '#ffaa00',
    style: { overallBalance: 0.1, turnEntryBalance: 0.35, turnExitBalance: -0.1, rideStiffness: 1, rollStiffness: 1.05 },
    note: 'Favors turn-entry stability — style only.',
  },
  {
    id: 'EXIT',
    label: 'EXIT',
    color: '#b366ff',
    style: { overallBalance: -0.1, turnEntryBalance: -0.1, turnExitBalance: 0.35, rideStiffness: 1, rollStiffness: 1.05 },
    note: 'Favors turn-exit stability — style only.',
  },
  {
    id: 'SOFT',
    label: 'SOFT',
    color: '#38bdf8',
    style: { overallBalance: 0, turnEntryBalance: 0, turnExitBalance: 0, rideStiffness: 0.7, rollStiffness: 0.7 },
    note: 'Lower ride and roll stiffness — style only.',
  },
  {
    id: 'STIFF',
    label: 'STIFF',
    color: '#f43f5e',
    style: { overallBalance: 0, turnEntryBalance: 0, turnExitBalance: 0, rideStiffness: 1.35, rollStiffness: 1.35 },
    note: 'Higher ride and roll stiffness — style only.',
  },
];

export function stylePresetById(id: StylePresetId): StylePreset | undefined {
  if (id === 'CUSTOM') return undefined;
  return STYLE_PRESETS.find(preset => preset.id === id);
}

export function calcModelSourceTag(): TelemetrySourceTag {
  return {
    kind: 'calc_model',
    evidence: 'unconfirmed_fixture',
    label: 'CALC MODEL · unconfirmed_fixture',
  };
}

export function parserAbsentSourceTag(reason: string): TelemetrySourceTag {
  return {
    kind: 'parser_not_present',
    evidence: 'unsupported',
    label: `PARSER NOT PRESENT · ${reason}`,
  };
}

function stepped(solution: ProvisionalSolution, key: string): number | null {
  const value = solution.values[key];
  return value ? value.stepped : null;
}

/**
 * Transparent understeer/oversteer index from provisional ARB/diff + style.
 * Adapted from the FORZALAB balance heuristic; never presented as measured telemetry.
 */
export function computeBalanceFromSolution(solution: ProvisionalSolution): BalanceReadout {
  const arbF = stepped(solution, 'arb_front') ?? 10;
  const arbR = stepped(solution, 'arb_rear') ?? 10;
  const diffA = stepped(solution, 'diff_accel') ?? 50;
  const style = solution.styleApplied;

  const arbDiff = (arbR - arbF) * 0.45;
  const diffBias = (diffA - 65) * 0.12;
  const styleBias = style.overallBalance * 12 + style.turnExitBalance * 6 - style.turnEntryBalance * 4;
  const raw = arbDiff + diffBias + styleBias;
  const index = Math.max(-45, Math.min(45, raw));
  const markerPercent = Math.max(0, Math.min(100, 50 + index));

  const text = Math.abs(index) < 0.8
    ? 'NEUTRAL 0.0%'
    : index > 0
      ? `OVERSTEER +${index.toFixed(1)}%`
      : `UNDERSTEER ${index.toFixed(1)}%`;

  return {
    index,
    markerPercent,
    text,
    evidence: 'unconfirmed_fixture',
    formulaNote:
      'Balance = clamp((ARB_R−ARB_F)×0.45 + (diff_accel−65)×0.12 + style biases, −45…+45). Fixture heuristic, not measured telemetry.',
  };
}

export type ChassisRigVehicleFacts = {
  drivetrain: string;
  frontWeightPercent: number | null;
  massLabel: string;
  powerLabel: string;
  torqueLabel: string;
};

export function buildChassisRigModel(
  vehicle: ChassisRigVehicleFacts,
  solution: ProvisionalSolution | null,
  parserAvailable: boolean,
): ChassisRigModel {
  const notes: string[] = [
    'Chassis rig visualizes user-entered physicals and provisional fixture output.',
    'It does not invent lap times, sector splits, PI class, or upgrade power gains.',
  ];

  if (!parserAvailable) {
    notes.push('Live Forza UDP / Dash stream is not present in this build (offline-first).');
  }

  const source = solution ? calcModelSourceTag() : {
    kind: 'user_entered' as const,
    evidence: 'user_entered' as const,
    label: 'USER ENTERED · run provisional calculator for fixture corners',
  };

  if (!solution) {
    return {
      source,
      drivetrain: vehicle.drivetrain,
      frontWeightPercent: vehicle.frontWeightPercent,
      massLabel: vehicle.massLabel,
      powerLabel: vehicle.powerLabel,
      torqueLabel: vehicle.torqueLabel,
      balance: null,
      corners: null,
      springs: null,
      arbs: null,
      gearingNote: 'Gearing — not yet calibrated (solver unsupported).',
      notes,
    };
  }

  const psiF = stepped(solution, 'pressure_front');
  const psiR = stepped(solution, 'pressure_rear');
  const camF = stepped(solution, 'camber_front');
  const camR = stepped(solution, 'camber_rear');
  const sprF = stepped(solution, 'spring_front');
  const sprR = stepped(solution, 'spring_rear');
  const arbF = stepped(solution, 'arb_front');
  const arbR = stepped(solution, 'arb_rear');

  return {
    source: calcModelSourceTag(),
    drivetrain: vehicle.drivetrain,
    frontWeightPercent: vehicle.frontWeightPercent,
    massLabel: vehicle.massLabel,
    powerLabel: vehicle.powerLabel,
    torqueLabel: vehicle.torqueLabel,
    balance: computeBalanceFromSolution(solution),
    corners: {
      fl: camF !== null ? `${camF.toFixed(1)}°` : '—',
      fr: psiF !== null ? `${psiF.toFixed(1)}` : '—',
      rl: camR !== null ? `${camR.toFixed(1)}°` : '—',
      rr: psiR !== null ? `${psiR.toFixed(1)}` : '—',
      evidence: 'unconfirmed_fixture',
    },
    springs: sprF !== null && sprR !== null
      ? { front: sprF, rear: sprR, evidence: 'unconfirmed_fixture' }
      : null,
    arbs: arbF !== null && arbR !== null
      ? { front: arbF, rear: arbR, evidence: 'unconfirmed_fixture' }
      : null,
    gearingNote: solution.gearing.message,
    notes: [...notes, ...solution.notes.slice(0, 2)],
  };
}
