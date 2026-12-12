import assert from 'node:assert/strict';
import {
  mapUiDisciplineToEngine,
  validateEngineDisciplineId,
  mapRecommendResult,
  buildBaselinePayload,
  compareIntelligenceParameters,
  buildIntelligenceSnapshot,
  engineValuesFromSnapshot,
  evidenceLabel,
  availabilityLabel,
  confidenceLabel,
  ENGINE_DISCIPLINES,
  UI_DISCIPLINE_TO_ENGINE,
  type IntelligenceView,
  type RecommendResult,
} from './tuningIntelligence.ts';

const HORIZON = [
  'Circuit / Road Course', 'Street / Road Sport', 'Hillclimb / Touge', 'Oval / Speedway',
  'Drag', 'Drift', 'Rally Stage', 'Rallycross', 'Cross-Country / Off-Road Racing',
];
const MOTORSPORT = [
  'Circuit · Grip Race', 'Circuit · Time Attack / Qualifying', 'Circuit · Endurance / Race Pace',
  'Oval / Speedway · Sprint', 'Oval / Speedway · Endurance',
  'Drift · Drift Zone / Score', 'Drift · Drift Meetup',
];

for (const label of [...HORIZON, ...MOTORSPORT]) {
  const mapped = mapUiDisciplineToEngine(label);
  assert.equal(mapped.ok, true, `expected mapping for ${label}`);
  if (mapped.ok) {
    assert.equal(mapped.uiLabel, label);
    assert.ok(mapped.engineId >= 0 && mapped.engineId <= 8);
    assert.equal(UI_DISCIPLINE_TO_ENGINE[label], mapped.engineId);
  }
}

assert.equal(mapUiDisciplineToEngine('Drag').ok && (mapUiDisciplineToEngine('Drag') as any).engineId, 3);
assert.equal(mapUiDisciplineToEngine('').ok, false);
assert.equal(mapUiDisciplineToEngine('   ').ok, false);
assert.equal(mapUiDisciplineToEngine(null).ok, false);
assert.equal(mapUiDisciplineToEngine(undefined).ok, false);
assert.equal(mapUiDisciplineToEngine('Unknown Future Mode').ok, false);
assert.match((mapUiDisciplineToEngine('bogus') as { error: string }).error, /Unsupported/);

assert.equal(validateEngineDisciplineId(1).ok, true);
assert.equal(validateEngineDisciplineId(9).ok, false);
assert.equal(validateEngineDisciplineId(-1).ok, false);
assert.equal(validateEngineDisciplineId(1.5).ok, false);
assert.equal(validateEngineDisciplineId('1').ok, false);
assert.equal(validateEngineDisciplineId(null).ok, false);
assert.equal(ENGINE_DISCIPLINES.length, 9);

const baseline = buildBaselinePayload({ spring_front: 120, spring_rear: 130 });
assert.equal(baseline.values.length, 21);
assert.equal(baseline.hasValue[0], 1);
assert.equal(baseline.hasValue[1], 1);
assert.equal(baseline.hasValue[2], 0);

const unavailable = mapRecommendResult({ success: false, error: 'Native engine module is unavailable. Use an ATLAS development build, not Expo Go.' });
assert.equal(unavailable.ok, false);
assert.equal(unavailable.status, 'error');
assert.equal(unavailable.classification, 'native_error');
assert.match(unavailable.error || '', /unavailable/i);

assert.equal(mapRecommendResult(null).ok, false);
assert.equal(mapRecommendResult(undefined).ok, false);
assert.equal(mapRecommendResult({ success: true } as RecommendResult).ok, false); // missing status
assert.equal(mapRecommendResult({ success: true, status: 99 }).ok, false); // unknown status
assert.equal(mapRecommendResult({ success: true, status: 3 }).ok, false); // success+error disagree
assert.equal(mapRecommendResult({ success: false, status: 0 }).ok, false); // failure+success disagree

