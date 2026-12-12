import assert from 'node:assert/strict';
import {
  composeProvisional,
  DEFAULT_STYLE_CONTROLS,
  diffProvisionalSolutions,
  formatProvisionalCopy,
  FORZA_MENU_CATEGORY_ORDER,
  GEARING_DEFERRED,
  isVerifiedProductionPathOpen,
  type ProvisionalSolution,
} from './provisionalComposer.ts';
import { RANGE_REGISTRY } from './tuningRanges.ts';

const vehicle = {
  massKg: 1450,
  frontWeightFraction: 0.52,
  wheelbaseM: 2.7,
  trackM: 1.6,
  tireDiameterM: 0.66,
  drivetrain: 'RWD' as const,
  powerKw: 320,
  torqueNm: 450,
};

assert.equal(RANGE_REGISTRY.length, 0, 'RANGE_REGISTRY must stay empty of unverified fixtures');
assert.equal(isVerifiedProductionPathOpen('FH5'), false, 'verified path stays gated with empty registry');
assert.equal(isVerifiedProductionPathOpen('FH6'), false);
assert.equal(isVerifiedProductionPathOpen('FM2023'), false);

function requireSolution(result: ReturnType<typeof composeProvisional>): ProvisionalSolution {
  if (!result.ok) {
    assert.fail(result.error);
  }
  return result.solution;
}

const baselineSolution = requireSolution(composeProvisional(vehicle, DEFAULT_STYLE_CONTROLS));
assert.equal(baselineSolution.evidence, 'unconfirmed_fixture');
assert.equal(baselineSolution.path, 'provisional_fixture');
assert.ok(baselineSolution.ordered.length > 0);
for (const item of baselineSolution.ordered) {
  assert.equal(item.evidence, 'unconfirmed_fixture', `${item.key} must be labeled`);
  assert.ok(Number.isFinite(item.stepped), `${item.key} stepped must be finite`);
}
assert.equal(baselineSolution.gearing.status, GEARING_DEFERRED.status);
assert.match(baselineSolution.gearing.message, /not yet calibrated/i);
// Neutral style must keep corner-weight spring share (front-biased car => front spring >= rear).
assert.ok(baselineSolution.values.spring_front.stepped >= baselineSolution.values.spring_rear.stepped);
// Negative half-steps must round away from zero like std::round (camber uses 0.1 steps).
// track 1.375 => raw camber_front = -1.55; std::round => -1.6 (JS Math.round would give -1.5).
const negativeCamber = requireSolution(composeProvisional({ ...vehicle, trackM: 1.375 }, DEFAULT_STYLE_CONTROLS));
assert.equal(negativeCamber.values.camber_front.stepped, -1.6);

const stifferSolution = requireSolution(composeProvisional(vehicle, {
  ...DEFAULT_STYLE_CONTROLS,
  rideStiffness: 1.3,
  overallBalance: 0.4,
}));
const deltas = diffProvisionalSolutions(baselineSolution, stifferSolution);
assert.ok(deltas.length > 0, 'style change must surface parameter deltas');
for (const delta of deltas) {
  assert.equal(delta.evidence, 'unconfirmed_fixture');
  assert.notEqual(delta.delta, 0);
}

const copy = formatProvisionalCopy(stifferSolution, {
  manufacturer: 'Porsche',
  model: '911',
  game: 'Forza Horizon 5',
  pi: 'S1 900',
});
assert.match(copy, /unconfirmed_fixture/);
assert.match(copy, /Gearing — not yet calibrated/);
assert.match(copy, /NOT verified game data/);
const categoryHeaders = [...copy.matchAll(/^\[([^\]]+)\]$/gm)].map(match => match[1]);
assert.deepEqual(categoryHeaders, [...FORZA_MENU_CATEGORY_ORDER]);
assert.ok(categoryHeaders.indexOf('Gearing') === categoryHeaders.indexOf('Tires') + 1);
assert.ok(categoryHeaders.indexOf('Aero') === categoryHeaders.indexOf('Damping') + 1);
assert.ok(categoryHeaders.indexOf('Brake') === categoryHeaders.indexOf('Aero') + 1);

const bad = composeProvisional({ ...vehicle, massKg: -1 });
assert.equal(bad.ok, false);

console.log('provisionalComposer tests passed');
