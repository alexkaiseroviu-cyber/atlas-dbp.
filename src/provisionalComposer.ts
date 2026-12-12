/**
 * Provisional / fixture Grip-Street composition for ATLAS-D.B.P.
 *
 * Mirrors the unsupported heuristics documented in third_party/atlas-engine
 * docs/DERIVATIONS.md so a calculator path exists while RANGE_REGISTRY is empty.
 * Every returned value is labeled unconfirmed_fixture. This path must never be
 * presented as verified game data. Production composition stays behind
 * isProductionRangeVerified + the native requireVerifiedRanges gate.
 */
import type { EvidenceStatus } from './domain.ts';
import type { GameId } from './vehicleData.ts';
import { isProductionRangeVerified, type TuningParameter } from './tuningRanges.ts';

export type ProvisionalDrivetrain = 'FWD' | 'RWD' | 'AWD';

export type ProvisionalVehicleInput = {
  massKg: number;
  frontWeightFraction: number;
  wheelbaseM: number;
  trackM: number;
  tireDiameterM: number;
  drivetrain: ProvisionalDrivetrain;
  powerKw: number;
  torqueNm: number;
};

/** Transparent style / balance biases applied on top of the fixture model. */
export type StyleControls = {
  /** -1 rear-biased … +1 front-biased overall spring/ARB share */
  overallBalance: number;
  /** -1 freer entry … +1 stabler entry (front ARB / camber) */
  turnEntryBalance: number;
  /** -1 freer exit … +1 stabler exit (rear ARB / diff accel) */
  turnExitBalance: number;
  /** 0.5 soft … 1.5 stiff ride (spring + damper scale) */
  rideStiffness: number;
  /** 0.5 soft … 1.5 stiff roll (ARB scale) */
  rollStiffness: number;
};

export const DEFAULT_STYLE_CONTROLS: StyleControls = {
  overallBalance: 0,
  turnEntryBalance: 0,
  turnExitBalance: 0,
  rideStiffness: 1,
  rollStiffness: 1,
};

export type FixtureIncrement = {
  parameter: string;
  increment: number;
  displayUnit: string;
  source: 'engine_fixture_step';
  evidence: EvidenceStatus;
};