const partial = mapRecommendResult({
  success: true,
  status: 1,
  rangesVerified: false,
  physicalAnalysisComplete: true,
  summary: 'Physical tuning analysis complete.',
  warnings: ['Verified game slider ranges are not available'],
  parameters: [
    {
      parameterId: 2,
      currentValue: 100,
      proposedValue: 40000,
      hasCurrent: 1,
      hasProposed: 1,
      evidence: 4,
      confidence: 2,
      availability: 1,
      unit: 'N/m',
      explanation: 'Front spring rate',
      expectedEffect: 'Stiffer front',
      warning: 'Not a verified game unit',
    },
    {
      parameterId: 4,
      currentValue: 0,
      proposedValue: 0,
      hasCurrent: 0,
      hasProposed: 0,
      evidence: 0,
      confidence: 0,
      availability: 2,
      unit: '',
      explanation: 'Ride height gated',
      expectedEffect: '',
      warning: 'Missing verified ranges',
    },
  ],
});
assert.equal(partial.ok, true);
assert.equal(partial.status, 'partial');
assert.equal(partial.classification, 'physical_analysis_only');
assert.match(partial.classificationReason, /physical SI findings/i);
assert.equal(partial.parameters.length, 2);
assert.equal(partial.parameters[0].id, 'spring_front');
assert.equal(partial.parameters[0].evidence, 'unverified');
assert.equal(partial.parameters[0].availability, 'physical_only');
assert.equal(partial.parameters[1].availability, 'evidence_insufficient');
assert.match(partial.parameters[0].assumptions, /Physical SI/);
assert.match(partial.parameters[1].missingEvidence, /missing/i);
const deltas = compareIntelligenceParameters(partial);
assert.equal(deltas.length, 1);
assert.equal(deltas[0].id, 'spring_front');

const malformedEvidence = mapRecommendResult({
  success: true,
  status: 1,
  physicalAnalysisComplete: true,
  parameters: [{
    parameterId: 2, currentValue: 1, proposedValue: 2, hasCurrent: 1, hasProposed: 1,
    evidence: 99, confidence: 2, availability: 1, unit: 'N/m', explanation: '', expectedEffect: '', warning: '',
  }],
});
assert.equal(malformedEvidence.ok, false);
assert.equal(malformedEvidence.classification, 'native_error');

const nonFinite = mapRecommendResult({
  success: true,
  status: 1,
  physicalAnalysisComplete: true,
  parameters: [{
    parameterId: 2, currentValue: Number.NaN, proposedValue: 2, hasCurrent: 1, hasProposed: 1,
    evidence: 4, confidence: 2, availability: 1, unit: 'N/m', explanation: '', expectedEffect: '', warning: '',
  }],
});
assert.equal(nonFinite.ok, false);

const unavailableStatus = mapRecommendResult({
  success: false,
  status: 2,
  rangesVerified: false,
  physicalAnalysisComplete: false,
  summary: 'Insufficient evidence',
  rejectionReason: 'no ranges',
  parameters: [],
  error: 'Insufficient evidence',
});
assert.equal(unavailableStatus.ok, false);
assert.equal(unavailableStatus.status, 'unavailable');
assert.equal(unavailableStatus.classification, 'evidence_insufficient');

// Bridge contract: success must agree with status (legacy success:true + unavailable is a native_error).
const legacyUnavailable = mapRecommendResult({
  success: true,
  status: 2,
  rangesVerified: false,
  physicalAnalysisComplete: false,
  summary: 'Insufficient evidence',
  parameters: [],
});
assert.equal(legacyUnavailable.ok, false);
assert.equal(legacyUnavailable.classification, 'native_error');

