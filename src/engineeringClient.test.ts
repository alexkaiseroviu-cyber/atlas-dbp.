import assert from 'node:assert/strict';
import { compareModelObservation } from './lapAnalysis.ts';

const missing = await compareModelObservation(8, 4);
assert.equal(missing.available, false);
if (!missing.available) {
  assert.equal('error' in missing, false);
  assert.notEqual(missing.reason, '');
}
const invalid = await compareModelObservation(Number.NaN, 1);
assert.equal(invalid.available, false);
console.log('engineeringClient.test: passed');
