import { Platform } from 'react-native';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';

/**
 * Practical transfer: browser download or native share sheet.
 * Does not claim desktop DCC injection.
 */
export async function shareOrDownload(
  fileName: string,
  mimeType: string,
  data: ArrayBuffer | string,
): Promise<{ method: 'download' | 'share'; byteLength: number }> {
  const bytes = toUint8Array(data);
  const safeName = sanitizeFileName(fileName);

  if (Platform.OS === 'web') {
    await downloadInBrowser(safeName, mimeType, bytes);
    return { method: 'download', byteLength: bytes.byteLength };
  }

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

  return { method: 'share', byteLength: bytes.byteLength };
}

export function byteLengthOf(data: ArrayBuffer | string): number {
  return toUint8Array(data).byteLength;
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
  URL.revokeObjectURL(url);
}

function sanitizeFileName(value: string): string {
  return value.trim().replace(/[^\w.-]+/g, '_').replace(/^_+|_+$/g, '') || 'atlas-asset.bin';
}

function utiForMime(mimeType: string, fileName: string): string | undefined {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.usdz') || mimeType === 'model/vnd.usdz+zip') return 'com.pixar.universal-scene-description-mobile';
  if (lower.endsWith('.usda') || lower.endsWith('.usd')) return 'com.pixar.universal-scene-description';
  if (lower.endsWith('.glb')) return 'public.data';
  if (lower.endsWith('.obj') || lower.endsWith('.mtl') || lower.endsWith('.ply')) return 'public.plain-text';
  if (lower.endsWith('.stl')) return 'public.data';
  return undefined;
}
