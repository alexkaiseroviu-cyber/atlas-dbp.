import assert from 'node:assert/strict';
import { assessFrameQuality, estimateCoverage, nextCaptureGuidance } from './quality';

const goodPixels = assessFrameQuality({
  width: 1920,
  height: 1080,
  sharpness: 0.8,
  meanLuminance: 0.48,
  histogramSimilarity: 0.62,
  metricsFromPixels: true,
});
assert.equal(goodPixels.accepted, true);

const portraitOk = assessFrameQuality({
  width: 480,
  height: 640,
  metricsFromPixels: false,
});
assert.equal(portraitOk.accepted, true, 'portrait 480×640 should pass resolution gate');

const blurry = assessFrameQuality({
  width: 1920,
  height: 1080,
  sharpness: 0.1,
  meanLuminance: 0.5,
  histogramSimilarity: 0.6,
  metricsFromPixels: true,
});
assert.equal(blurry.accepted, false);
assert.ok(blurry.issues.some((issue) => /blurry/i.test(issue)));

const provisionalLive = assessFrameQuality({
  width: 1280,
  height: 720,
  metricsFromPixels: false,
});
assert.equal(provisionalLive.accepted, true);
assert.ok(provisionalLive.issues.some((issue) => /not measured from pixels/i.test(issue)));

const firstFramePixels = assessFrameQuality({
  width: 1280,
  height: 720,
  sharpness: 0.8,
  meanLuminance: 0.5,
  metricsFromPixels: true,
});
assert.equal(firstFramePixels.accepted, true, 'first frame without similarity measurement should not be rejected');
assert.equal(firstFramePixels.overlapHint, null, 'first frame must not invent a histogram similarity value');

const lowSimilarity = assessFrameQuality({
  width: 1280,
  height: 720,
  sharpness: 0.8,
  meanLuminance: 0.5,
  histogramSimilarity: 0.1,
  metricsFromPixels: true,
});
assert.equal(
  lowSimilarity.accepted,
  true,
  'low histogram similarity must not reject — it is not spatial overlap',
);

const nearDuplicate = assessFrameQuality({
  width: 1280,
  height: 720,
  sharpness: 0.8,
  meanLuminance: 0.5,
  histogramSimilarity: 0.97,
  metricsFromPixels: true,
});
assert.equal(nearDuplicate.accepted, false);
assert.ok(nearDuplicate.issues.some((issue) => /identical|similarity/i.test(issue)));

assert.equal(estimateCoverage(0), 0);
assert.equal(estimateCoverage(12, 24), 50);
assert.equal(estimateCoverage(30, 24), 100);

assert.match(nextCaptureGuidance(0, 0), /first frame/i);
assert.match(nextCaptureGuidance(20, 100), /Coverage target/i);

console.log('quality.test.ts passed');
