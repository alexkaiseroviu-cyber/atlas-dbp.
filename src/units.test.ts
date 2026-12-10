import assert from 'node:assert/strict';
import test from 'node:test';
import {
  fromKilograms, fromKilometersPerHour, fromKilowatts, fromMeters,
  fromNewtonMeters, toEngineVehicleInput,
} from './units.ts';

test('metric physical inputs map directly to ABI SI fields', () => {
  const result = toEngineVehicleInput({
    mass: 1500, frontWeightPercent: 55, wheelbase: 2.7, track: 1.6,
    tireDiameter: 0.68, drivetrain: 'AWD', adjustableAero: true,
    power: 400, torque: 600,
  }, 'Metric');
  assert.deepEqual(result, {
    mass_kg: 1500, front_weight_fraction: 0.55, wheelbase_m: 2.7,
    track_m: 1.6, tire_diameter_m: 0.68, drivetrain: 2,
    adjustable_aero: 1, power_kw: 400, torque_nm: 600,
  });
});

test('imperial physical inputs convert to the same SI boundary', () => {
  const result = toEngineVehicleInput({
    mass: 3306.933932, frontWeightPercent: 55, wheelbase: 106.2992126,
    track: 62.992126, tireDiameter: 26.7716535, drivetrain: 'RWD',
    adjustableAero: false, power: 536.405, torque: 442.537,
  }, 'Imperial');
  assert.ok(Math.abs(result.mass_kg - 1500) < 0.01);
  assert.ok(Math.abs(result.wheelbase_m - 2.7) < 0.0001);
  assert.ok(Math.abs(result.track_m - 1.6) < 0.0001);
  assert.ok(Math.abs(result.tire_diameter_m - 0.68) < 0.0001);
  assert.equal(result.drivetrain, 1);
  assert.equal(result.adjustable_aero, 0);
});

test('display conversions use explicit physical-unit factors', () => {
  assert.ok(Math.abs(fromKilograms(100, 'Imperial') - 220.4622622) < 0.0001);
  assert.ok(Math.abs(fromMeters(1, 'Imperial') - 39.37007874) < 0.0001);
  assert.ok(Math.abs(fromKilowatts(100, 'Imperial') - 134.102208) < 0.001);
  assert.ok(Math.abs(fromNewtonMeters(100, 'Imperial') - 73.7562149) < 0.0001);
  assert.ok(Math.abs(fromKilometersPerHour(100, 'Imperial') - 62.1371192) < 0.0001);
});

test('ABI range validation rejects invalid or non-finite physical inputs', () => {
  const base = {
    mass: 1500, frontWeightPercent: 55, wheelbase: 2.7, track: 1.6,
    tireDiameter: 0.68, drivetrain: 'AWD' as const, adjustableAero: true,
    power: 400, torque: 600,
  };
  assert.throws(() => toEngineVehicleInput({ ...base, mass: Number.NaN }, 'Metric'), /finite/);
  assert.throws(() => toEngineVehicleInput({ ...base, frontWeightPercent: 2 }, 'Metric'), /between/);
  assert.throws(() => toEngineVehicleInput({ ...base, tireDiameter: 0.01 }, 'Metric'), /between/);
});
