import type { CaptureFrameQuality } from '../domain/types';

export interface FrameQualityInput {
  /** 0–1 luminance mean if known; omit when unavailable. */
  meanLuminance?: number;
  /** 0–1 estimated sharpness / edge energy. */
  sharpness?: number;
  /** Overlap estimate vs previous frame, 0–1. */
  overlapWithPrevious?: number;
  width: number;
  height: number;
}

/**
 * Image quality gate used during guided capture.
 * When pixel analysis is unavailable (common on first web preview),
 * dimensions and provided metrics still drive accept/reject decisions.
 */
export function assessFrameQuality(input: FrameQualityInput): CaptureFrameQuality {
  const issues: string[] = [];
  const width = input.width;
  const height = input.height;

  if (width < 640 || height < 480) {
    issues.push('Resolution below recommended 640×480.');
  }

  const sharpness = clamp01(input.sharpness ?? 0.75);
  const blurScore = 1 - sharpness;
  const sharpnessOk = sharpness >= 0.35;
  if (!sharpnessOk) issues.push('Image appears blurry — hold steady and retake.');

  const mean = clamp01(input.meanLuminance ?? 0.5);
  // Exposure score: 1 at mid-gray, lower toward crush/blowout.
  const exposureScore = 1 - Math.min(1, Math.abs(mean - 0.5) * 2);
  const exposureOk = mean >= 0.18 && mean <= 0.85;
  if (!exposureOk) {
    issues.push(mean < 0.18 ? 'Underexposed — add light or raise exposure.' : 'Overexposed — reduce exposure or glare.');
  }

  const overlapHint = clamp01(input.overlapWithPrevious ?? 0.6);
  if (overlapHint < 0.35) {
    issues.push('Low overlap with previous frame — move slower around the object.');
  } else if (overlapHint > 0.92) {
    issues.push('Frames nearly identical — take a larger step around the object.');
  }

  const accepted = sharpnessOk && exposureOk && width >= 640 && height >= 480 && overlapHint >= 0.35;

  return {
    blurScore: round2(blurScore),
    exposureScore: round2(exposureScore),
    sharpnessOk,
    exposureOk,
    overlapHint: round2(overlapHint),
    accepted,
    issues,
  };
}

export function estimateCoverage(frameCount: number, targetFrames = 24): number {
  if (targetFrames <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((frameCount / targetFrames) * 100)));
}

export function nextCaptureGuidance(frameCount: number, coveragePercent: number): string {
  if (frameCount === 0) return 'Place the object in even light. Capture the front as your first frame.';
  if (coveragePercent < 25) return 'Orbit slowly to the right. Keep ~60% overlap with the last photo.';
  if (coveragePercent < 50) return 'Continue around the object. Watch for blur and glare.';
  if (coveragePercent < 75) return 'Capture higher and lower angles for top/bottom coverage.';
  if (coveragePercent < 100) return 'Fill remaining gaps — undersides and shadowed sides matter.';
  return 'Coverage target reached. Review rejected frames, then start reconstruction.';
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
