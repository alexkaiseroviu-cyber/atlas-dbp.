import {
  fromKilograms, fromKilometersPerHour, fromKilowatts, fromMeters,
  fromNewtonMeters, toEngineVehicleInput, toKilograms, toKilowatts, toMeters, toNewtonMeters,
} from './units.ts';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}
function near(actual: number, expected: number, tolerance: number, label: string) {
  assert(Math.abs(actual - expected) <= tolerance, `${label}: expected ${expected}, got ${actual}`);
}
function rejects(fn: () => unknown, pattern: RegExp) {
  try { fn(); } catch (error) {
    assert(error instanceof Error && pattern.test(error.message), 'unexpected validation error');
    return;
  }
  throw new Error('expected validation to reject the input');
}

const metric = toEngineVehicleInput({
  mass: 1500, frontWeightPercent: 55, wheelbase: 2.7, track: 1.6,
  tireDiameter: 0.68, drivetrain: 'AWD', adjustableAero: true, power: 400, torque: 600,
}, 'Metric');
assert(metric.mass_kg === 1500 && metric.front_weight_fraction === 0.55, 'metric mass / weight split');
assert(metric.wheelbase_m === 2.7 && metric.track_m === 1.6 && metric.tire_diameter_m === 0.68, 'metric lengths');
assert(metric.drivetrain === 2 && metric.adjustable_aero === 1 && metric.power_kw === 400 && metric.torque_nm === 600, 'metric enums and powertrain');

const imperial = toEngineVehicleInput({
  mass: 3306.933932, frontWeightPercent: 55, wheelbase: 106.2992126,
  track: 62.992126, tireDiameter: 26.7716535, drivetrain: 'RWD',
  adjustableAero: false, power: 536.405, torque: 442.537,
}, 'Imperial');
near(imperial.mass_kg, 1500, 0.01, 'imperial mass conversion');
near(imperial.wheelbase_m, 2.7, 0.0001, 'imperial wheelbase conversion');
near(imperial.track_m, 1.6, 0.0001, 'imperial track conversion');
near(imperial.tire_diameter_m, 0.68, 0.0001, 'imperial tire diameter conversion');
assert(imperial.drivetrain === 1 && imperial.adjustable_aero === 0, 'imperial enum conversion');

near(fromKilograms(100, 'Imperial'), 220.4622622, 0.0001, 'kg to lb');
near(fromMeters(1, 'Imperial'), 39.37007874, 0.0001, 'm to in');
near(fromKilowatts(100, 'Imperial'), 134.102208, 0.001, 'kW to hp');
near(fromNewtonMeters(100, 'Imperial'), 73.7562149, 0.0001, 'N·m to lb-ft');
near(fromKilometersPerHour(100, 'Imperial'), 62.1371192, 0.0001, 'km/h to mph');
near(toKilograms(220.4622622, 'Imperial'), 100, 0.0001, 'lb to kg');
near(toMeters(39.37007874, 'Imperial'), 1, 0.0001, 'in to m');
near(toKilowatts(134.102208, 'Imperial'), 100, 0.001, 'hp to kW');
near(toNewtonMeters(73.7562149, 'Imperial'), 100, 0.0001, 'lb-ft to N·m');

const base = {
  mass: 1500, frontWeightPercent: 55, wheelbase: 2.7, track: 1.6,
  tireDiameter: 0.68, drivetrain: 'AWD' as const, adjustableAero: true, power: 400, torque: 600,
};
rejects(() => toEngineVehicleInput({ ...base, mass: Number.NaN }, 'Metric'), /finite/);
rejects(() => toEngineVehicleInput({ ...base, frontWeightPercent: 2 }, 'Metric'), /between/);
rejects(() => toEngineVehicleInput({ ...base, tireDiameter: 0.01 }, 'Metric'), /between/);
