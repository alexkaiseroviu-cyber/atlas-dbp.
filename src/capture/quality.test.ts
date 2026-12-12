import assert from 'node:assert/strict';
import { assessFrameQuality, estimateCoverage, nextCaptureGuidance } from './quality';

const good = assessFrameQuality({
  width: 1920,
  height: 1080,
  sharpness: 0.8,
  meanLuminance: 0.48,
  overlapWithPrevious: 0.62,
});
assert.equal(good.accepted, true);
assert.equal(good.issues.length, 0);

const blurry = assessFrameQuality({
  width: 1920,
  height: 1080,
  sharpness: 0.1,
  meanLuminance: 0.5,
  overlapWithPrevious: 0.6,
});
assert.equal(blurry.accepted, false);
assert.ok(blurry.issues.some((issue) => /blurry/i.test(issue)));

const dark = assessFrameQuality({
  width: 800,
  height: 600,
  sharpness: 0.7,
  meanLuminance: 0.05,
  overlapWithPrevious: 0.55,
});
assert.equal(dark.accepted, false);

assert.equal(estimateCoverage(0), 0);
assert.equal(estimateCoverage(12, 24), 50);
assert.equal(estimateCoverage(30, 24), 100);

assert.match(nextCaptureGuidance(0, 0), /first frame/i);
assert.match(nextCaptureGuidance(20, 100), /Coverage target/i);

console.log('quality.test.ts passed');