/** Fixture step sizes from the engine composer rounding — not verified game increments. */
export const FIXTURE_INCREMENTS: Record<string, FixtureIncrement> = {
  pressure_front: { parameter: 'pressure_front', increment: 0.1, displayUnit: 'fixture', source: 'engine_fixture_step', evidence: 'unconfirmed_fixture' },
  pressure_rear: { parameter: 'pressure_rear', increment: 0.1, displayUnit: 'fixture', source: 'engine_fixture_step', evidence: 'unconfirmed_fixture' },
  spring_front: { parameter: 'spring_front', increment: 1.0, displayUnit: 'fixture', source: 'engine_fixture_step', evidence: 'unconfirmed_fixture' },
  spring_rear: { parameter: 'spring_rear', increment: 1.0, displayUnit: 'fixture', source: 'engine_fixture_step', evidence: 'unconfirmed_fixture' },
  ride_front: { parameter: 'ride_front', increment: 0.1, displayUnit: 'fixture', source: 'engine_fixture_step', evidence: 'unconfirmed_fixture' },
  ride_rear: { parameter: 'ride_rear', increment: 0.1, displayUnit: 'fixture', source: 'engine_fixture_step', evidence: 'unconfirmed_fixture' },
  bump_front: { parameter: 'bump_front', increment: 0.1, displayUnit: 'fixture', source: 'engine_fixture_step', evidence: 'unconfirmed_fixture' },
  bump_rear: { parameter: 'bump_rear', increment: 0.1, displayUnit: 'fixture', source: 'engine_fixture_step', evidence: 'unconfirmed_fixture' },
  rebound_front: { parameter: 'rebound_front', increment: 0.1, displayUnit: 'fixture', source: 'engine_fixture_step', evidence: 'unconfirmed_fixture' },
  rebound_rear: { parameter: 'rebound_rear', increment: 0.1, displayUnit: 'fixture', source: 'engine_fixture_step', evidence: 'unconfirmed_fixture' },
  arb_front: { parameter: 'arb_front', increment: 0.1, displayUnit: 'fixture', source: 'engine_fixture_step', evidence: 'unconfirmed_fixture' },
  arb_rear: { parameter: 'arb_rear', increment: 0.1, displayUnit: 'fixture', source: 'engine_fixture_step', evidence: 'unconfirmed_fixture' },
  camber_front: { parameter: 'camber_front', increment: 0.1, displayUnit: 'fixture', source: 'engine_fixture_step', evidence: 'unconfirmed_fixture' },
  camber_rear: { parameter: 'camber_rear', increment: 0.1, displayUnit: 'fixture', source: 'engine_fixture_step', evidence: 'unconfirmed_fixture' },
  toe_front: { parameter: 'toe_front', increment: 0.1, displayUnit: 'fixture', source: 'engine_fixture_step', evidence: 'unconfirmed_fixture' },
  toe_rear: { parameter: 'toe_rear', increment: 0.1, displayUnit: 'fixture', source: 'engine_fixture_step', evidence: 'unconfirmed_fixture' },
  caster: { parameter: 'caster', increment: 0.1, displayUnit: 'fixture', source: 'engine_fixture_step', evidence: 'unconfirmed_fixture' },
  diff_accel: { parameter: 'diff_accel', increment: 1.0, displayUnit: '%', source: 'engine_fixture_step', evidence: 'unconfirmed_fixture' },
  diff_decel: { parameter: 'diff_decel', increment: 1.0, displayUnit: '%', source: 'engine_fixture_step', evidence: 'unconfirmed_fixture' },
  brake_balance: { parameter: 'brake_balance', increment: 1.0, displayUnit: '%', source: 'engine_fixture_step', evidence: 'unconfirmed_fixture' },
  brake_pressure: { parameter: 'brake_pressure', increment: 1.0, displayUnit: '%', source: 'engine_fixture_step', evidence: 'unconfirmed_fixture' },
};

export type MenuCategory =
  | 'Tires'
  | 'Gearing'
  | 'Alignment'
  | 'Antiroll Bars'
  | 'Springs'
  | 'Damping'
  | 'Aero'
  | 'Brake'
  | 'Differential';

export type LabeledTuneValue = {
  key: string;
  category: MenuCategory;
  menuLabel: string;
  raw: number;
  stepped: number;
  increment: number | null;
  evidence: EvidenceStatus;
};

export type ParameterDelta = {
  key: string;
  menuLabel: string;
  from: number;
  to: number;
  delta: number;
  evidence: EvidenceStatus;
};

export type GearingStatus = {
  status: 'not_yet_calibrated';
  evidence: EvidenceStatus;
  message: string;
};

export type ProvisionalSolution = {
  path: 'provisional_fixture';
  evidence: EvidenceStatus;
  message: string;
  values: Record<string, LabeledTuneValue>;
  ordered: LabeledTuneValue[];
  notes: string[];
  styleApplied: StyleControls;
  gearing: GearingStatus;
};

export const GEARING_DEFERRED: GearingStatus = {
  status: 'not_yet_calibrated',
  evidence: 'unsupported',
  message: 'Gearing — not yet calibrated. The native gearing solver uses unsupported calibration constants and is not surfaced as a recommendation.',
};

