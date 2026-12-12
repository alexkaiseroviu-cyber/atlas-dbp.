/** Physical-unit boundary for ATLAS-D.B.P.
 *
 * All values crossing into the C ABI are SI: kg, m, kW, N·m, and a
 * front-weight fraction in [0, 1]. Forza tuning-slider units are deliberately
 * not converted here; their game-specific scales remain evidence-gated.
 */
export type UnitSystem = 'Metric' | 'Imperial';
export type Drivetrain = 'FWD' | 'RWD' | 'AWD';

export interface VehiclePhysicalInput {
  mass: number;
  frontWeightPercent: number;
  wheelbase: number;
  track: number;
  tireDiameter: number;
  drivetrain: Drivetrain;
  adjustableAero: boolean;
  power: number;
  torque: number;
}

export interface EngineVehicleInput {
  mass_kg: number;
  front_weight_fraction: number;
  wheelbase_m: number;
  track_m: number;
  tire_diameter_m: number;
  drivetrain: 0 | 1 | 2;
  adjustable_aero: 0 | 1;
  power_kw: number;
  torque_nm: number;
}

const LB_PER_KG = 2.2046226218487757;
const M_PER_IN = 0.0254;
const KW_PER_HP = 0.7456998715822702;
const NM_PER_LB_FT = 1.3558179483314004;

function finite(name: string, value: number): void {
  if (!Number.isFinite(value)) throw new RangeError(`${name} must be a finite number`);
}

function bounded(name: string, value: number, min: number, max: number): void {
  finite(name, value);
  if (value < min || value > max) throw new RangeError(`${name} must be between ${min} and ${max}`);
}

export function toEngineVehicleInput(input: VehiclePhysicalInput, units: UnitSystem): EngineVehicleInput {
  const imperial = units === 'Imperial';
  const mass_kg = imperial ? input.mass / LB_PER_KG : input.mass;
  const wheelbase_m = imperial ? input.wheelbase * M_PER_IN : input.wheelbase;
  const track_m = imperial ? input.track * M_PER_IN : input.track;
  const tire_diameter_m = imperial ? input.tireDiameter * M_PER_IN : input.tireDiameter;
  const power_kw = imperial ? input.power * KW_PER_HP : input.power;
  const torque_nm = imperial ? input.torque * NM_PER_LB_FT : input.torque;
  const front_weight_fraction = input.frontWeightPercent / 100;

  bounded('mass_kg', mass_kg, 1, 100000);
  bounded('front_weight_fraction', front_weight_fraction, 0.05, 0.95);
  bounded('wheelbase_m', wheelbase_m, 0.1, 20);
  bounded('track_m', track_m, 0.1, 10);
  bounded('tire_diameter_m', tire_diameter_m, 0.05, 5);
  bounded('power_kw', power_kw, 0, 100000);
  bounded('torque_nm', torque_nm, 0, 100000);

  const drivetrain: EngineVehicleInput['drivetrain'] =
    input.drivetrain === 'FWD' ? 0 : input.drivetrain === 'RWD' ? 1 : 2;

  return {
    mass_kg,
    front_weight_fraction,
    wheelbase_m,
    track_m,
    tire_diameter_m,
    drivetrain,
    adjustable_aero: input.adjustableAero ? 1 : 0,
    power_kw,
    torque_nm,
  };
}

export function fromKilograms(value: number, units: UnitSystem): number {
  finite('mass', value);
  return units === 'Imperial' ? value * LB_PER_KG : value;
}
export function toKilograms(value: number, units: UnitSystem): number {
  finite('mass', value);
  return units === 'Imperial' ? value / LB_PER_KG : value;
}
export function fromMeters(value: number, units: UnitSystem): number {
  finite('length', value);
  return units === 'Imperial' ? value / M_PER_IN : value;
}
export function toMeters(value: number, units: UnitSystem): number {
  finite('length', value);
  return units === 'Imperial' ? value * M_PER_IN : value;
}
export function fromKilowatts(value: number, units: UnitSystem): number {
  finite('power', value);
  return units === 'Imperial' ? value / KW_PER_HP : value;
}
export function toKilowatts(value: number, units: UnitSystem): number {
  finite('power', value);
  return units === 'Imperial' ? value * KW_PER_HP : value;
}
export function fromNewtonMeters(value: number, units: UnitSystem): number {
  finite('torque', value);
  return units === 'Imperial' ? value / NM_PER_LB_FT : value;
}
export function toNewtonMeters(value: number, units: UnitSystem): number {
  finite('torque', value);
  return units === 'Imperial' ? value * NM_PER_LB_FT : value;
}
export function fromKilometersPerHour(value: number, units: UnitSystem): number {
  finite('speed', value);
  return units === 'Imperial' ? value / 1.609344 : value;
}

export function unitLabels(units: UnitSystem) {
  return units === 'Imperial'
    ? { mass: 'lb', length: 'in', power: 'hp', torque: 'lb-ft', speed: 'mph' }
    : { mass: 'kg', length: 'm', power: 'kW', torque: 'N·m', speed: 'km/h' };
}
