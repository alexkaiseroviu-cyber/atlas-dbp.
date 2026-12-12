import assert from 'node:assert/strict';
import {
  STYLE_PRESETS,
  buildChassisRigModel,
  calcModelSourceTag,
  computeBalanceFromSolution,
  stylePresetById,
} from './chassisTelemetryRig.ts';
import { composeProvisional, DEFAULT_STYLE_CONTROLS } from './provisionalComposer.ts';
import { buildTestDashPacket, parseForzaDashPacket, parseForzaDashPacketHex } from './forzaDashPacket.ts';
import { inspectImportedDashPacket, telemetryParserStatus } from './lapAnalysis.ts';

const vehicle = {
  massKg: 1400,
  frontWeightFraction: 0.52,
  wheelbaseM: 2.7,
  trackM: 1.6,
  tireDiameterM: 0.66,
  drivetrain: 'RWD' as const,
  powerKw: 300,
  torqueNm: 450,
};

const composed = composeProvisional(vehicle, DEFAULT_STYLE_CONTROLS);
assert.equal(composed.ok, true);
if (!composed.ok) throw new Error('expected provisional solution');

const balance = computeBalanceFromSolution(composed.solution);
assert.equal(balance.evidence, 'unconfirmed_fixture');
assert.ok(balance.markerPercent >= 0 && balance.markerPercent <= 100);
assert.match(balance.formulaNote, /Fixture heuristic/);

const stiff = composeProvisional(vehicle, stylePresetById('STIFF')!.style);
assert.equal(stiff.ok, true);
if (!stiff.ok) throw new Error('expected stiff solution');
const soft = composeProvisional(vehicle, stylePresetById('SOFT')!.style);
assert.equal(soft.ok, true);
if (!soft.ok) throw new Error('expected soft solution');
assert.notEqual(
  stiff.solution.values.arb_front.stepped,
  soft.solution.values.arb_front.stepped,
  'STIFF vs SOFT presets must change ARB rates via rollStiffness',
);

for (const preset of STYLE_PRESETS) {
  assert.ok(preset.style);
  assert.equal('lapDelta' in preset, false);
  assert.equal('piDelta' in preset, false);
}

const rig = buildChassisRigModel(
  {
    drivetrain: 'RWD',
    frontWeightPercent: 52,
    massLabel: '1400 kg',
    powerLabel: '300 kW',
    torqueLabel: '450 N·m',
  },
  composed.solution,
  false,
);
assert.equal(rig.source.kind, 'calc_model');
assert.equal(rig.source.evidence, 'unconfirmed_fixture');
assert.ok(rig.balance);
assert.ok(rig.corners);
assert.match(rig.gearingNote, /not yet calibrated/i);
assert.ok(rig.notes.some(note => /does not invent lap times/i.test(note)));
assert.ok(rig.notes.some(note => /UDP/i.test(note)));

const emptyRig = buildChassisRigModel(
  {
    drivetrain: 'Unknown',
    frontWeightPercent: null,
    massLabel: '—',
    powerLabel: '—',
    torqueLabel: '—',
  },
  null,
  false,
);
assert.equal(emptyRig.source.kind, 'user_entered');
assert.equal(emptyRig.balance, null);

assert.equal(calcModelSourceTag().label.includes('unconfirmed_fixture'), true);

const packet = buildTestDashPacket({ currentEngineRpm: 6543, tireTempFlC: 91 });
const parsed = parseForzaDashPacket(packet);
assert.equal(parsed.ok, true);
if (!parsed.ok) throw new Error('expected dash parse');
assert.equal(parsed.evidence, 'user_entered');
assert.equal(parsed.source, 'user_imported_bytes');
assert.equal(Math.round(parsed.fields.currentEngineRpm), 6543);
assert.equal(Math.round(parsed.fields.tireTempFlC), 91);

const short = parseForzaDashPacket(new Uint8Array(10));
assert.equal(short.ok, false);

const hex = Array.from(packet).map(b => b.toString(16).padStart(2, '0')).join('');
const fromHex = parseForzaDashPacketHex(hex);
assert.equal(fromHex.ok, true);

const status = telemetryParserStatus();
assert.equal(status.available, false);
assert.equal(status.integration, 'not-present');
assert.equal(status.offlineDashInspect, true);
assert.match(status.reason, /live telemetry parser/i);

const viaLap = inspectImportedDashPacket(packet);
assert.equal(viaLap.ok, true);

console.log('chassisTelemetryRig + forzaDashPacket tests passed');
