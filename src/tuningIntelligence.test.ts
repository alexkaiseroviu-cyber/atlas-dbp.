import assert from 'node:assert/strict';
import {
  mapUiDisciplineToEngine,
  mapRecommendResult,
  buildBaselinePayload,
  compareIntelligenceParameters,
  evidenceLabel,
  availabilityLabel,
  ENGINE_DISCIPLINES,
} from './tuningIntelligence.ts';

assert.equal(mapUiDisciplineToEngine('Drag'), 3);
assert.equal(mapUiDisciplineToEngine('Drift · Drift Zone / Score'), 4);
assert.equal(mapUiDisciplineToEngine('Circuit / Road Course'), 1);
assert.equal(mapUiDisciplineToEngine('Street / Road Sport'), 2);
assert.equal(mapUiDisciplineToEngine('Rally Stage'), 7);
assert.equal(mapUiDisciplineToEngine('Cross-Country / Off-Road Racing'), 6);
assert.equal(ENGINE_DISCIPLINES.length, 9);

const baseline = buildBaselinePayload({ spring_front: 120, spring_rear: 130 });
assert.equal(baseline.values.length, 21);
assert.equal(baseline.hasValue[0], 1);
assert.equal(baseline.hasValue[1], 1);
assert.equal(baseline.hasValue[2], 0);

const unavailable = mapRecommendResult({ success: false, error: 'Native engine module is unavailable. Use an ATLAS development build, not Expo Go.' });
assert.equal(unavailable.status, 'error');
assert.match(unavailable.error || '', /unavailable/i);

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
assert.equal(partial.status, 'partial');
assert.equal(partial.parameters.length, 2);
assert.equal(partial.parameters[0].id, 'spring_front');
assert.equal(partial.parameters[0].evidence, 'unverified');
assert.equal(partial.parameters[0].availability, 'physical_only');
assert.equal(partial.parameters[1].availability, 'evidence_insufficient');
const deltas = compareIntelligenceParameters(partial);
assert.equal(deltas.length, 1);
assert.equal(deltas[0].id, 'spring_front');
assert.equal(deltas[0].from, 100);
assert.equal(deltas[0].to, 40000);

assert.equal(evidenceLabel(2), 'verified');
assert.equal(availabilityLabel(5), 'not_applicable');

console.log('tuningIntelligence.test.ts: ok');
