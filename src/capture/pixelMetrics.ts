import jpeg from 'jpeg-js';

export interface PixelMetrics {
  meanLuminance: number;
  sharpness: number;
  /** Present when a previous frame luminance histogram is provided. */
  overlapWithPrevious?: number;
  sampleWidth: number;
  sampleHeight: number;
  metricsFromPixels: true;
}

export interface LuminanceHistogram {
  bins: Uint32Array;
  meanLuminance: number;
}

const HIST_BINS = 32;
const MAX_ANALYSIS_EDGE = 128;

/**
 * Analyze JPEG (base64 or bytes) for exposure, blur proxy, and optional overlap.
 * Downsamples to at most 128px on the long edge for battery/CPU safety.
 */
export function analyzeJpegBase64(
  base64: string,
  previous?: LuminanceHistogram | null,
): PixelMetrics {
  const bytes = base64ToBytes(base64);
  return analyzeJpegBytes(bytes, previous);
}

export function analyzeJpegBytes(
  bytes: Uint8Array,
  previous?: LuminanceHistogram | null,
): PixelMetrics {
  const decoded = jpeg.decode(bytes, {
    useTArray: true,
    formatAsRGBA: true,
  });
  if (!decoded.width || !decoded.height || !decoded.data?.length) {
    throw new Error('JPEG decode produced empty image data.');
  }
  const sampled = downsampleRgba(
    decoded.data as Uint8Array,
    decoded.width,
    decoded.height,
    MAX_ANALYSIS_EDGE,
  );
  return analyzeRgba(sampled.data, sampled.width, sampled.height, previous);
}

/** Pure RGBA analysis — unit-testable without JPEG decode. */
export function analyzeRgba(
  rgba: Uint8Array,
  width: number,
  height: number,
  previous?: LuminanceHistogram | null,
): PixelMetrics {
  if (width < 2 || height < 2) {
    throw new Error('Image too small for quality analysis.');
  }
  if (rgba.length < width * height * 4) {
    throw new Error('RGBA buffer shorter than width×height×4.');
  }

  const hist = new Uint32Array(HIST_BINS);
  let sum = 0;
  let edgeEnergy = 0;
  let edgeCount = 0;

  const lumAt = (x: number, y: number): number => {
    const i = (y * width + x) * 4;
    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const lum = lumAt(x, y);
      sum += lum;
      const bin = Math.min(HIST_BINS - 1, Math.floor(lum * HIST_BINS));
      hist[bin] += 1;

      if (x + 1 < width && y + 1 < height) {
        const dx = lumAt(x + 1, y) - lum;
        const dy = lumAt(x, y + 1) - lum;
        edgeEnergy += Math.abs(dx) + Math.abs(dy);
        edgeCount += 1;
      }
    }
  }

  const pixelCount = width * height;
  const meanLuminance = sum / pixelCount;
  // Normalize edge energy into a 0–1 sharpness proxy.
  const meanEdge = edgeCount > 0 ? edgeEnergy / edgeCount : 0;
  const sharpness = clamp01(meanEdge / 0.35);

  let overlapWithPrevious: number | undefined;
  if (previous && previous.bins.length === HIST_BINS) {
    overlapWithPrevious = histogramIntersection(hist, previous.bins);
  }

  return {
    meanLuminance: round3(meanLuminance),
    sharpness: round3(sharpness),
    overlapWithPrevious: overlapWithPrevious === undefined ? undefined : round3(overlapWithPrevious),
    sampleWidth: width,
    sampleHeight: height,
    metricsFromPixels: true,
  };
}

export function histogramFromMetrics(
  metrics: PixelMetrics,
  rgba?: Uint8Array,
  width?: number,
  height?: number,
): LuminanceHistogram {
  if (rgba && width && height) {
    const bins = new Uint32Array(HIST_BINS);
    for (let i = 0; i < width * height; i++) {
      const o = i * 4;
      const lum = (0.2126 * rgba[o] + 0.7152 * rgba[o + 1] + 0.0722 * rgba[o + 2]) / 255;
      bins[Math.min(HIST_BINS - 1, Math.floor(lum * HIST_BINS))] += 1;
    }
    return { bins, meanLuminance: metrics.meanLuminance };
  }
  // Approximate uniform bin around mean when raw pixels unavailable.
  const bins = new Uint32Array(HIST_BINS);
  const center = Math.min(HIST_BINS - 1, Math.floor(metrics.meanLuminance * HIST_BINS));
  bins[center] = 100;
  if (center > 0) bins[center - 1] = 40;
  if (center < HIST_BINS - 1) bins[center + 1] = 40;
  return { bins, meanLuminance: metrics.meanLuminance };
}

export function buildHistogramFromRgba(
  rgba: Uint8Array,
  width: number,
  height: number,
): LuminanceHistogram {
  const bins = new Uint32Array(HIST_BINS);
  let sum = 0;
  for (let i = 0; i < width * height; i++) {
    const o = i * 4;
    const lum = (0.2126 * rgba[o] + 0.7152 * rgba[o + 1] + 0.0722 * rgba[o + 2]) / 255;
    sum += lum;
    bins[Math.min(HIST_BINS - 1, Math.floor(lum * HIST_BINS))] += 1;
  }
  return { bins, meanLuminance: sum / (width * height) };
}

function downsampleRgba(
  rgba: Uint8Array,
  width: number,
  height: number,
  maxEdge: number,
): { data: Uint8Array; width: number; height: number } {
  const longEdge = Math.max(width, height);
  if (longEdge <= maxEdge) {
    return { data: rgba, width, height };
  }
  const scale = maxEdge / longEdge;
  const tw = Math.max(2, Math.round(width * scale));
  const th = Math.max(2, Math.round(height * scale));
  const out = new Uint8Array(tw * th * 4);
  for (let y = 0; y < th; y++) {
    const sy = Math.min(height - 1, Math.floor((y / th) * height));
    for (let x = 0; x < tw; x++) {
      const sx = Math.min(width - 1, Math.floor((x / tw) * width));
      const si = (sy * width + sx) * 4;
      const di = (y * tw + x) * 4;
      out[di] = rgba[si];
      out[di + 1] = rgba[si + 1];
      out[di + 2] = rgba[si + 2];
      out[di + 3] = rgba[si + 3];
    }
  }
  return { data: out, width: tw, height: th };
}

function histogramIntersection(a: Uint32Array, b: Uint32Array): number {
  let sumMin = 0;
  let sumA = 0;
  let sumB = 0;
  for (let i = 0; i < a.length; i++) {
    sumMin += Math.min(a[i], b[i]);
    sumA += a[i];
    sumB += b[i];
  }
  const denom = Math.max(1, Math.min(sumA, sumB));
  return clamp01(sumMin / denom);
}

function base64ToBytes(base64: string): Uint8Array {
  const cleaned = base64.includes(',') ? base64.split(',')[1]! : base64;
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(cleaned, 'base64'));
  }
  const binary = atob(cleaned);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}