const partialWithoutFindings = mapRecommendResult({
  success: true,
  status: 1,
  rangesVerified: false,
  physicalAnalysisComplete: true,
  summary: 'Partial without physical findings',
  parameters: [{
    parameterId: 4, currentValue: 0, proposedValue: 0, hasCurrent: 0, hasProposed: 0,
    evidence: 0, confidence: 0, availability: 2, unit: '', explanation: 'gated', expectedEffect: '', warning: '',
  }],
});
assert.equal(partialWithoutFindings.ok, false);
assert.equal(partialWithoutFindings.classification, 'evidence_insufficient');
assert.match(partialWithoutFindings.classificationReason, /without valid physical/i);

const duplicateIds = mapRecommendResult({
  success: true,
  status: 1,
  physicalAnalysisComplete: true,
  parameters: [
    { parameterId: 2, currentValue: 1, proposedValue: 2, hasCurrent: 1, hasProposed: 1, evidence: 4, confidence: 2, availability: 1, unit: 'N/m', explanation: '', expectedEffect: '', warning: '' },
    { parameterId: 2, currentValue: 1, proposedValue: 3, hasCurrent: 1, hasProposed: 1, evidence: 4, confidence: 2, availability: 1, unit: 'N/m', explanation: '', expectedEffect: '', warning: '' },
  ],
});
assert.equal(duplicateIds.ok, false);
assert.match(duplicateIds.error || '', /Duplicate parameterId/);

const proposedWhileGated = mapRecommendResult({
  success: true,
  status: 1,
  physicalAnalysisComplete: true,
  parameters: [{
    parameterId: 4, currentValue: 0, proposedValue: 12, hasCurrent: 0, hasProposed: 1,
    evidence: 0, confidence: 0, availability: 2, unit: 'mm', explanation: '', expectedEffect: '', warning: '',
  }],
});
assert.equal(proposedWhileGated.ok, false);

const coercedBool = mapRecommendResult({
  success: true,
  status: 1,
  rangesVerified: 'yes' as unknown as boolean,
  physicalAnalysisComplete: true,
  parameters: [],
  summary: 'bad bool',
});
assert.equal(coercedBool.ok, false);

const fixtureOnly = mapRecommendResult({
  success: true,
  status: 1,
  rangesVerified: false,
  physicalAnalysisComplete: false,
  summary: 'Fixture path',
  parameters: [{
    parameterId: 0, currentValue: 0, proposedValue: 0, hasCurrent: 0, hasProposed: 0,
    evidence: 1, confidence: 1, availability: 2, unit: 'psi', explanation: 'fixture', expectedEffect: '', warning: 'unconfirmed',
  }],
});
assert.equal(fixtureOnly.ok, false);
assert.equal(fixtureOnly.classification, 'fixture_only');

assert.equal(evidenceLabel(2), 'verified');
assert.equal(evidenceLabel(99), null);
assert.equal(availabilityLabel(5), 'not_applicable');
assert.equal(availabilityLabel(99), null);
assert.equal(confidenceLabel(3), 'high');
assert.equal(confidenceLabel(-1), null);

const snapshot = buildIntelligenceSnapshot({
  game: 'Forza Horizon 5',
  vehicleId: 'v1',
  buildId: 'b1',
  disciplineLabel: 'Circuit / Road Course',
  engineDisciplineId: 1,
  view: partial,
  assumptions: { cg_height_m: 0.52, require_verified_sliders: true },
  calculatedAt: 1_700_000_000_000,
  engineVersion: '0.8.0-tuning-intelligence-abi3',
  abiVersion: 3,
});
assert.equal(snapshot.schemaVersion, 1);
assert.equal(snapshot.classification, 'physical_analysis_only');
assert.match(snapshot.classificationReason || '', /physical SI findings/i);
assert.equal(snapshot.parameters.length, 2);
assert.equal(snapshot.parameters[0].evidence, 'unverified');
const values = engineValuesFromSnapshot(snapshot);
assert.equal(values.spring_front, 40000);
assert.equal(values.ride_front, undefined);

const roundTrip: IntelligenceView = partial;
assert.equal(roundTrip.classification, 'physical_analysis_only');

console.log('tuningIntelligence.test.ts: ok');
