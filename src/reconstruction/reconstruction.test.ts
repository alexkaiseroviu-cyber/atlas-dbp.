import assert from 'node:assert/strict';
import { runLocalPreviewReconstruction } from './localReconstructor';
import { canCancel, cancelJob, createJob } from './jobs';
import type { CaptureSession } from '../domain/types';
import { assessFrameQuality } from '../capture/quality';

function sessionWithFrames(count: number): CaptureSession {
  const quality = assessFrameQuality({
    width: 1280,
    height: 720,
    sharpness: 0.7,
    meanLuminance: 0.5,
    overlapWithPrevious: 0.6,
  });
  return {
    id: 'session-test',
    name: 'Test Object',
    pathway: 'camera_photogrammetry',
    frames: Array.from({ length: count }, (_, index) => ({
      id: `frame-${index}`,
      uri: `fixture://frame-${index}`,
      width: 1280,
      height: 720,
      createdAt: Date.now(),
      quality,
      state: 'development_fixture' as const,
    })),
    coveragePercent: Math.min(100, count * 5),
    createdAt: Date.now(),
    updatedAt: Date.now(),
    targetOverlap: 0.6,
    notes: '',
  };
}

async function main() {
  const job = createJob('session-test');
  assert.equal(job.status, 'queued');
  assert.equal(canCancel(job.status), true);
  const cancelledJob = cancelJob(job);
  assert.equal(cancelledJob.status, 'cancelled');

  let lastStatus = '';
  let assetCount = 0;
  for await (const step of runLocalPreviewReconstruction(sessionWithFrames(5))) {
    lastStatus = step.job.status;
    if (step.asset) assetCount += 1;
  }
  assert.equal(lastStatus, 'completed');
  assert.equal(assetCount, 1);

  let failed = '';
  for await (const step of runLocalPreviewReconstruction(sessionWithFrames(1))) {
    failed = step.job.status;
  }
  assert.equal(failed, 'failed');

  let midCancelStatus = '';
  let assetEmitted = false;
  let cancelAfterFirst = false;
  for await (const step of runLocalPreviewReconstruction(
    sessionWithFrames(5),
    undefined,
    { isCancelled: () => cancelAfterFirst },
  )) {
    midCancelStatus = step.job.status;
    if (step.asset) assetEmitted = true;
    cancelAfterFirst = true;
  }
  assert.equal(midCancelStatus, 'cancelled');
  assert.equal(assetEmitted, false);

  console.log('reconstruction.test.ts passed');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
