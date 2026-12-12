import { Platform } from 'react-native';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { createStoreZip } from './zipStore';

export interface TransferArtifact {
  fileName: string;
  mimeType: string;
  data: ArrayBuffer | string;
}

/**
 * Practical transfer: browser download or native share sheet.
 * Does not claim desktop DCC injection.
 * Multi-file packages are zipped on native so companions stay together.
 */
export async function shareOrDownloadArtifacts(
  artifacts: TransferArtifact[],
): Promise<{ method: 'download' | 'share'; byteLength: number; fileName: string }> {
  if (artifacts.length === 0) {
    throw new Error('No artifacts to transfer.');
  }

  if (Platform.OS === 'web') {
    let total = 0;
    for (const artifact of artifacts) {
      const bytes = toUint8Array(artifact.data);
      total += bytes.byteLength;
      await downloadInBrowser(sanitizeFileName(artifact.fileName), artifact.mimeType, bytes);
    }
    return {
      method: 'download',
      byteLength: total,
      fileName: artifacts.map((item) => item.fileName).join(', '),
    };
  }

  if (artifacts.length === 1) {
    const artifact = artifacts[0]!;
    return shareNativeFile(
      sanitizeFileName(artifact.fileName),
      artifact.mimeType,
      toUint8Array(artifact.data),
    );
  }

  const zipName = packageZipName(artifacts);
  const entries = artifacts.map((artifact) => ({
    path: sanitizeFileName(artifact.fileName),
    data: toUint8Array(artifact.data),
  }));
  const zip = createStoreZip(entries);
  return shareNativeFile(zipName, 'application/zip', new Uint8Array(zip));
}

/** @deprecated Prefer shareOrDownloadArtifacts for multi-file safety. */
export async function shareOrDownload(
  fileName: string,
  mimeType: string,
  data: ArrayBuffer | string,
): Promise<{ method: 'download' | 'share'; byteLength: number }> {
  const result = await shareOrDownloadArtifacts([{ fileName, mimeType, data }]);
  return { method: result.method, byteLength: result.byteLength };
}

export function byteLengthOf(data: ArrayBuffer | string): number {
  return toUint8Array(data).byteLength;
}

async function shareNativeFile(
  safeName: string,
  mimeType: string,
  bytes: Uint8Array,
): Promise<{ method: 'share'; byteLength: number; fileName: string }> {
  const available = await Sharing.isAvailableAsync();
  if (!available) {
    throw new Error(
      `Native sharing is unavailable on this device. Prepared ${safeName} (${bytes.byteLength} bytes, ${mimeType}) but cannot open the share sheet.`,
    );
  }

  const file = new File(Paths.cache, 'atlas-exports', safeName);
  file.create({ intermediates: true, overwrite: true });
  await file.write(bytes);

  await Sharing.shareAsync(file.uri, {
    mimeType,
    dialogTitle: `Share ${safeName}`,
    UTI: utiForMime(mimeType, safeName),
  });

  return { method: 'share', byteLength: bytes.byteLength, fileName: safeName };
}

function toUint8Array(data: ArrayBuffer | string): Uint8Array {
  if (typeof data !== 'string') return new Uint8Array(data);
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(data);
  const out = new Uint8Array(data.length);
  for (let i = 0; i < data.length; i++) out[i] = data.charCodeAt(i) & 0xff;
  return out;
}

async function downloadInBrowser(
  fileName: string,
  mimeType: string,
  bytes: Uint8Array,
): Promise<void> {
  if (typeof document === 'undefined') {
    throw new Error('Browser download requires a document environment.');
  }
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  // Defer revoke so the browser can start the download.
  setTimeout(() => URL.revokeObjectURL(url), 2_000);
}

function packageZipName(artifacts: TransferArtifact[]): string {
  const first = sanitizeFileName(artifacts[0]!.fileName).replace(/\.[^.]+$/, '');
  return `${first || 'atlas-asset'}-package.zip`;
}

function sanitizeFileName(value: string): string {
  return value.trim().replace(/[^\w.-]+/g, '_').replace(/^_+|_+$/g, '') || 'atlas-asset.bin';
}

function utiForMime(mimeType: string, fileName: string): string | undefined {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.zip') || mimeType === 'application/zip') return 'public.zip-archive';
  if (lower.endsWith('.usdz') || mimeType === 'model/vnd.usdz+zip') return 'com.pixar.universal-scene-description-mobile';
  if (lower.endsWith('.usda') || lower.endsWith('.usd')) return 'com.pixar.universal-scene-description';
  if (lower.endsWith('.glb')) return 'public.data';
  if (lower.endsWith('.obj') || lower.endsWith('.mtl') || lower.endsWith('.ply')) return 'public.plain-text';
  if (lower.endsWith('.stl')) return 'public.data';
  return undefined;
}