const MENU_ORDER: { category: MenuCategory; key: string; menuLabel: string }[] = [
  { category: 'Tires', key: 'pressure_front', menuLabel: 'Front pressure' },
  { category: 'Tires', key: 'pressure_rear', menuLabel: 'Rear pressure' },
  { category: 'Alignment', key: 'camber_front', menuLabel: 'Front camber' },
  { category: 'Alignment', key: 'camber_rear', menuLabel: 'Rear camber' },
  { category: 'Alignment', key: 'toe_front', menuLabel: 'Front toe' },
  { category: 'Alignment', key: 'toe_rear', menuLabel: 'Rear toe' },
  { category: 'Alignment', key: 'caster', menuLabel: 'Caster' },
  { category: 'Antiroll Bars', key: 'arb_front', menuLabel: 'Front stiffness' },
  { category: 'Antiroll Bars', key: 'arb_rear', menuLabel: 'Rear stiffness' },
  { category: 'Springs', key: 'spring_front', menuLabel: 'Front spring rate' },
  { category: 'Springs', key: 'spring_rear', menuLabel: 'Rear spring rate' },
  { category: 'Springs', key: 'ride_front', menuLabel: 'Front ride height' },
  { category: 'Springs', key: 'ride_rear', menuLabel: 'Rear ride height' },
  { category: 'Damping', key: 'rebound_front', menuLabel: 'Front rebound' },
  { category: 'Damping', key: 'rebound_rear', menuLabel: 'Rear rebound' },
  { category: 'Damping', key: 'bump_front', menuLabel: 'Front bump' },
  { category: 'Damping', key: 'bump_rear', menuLabel: 'Rear bump' },
  { category: 'Brake', key: 'brake_balance', menuLabel: 'Balance' },
  { category: 'Brake', key: 'brake_pressure', menuLabel: 'Pressure' },
  { category: 'Differential', key: 'diff_accel', menuLabel: 'Acceleration' },
  { category: 'Differential', key: 'diff_decel', menuLabel: 'Deceleration' },
];

const FIXTURE_RANGE = {
  spring: [100, 1000],
  ride: [0, 20],
  damper: [1, 20],
  arb: [1, 20],
  camber: [-5, 5],
  toe: [-2, 2],
  caster: [1, 10],
  pressure: [1, 10],
  diff: [0, 100],
  brakeBalance: [0, 100],
  brakePressure: [0, 100],
} as const;

const G = 9.80665;
const ASSUMED_BRAKE_DECEL_G = 0.9; // UNVERIFIED heuristic
const ASSUMED_CG_HEIGHT_M = 1.1; // UNVERIFIED heuristic

const PRODUCTION_PARAMS: TuningParameter[] = [
  'tire_pressure', 'springs', 'ride_height', 'rebound_damping', 'bump_damping',
  'anti_roll_bars', 'camber', 'toe', 'caster', 'differential', 'brake_balance', 'brake_pressure',
];

function clamp(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x;
}

/** Match C++ std::round half-away-from-zero used by the engine fixture composer. */
function roundStep(x: number, step: number): number {
  if (!(step > 0) || !Number.isFinite(x)) return x;
  const scaled = x / step;
  const sign = scaled < 0 ? -1 : 1;
  return sign * Math.round(Math.abs(scaled)) * step;
}

function clampStyle(style: StyleControls): StyleControls {
  return {
    overallBalance: clamp(style.overallBalance, -1, 1),
    turnEntryBalance: clamp(style.turnEntryBalance, -1, 1),
    turnExitBalance: clamp(style.turnExitBalance, -1, 1),
    rideStiffness: clamp(style.rideStiffness, 0.5, 1.5),
    rollStiffness: clamp(style.rollStiffness, 0.5, 1.5),
  };
}

function validateInput(v: ProvisionalVehicleInput): string | null {
  if (!Number.isFinite(v.massKg) || v.massKg < 1 || v.massKg > 100000) return 'massKg out of range';
  if (!Number.isFinite(v.frontWeightFraction) || v.frontWeightFraction < 0.05 || v.frontWeightFraction > 0.95) return 'frontWeightFraction out of range';
  if (!Number.isFinite(v.wheelbaseM) || v.wheelbaseM < 0.1 || v.wheelbaseM > 20) return 'wheelbaseM out of range';
  if (!Number.isFinite(v.trackM) || v.trackM < 0.1 || v.trackM > 10) return 'trackM out of range';
  if (!Number.isFinite(v.tireDiameterM) || v.tireDiameterM < 0.05 || v.tireDiameterM > 5) return 'tireDiameterM out of range';
  if (!Number.isFinite(v.powerKw) || v.powerKw < 0 || v.powerKw > 100000) return 'powerKw out of range';
  if (!Number.isFinite(v.torqueNm) || v.torqueNm < 0 || v.torqueNm > 100000) return 'torqueNm out of range';
  if (v.drivetrain !== 'FWD' && v.drivetrain !== 'RWD' && v.drivetrain !== 'AWD') return 'drivetrain invalid';
  return null;
}

