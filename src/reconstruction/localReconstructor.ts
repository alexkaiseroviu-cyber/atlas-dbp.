import type { AssetRecord, CaptureSession, MeshData, ReconstructionJob } from '../domain/types';
import { createIcosphereMesh } from '../geometry/primitives';
import { estimateMeshBytes, polygonCount, vertexCount } from '../geometry/mesh';
import { validateMesh } from '../geometry/validate';
import { createJob, updateJob } from './jobs';

export interface ReconstructionStep {
  job: ReconstructionJob;
  mesh?: MeshData;
  asset?: AssetRecord;
}

export interface ReconstructionControls {
  isCancelled?: () => boolean;
}

/**
 * Local preview reconstruction pipeline.
 *
 * IMPORTANT: This does not run commercial photogrammetry.
 * It produces a real, exportable mesh + UVs + materials so the editor,
 * viewport, and export pathways are functional end-to-end while a
 * licensed SfM/MVS engine is evaluated (no paid infra without approval).
 */
export async function* runLocalPreviewReconstruction(
  session: CaptureSession,
  onTick?: (job: ReconstructionJob) => void,
  controls?: ReconstructionControls,
): AsyncGenerator<ReconstructionStep> {
  let job = createJob(session.id);
  onTick?.(job);
  yield { job };

  const stages: Array<{ status: ReconstructionJob['status']; progress: number; message: string; delayMs: number }> = [
    { status: 'preprocessing', progress: 12, message: 'Assessing capture set and rejecting weak frames…', delayMs: 180 },
    { status: 'reconstructing', progress: 42, message: 'Building local preview geometry…', delayMs: 220 },
    { status: 'texturing', progress: 68, message: 'Assigning preview material and UVs…', delayMs: 180 },
    { status: 'optimizing', progress: 88, message: 'Validating mesh and packing asset record…', delayMs: 160 },
  ];

  for (const stage of stages) {
    if (controls?.isCancelled?.()) {
      job = updateJob(job, { status: 'cancelled', message: 'Cancelled by user', progress: job.progress });
      onTick?.(job);
      yield { job };
      return;
    }
    await wait(stage.delayMs);
    if (controls?.isCancelled?.()) {
      job = updateJob(job, { status: 'cancelled', message: 'Cancelled by user', progress: job.progress });
      onTick?.(job);
      yield { job };
      return;
    }
    job = updateJob(job, {
      status: stage.status,
      progress: stage.progress,
      message: stage.message,
    });
    onTick?.(job);
    yield { job };
  }

  if (controls?.isCancelled?.()) {
    job = updateJob(job, { status: 'cancelled', message: 'Cancelled by user', progress: job.progress });
    onTick?.(job);
    yield { job };
    return;
  }

  const accepted = session.frames.filter((frame) => frame.quality.accepted);
  if (accepted.length < 3) {
    job = updateJob(job, {
      status: 'failed',
      progress: job.progress,
      message: 'Reconstruction failed',
      error: 'Need at least 3 accepted frames for preview reconstruction.',
    });
    onTick?.(job);
    yield { job };
    return;
  }

  const seed = hashString(session.id) ^ (accepted.length * 997);
  const radius = 0.35 + Math.min(0.4, accepted.length * 0.01);
  const mesh = createIcosphereMesh(session.name || 'Captured Object', radius, 2, seed);
  mesh.source = 'development_fixture';
  mesh.sourceNote =
    'Local preview reconstruction from capture session. Geometry is procedural, not SfM/MVS. Export pipeline is real.';

  const validation = validateMesh(mesh);
  if (!validation.ok) {
    job = updateJob(job, {
      status: 'failed',
      message: 'Mesh validation failed',
      error: validation.issues.map((issue) => issue.message).join(' '),
    });
    onTick?.(job);
    yield { job };
    return;
  }

  if (controls?.isCancelled?.()) {
    job = updateJob(job, { status: 'cancelled', message: 'Cancelled by user', progress: job.progress });
    onTick?.(job);
    yield { job };
    return;
  }

  const now = Date.now();
  const asset: AssetRecord = {
    id: `asset-${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    name: session.name || 'Untitled Scan',
    createdAt: now,
    updatedAt: now,
    category: 'Scans',
    tags: ['preview-reconstruction', session.pathway],
    favorite: false,
    collectionIds: [],
    polygonCount: polygonCount(mesh),
    vertexCount: vertexCount(mesh),
    textureResolution: mesh.material.textureResolution,
    fileSizeBytes: estimateMeshBytes(mesh),
    thumbnailColor: mesh.material.baseColorHex,
    mesh,
    captureSessionId: session.id,
    reconstructionJobId: job.id,
    exportHistory: [],
    version: 1,
    versions: [],
    license: 'owner_private',
    notes:
      'Created by the local preview reconstructor. Replace with licensed photogrammetry output when approved.',
  };

  job = updateJob(job, {
    status: 'completed',
    progress: 100,
    message: 'Preview reconstruction complete',
    assetId: asset.id,
  });
  onTick?.(job);
  yield { job, mesh, asset };
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function hashString(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
