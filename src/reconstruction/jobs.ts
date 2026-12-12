import type { ReconstructionJob, ReconstructionStatus } from '../domain/types';

export function createJob(sessionId: string, now = Date.now()): ReconstructionJob {
  return {
    id: `job-${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    sessionId,
    status: 'queued',
    progress: 0,
    message: 'Queued for local preview reconstruction',
    createdAt: now,
    updatedAt: now,
    isPreviewPipeline: true,
  };
}

export function updateJob(
  job: ReconstructionJob,
  patch: Partial<Pick<ReconstructionJob, 'status' | 'progress' | 'message' | 'error' | 'assetId'>>,
  now = Date.now(),
): ReconstructionJob {
  const progress = patch.progress === undefined ? job.progress : clampProgress(patch.progress);
  return {
    ...job,
    ...patch,
    progress,
    updatedAt: now,
  };
}

export function canCancel(status: ReconstructionStatus): boolean {
  return status === 'queued' || status === 'preprocessing' || status === 'reconstructing' || status === 'texturing';
}

export function cancelJob(job: ReconstructionJob, now = Date.now()): ReconstructionJob {
  if (!canCancel(job.status)) {
    throw new Error(`Cannot cancel job in status "${job.status}".`);
  }
  return updateJob(job, { status: 'cancelled', message: 'Cancelled by user', progress: job.progress }, now);
}

function clampProgress(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}