function labelValue(key: string, raw: number, category: MenuCategory, menuLabel: string): LabeledTuneValue {
  const inc = FIXTURE_INCREMENTS[key];
  const stepped = inc ? roundStep(raw, inc.increment) : raw;
  return {
    key,
    category,
    menuLabel,
    raw,
    stepped,
    increment: inc ? inc.increment : null,
    evidence: 'unconfirmed_fixture',
  };
}

/**
 * Returns true only when every production parameter for the game has a verified RANGE_REGISTRY entry.
 * Empty registry => always false. Do not treat fixture increments as verified.
 */
export function isVerifiedProductionPathOpen(gameId: GameId): boolean {
  return PRODUCTION_PARAMS.every(parameter => isProductionRangeVerified(gameId, parameter));
}

export function composeProvisional(
  vehicle: ProvisionalVehicleInput,
  styleInput: StyleControls = DEFAULT_STYLE_CONTROLS,
): { ok: true; solution: ProvisionalSolution } | { ok: false; error: string } {
  const inputError = validateInput(vehicle);
  if (inputError) return { ok: false, error: inputError };
  const style = clampStyle(styleInput);
  const notes: string[] = [
    'Path: provisional_fixture. Evidence: unconfirmed_fixture.',
    'Formulas match engine docs/DERIVATIONS.md unsupported heuristics; not verified game ranges.',
    `Style biases applied: overall=${style.overallBalance}, entry=${style.turnEntryBalance}, exit=${style.turnExitBalance}, ride=${style.rideStiffness}, roll=${style.rollStiffness}.`,
  ];

  const ff = vehicle.frontWeightFraction;
  const rf = 1 - ff;
  const hzF = 1.55;
  const hzR = 1.65;
  const wf = vehicle.massKg * G * ff / 2;
  const wr = vehicle.massKg * G * rf / 2;
  let wheelF = 4 * wf * hzF * hzF / 1000;
  let wheelR = 4 * wr * hzR * hzR / 1000;

  // overallBalance offsets the fixture corner-weight spring share; neutral keeps wheelF/(wheelF+wheelR).
  const baseShare = wheelF / (wheelF + wheelR);
  const springShare = clamp(baseShare + style.overallBalance * 0.15, 0.35, 0.65);
  const springTotal = (wheelF + wheelR) * style.rideStiffness;
  wheelF = springTotal * springShare;
  wheelR = springTotal * (1 - springShare);

  let springFront = wheelF * 1.05;
  let springRear = wheelR * 1.05;
  let rideFront = 8 - vehicle.massKg / 2000;
  let rideRear = rideFront + 0.2;

  // Damper rates follow the already ride-scaled wheel rates (do not multiply rideStiffness again).
  const cf = 2 * Math.sqrt(Math.max(1, wheelF * 1000 * wf / G)) * 0.18;
  const cr = 2 * Math.sqrt(Math.max(1, wheelR * 1000 * wr / G)) * 0.18;
  let bumpFront = cf * 0.35;
  let bumpRear = cr * 0.35;
  let reboundFront = cf * 0.65;
  let reboundRear = cr * 0.65;

  // Roll / entry / exit biases — transparent linear adjustments on fixture ARB/camber/diff.
  let frontBias = clamp(ff + 0.025 + style.overallBalance * 0.08 + style.turnEntryBalance * 0.05, 0.35, 0.7);
  let arbFront = 20 * frontBias * style.rollStiffness * (1 + style.turnEntryBalance * 0.12);
  let arbRear = 20 * (1 - frontBias) * style.rollStiffness * (1 + style.turnExitBalance * 0.12);

  let camberFront = clamp(-1 - 0.8 * (vehicle.trackM / 2) - style.turnEntryBalance * 0.2, -3, -0.5);
  let camberRear = clamp(-0.7 - 0.5 * (vehicle.trackM / 2) - style.turnExitBalance * 0.15, -2.5, -0.2);
  const toeFront = 0;
  const toeRear = 0.1;
  const caster = vehicle.drivetrain === 'FWD' ? 5.5 : 6.5;

  let pressureFront = clamp(2 + wf / (vehicle.trackM * 10000), 1.8, 2.4);
  let pressureRear = clamp(2 + wr / (vehicle.trackM * 10000), 1.8, 2.4);

  let diffAccel: number;
  let diffDecel: number;
  if (vehicle.drivetrain === 'FWD') { diffAccel = 35; diffDecel = 10; }
  else if (vehicle.drivetrain === 'RWD') { diffAccel = 60; diffDecel = 25; }
  else { diffAccel = 50; diffDecel = 20; }
  diffAccel = clamp(diffAccel + style.turnExitBalance * 10, 0, 100);
  diffDecel = clamp(diffDecel + style.turnEntryBalance * 5, 0, diffAccel);

  const transfer = vehicle.massKg * G * ASSUMED_BRAKE_DECEL_G * ASSUMED_CG_HEIGHT_M / vehicle.wheelbaseM;
  const frontBrake = (2 * wf + transfer) / (vehicle.massKg * G);
  let brakeBalance = clamp(frontBrake * 100, 45, 65);
  const brakePressure = 70;

  const applyLimit = (name: string, value: number, lo: number, hi: number): number => {
    const next = clamp(value, lo, hi);
    if (next !== value) notes.push(`${name} adjusted to fixture range limit [${lo}, ${hi}]`);
    return next;
  };

  springFront = applyLimit('spring_front', springFront, ...FIXTURE_RANGE.spring);
  springRear = applyLimit('spring_rear', springRear, ...FIXTURE_RANGE.spring);
  rideFront = applyLimit('ride_front', rideFront, ...FIXTURE_RANGE.ride);
  rideRear = applyLimit('ride_rear', rideRear, ...FIXTURE_RANGE.ride);
  bumpFront = applyLimit('bump_front', bumpFront, ...FIXTURE_RANGE.damper);
  bumpRear = applyLimit('bump_rear', bumpRear, ...FIXTURE_RANGE.damper);
  reboundFront = applyLimit('rebound_front', reboundFront, ...FIXTURE_RANGE.damper);
  reboundRear = applyLimit('rebound_rear', reboundRear, ...FIXTURE_RANGE.damper);
  arbFront = applyLimit('arb_front', arbFront, ...FIXTURE_RANGE.arb);
  arbRear = applyLimit('arb_rear', arbRear, ...FIXTURE_RANGE.arb);
  camberFront = applyLimit('camber_front', camberFront, ...FIXTURE_RANGE.camber);
  camberRear = applyLimit('camber_rear', camberRear, ...FIXTURE_RANGE.camber);
  pressureFront = applyLimit('pressure_front', pressureFront, ...FIXTURE_RANGE.pressure);
  pressureRear = applyLimit('pressure_rear', pressureRear, ...FIXTURE_RANGE.pressure);
  diffAccel = applyLimit('diff_accel', diffAccel, ...FIXTURE_RANGE.diff);
  diffDecel = applyLimit('diff_decel', diffDecel, ...FIXTURE_RANGE.diff);
  brakeBalance = applyLimit('brake_balance', brakeBalance, ...FIXTURE_RANGE.brakeBalance);

  const rawMap: Record<string, number> = {
    pressure_front: pressureFront,
    pressure_rear: pressureRear,
    spring_front: springFront,
    spring_rear: springRear,
    ride_front: rideFront,
    ride_rear: rideRear,
    bump_front: bumpFront,
    bump_rear: bumpRear,
    rebound_front: reboundFront,
    rebound_rear: reboundRear,
    arb_front: arbFront,
    arb_rear: arbRear,
    camber_front: camberFront,
    camber_rear: camberRear,
    toe_front: toeFront,
    toe_rear: toeRear,
    caster,
    diff_accel: diffAccel,
    diff_decel: diffDecel,
    brake_balance: brakeBalance,
    brake_pressure: brakePressure,
  };

  const values: Record<string, LabeledTuneValue> = {};
  const ordered: LabeledTuneValue[] = [];
  for (const item of MENU_ORDER) {
    const labeled = labelValue(item.key, rawMap[item.key], item.category, item.menuLabel);
    values[item.key] = labeled;
    ordered.push(labeled);
  }

  return {
    ok: true,
    solution: {
      path: 'provisional_fixture',
      evidence: 'unconfirmed_fixture',
      message: 'Provisional fixture composition. Not verified game data. Not a real-car setup.',
      values,
      ordered,
      notes,
      styleApplied: style,
      gearing: GEARING_DEFERRED,
    },
  };
}

