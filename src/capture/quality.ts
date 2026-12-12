import type { CaptureFrameQuality } from '../domain/types';

export interface FrameQualityInput {
  /** 0–1 luminance mean if known; omit when unavailable. */
  meanLuminance?: number;
  /** 0–1 estimated sharpness / edge energy. */
  sharpness?: number;
  /**
   * Luminance-histogram similarity vs previous frame (0–1).
   * Advisory only — not spatial photogrammetry overlap.
   */
  histogramSimilarity?: number;
  /**
   * @deprecated Use histogramSimilarity. Kept for fixture/test call sites.
   * When provided without histogramSimilarity, treated as histogram similarity.
   */
  overlapWithPrevious?: number;
  width: number;
  height: number;
  /**
   * When false/undefined, sharpness/exposure were not derived from pixels.
   * Resolution can still gate acceptance; photometric scores are marked provisional.
   */
  metricsFromPixels?: boolean;
}

/**
 * Image quality gate used during guided capture.
 * Photometric scores are only authoritative when `metricsFromPixels` is true.
 * Histogram similarity is advisory (near-duplicate warning) and does not reject
 * frames for "low overlap" — spatial overlap is not measured yet.
 */
export function assessFrameQuality(input: FrameQualityInput): CaptureFrameQuality {
  const issues: string[] = [];
  const width = input.width;
  const height = input.height;
  const shortSide = Math.min(width, height);
  const longSide = Math.max(width, height);

  const resolutionOk = shortSide >= 480 && longSide >= 640;
  if (!resolutionOk) {
    issues.push('Resolution below recommended 640×480 (either orientation).');
  }

  const metricsFromPixels = input.metricsFromPixels === true;
  const sharpness = clamp01(input.sharpness ?? (metricsFromPixels ? 0 : 0.7));
  const blurScore = 1 - sharpness;
  const sharpnessOk = metricsFromPixels ? sharpness >= 0.35 : true;
  if (metricsFromPixels && !sharpnessOk) {
    issues.push('Image appears blurry — hold steady and retake.');
  }

  const mean = clamp01(input.meanLuminance ?? (metricsFromPixels ? 0 : 0.5));
  const exposureScore = 1 - Math.min(1, Math.abs(mean - 0.5) * 2);
  const exposureOk = metricsFromPixels ? mean >= 0.18 && mean <= 0.85 : true;
  if (metricsFromPixels && !exposureOk) {
    issues.push(mean < 0.18 ? 'Underexposed — add light or raise exposure.' : 'Overexposed — reduce exposure or glare.');
  }

  const similarityRaw =
    typeof input.histogramSimilarity === 'number'
      ? input.histogramSimilarity
      : typeof input.overlapWithPrevious === 'number'
        ? input.overlapWithPrevious
        : undefined;
  const hasSimilarity = typeof similarityRaw === 'number';
  const similarityHint = clamp01(hasSimilarity ? similarityRaw! : 0.6);

  if (metricsFromPixels && hasSimilarity && similarityHint > 0.92) {
    issues.push(
      'Frame looks nearly identical to the previous sample (histogram similarity) — take a larger step around the object.',
    );
  } else if (!metricsFromPixels) {
    issues.push(
      'Sharpness/exposure not measured from pixels yet — provisional accept based on resolution.',
    );
  }

  // Near-duplicate advisory can still reject when extremely similar; low similarity does not reject.
  const similarityOk = !metricsFromPixels || !hasSimilarity || similarityHint <= 0.92;
  const accepted = resolutionOk && sharpnessOk && exposureOk && similarityOk;

  return {
    blurScore: round2(blurScore),
    exposureScore: round2(exposureScore),
    sharpnessOk,
    exposureOk,
    // Stored for UI continuity; represents histogram similarity when measured.
    overlapHint: round2(similarityHint),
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