export function diffProvisionalSolutions(
  before: ProvisionalSolution | null,
  after: ProvisionalSolution,
): ParameterDelta[] {
  if (!before) return [];
  const deltas: ParameterDelta[] = [];
  for (const item of after.ordered) {
    const prev = before.values[item.key];
    if (!prev) continue;
    const delta = Number((item.stepped - prev.stepped).toFixed(6));
    if (delta === 0) continue;
    deltas.push({
      key: item.key,
      menuLabel: item.menuLabel,
      from: prev.stepped,
      to: item.stepped,
      delta,
      evidence: 'unconfirmed_fixture',
    });
  }
  return deltas;
}

/** Forza tune-screen category order used by copy output. */
export const FORZA_MENU_CATEGORY_ORDER: MenuCategory[] = [
  'Tires', 'Gearing', 'Alignment', 'Antiroll Bars', 'Springs', 'Damping', 'Aero', 'Brake', 'Differential',
];

function formatLabeledLine(item: LabeledTuneValue): string {
  if (item.increment !== null && item.raw !== item.stepped) {
    return `${item.menuLabel}: ${item.stepped} (raw ${item.raw.toFixed(4)}, step ${item.increment}) · ${item.evidence}`;
  }
  if (item.increment !== null) {
    return `${item.menuLabel}: ${item.stepped} (step ${item.increment}) · ${item.evidence}`;
  }
  return `${item.menuLabel}: ${item.stepped} · ${item.evidence}`;
}

/** Game-menu-ordered copy block. Always includes evidence status. */
export function formatProvisionalCopy(
  solution: ProvisionalSolution,
  identity?: { manufacturer?: string; model?: string; game?: string; pi?: string },
): string {
  const lines: string[] = [
    'ATLAS-D.B.P provisional tune (unconfirmed_fixture)',
    'NOT verified game data. NOT a real-car recommendation.',
    identity?.manufacturer || identity?.model
      ? `Vehicle: ${[identity?.manufacturer, identity?.model].filter(Boolean).join(' ')}`
      : 'Vehicle: (user-entered)',
    identity?.game ? `Game: ${identity.game}` : null,
    identity?.pi ? `PI: ${identity.pi}` : null,
    `Evidence: ${solution.evidence}`,
    `Path: ${solution.path}`,
    '',
  ].filter((line): line is string => line !== null);

  const byCategory = new Map<MenuCategory, LabeledTuneValue[]>();
  for (const item of solution.ordered) {
    const list = byCategory.get(item.category) || [];
    list.push(item);
    byCategory.set(item.category, list);
  }

  for (const category of FORZA_MENU_CATEGORY_ORDER) {
    lines.push(`[${category}]`);
    if (category === 'Gearing') {
      lines.push(`${solution.gearing.message} · evidence: ${solution.gearing.evidence}`);
    } else if (category === 'Aero') {
      lines.push('Aero — not composed on this provisional path (adjustable-aero solvers stay unsupported). · evidence: unsupported');
    } else {
      for (const item of byCategory.get(category) || []) lines.push(formatLabeledLine(item));
    }
    lines.push('');
  }

  lines.push('Style controls applied:');
  const s = solution.styleApplied;
  lines.push(`  overallBalance=${s.overallBalance}, turnEntry=${s.turnEntryBalance}, turnExit=${s.turnExitBalance}, rideStiffness=${s.rideStiffness}, rollStiffness=${s.rollStiffness}`);
  return lines.join('\n');
}
