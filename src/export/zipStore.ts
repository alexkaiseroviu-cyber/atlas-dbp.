/**
 * Minimal ZIP writer using STORE (no compression).
 * Used for USDZ packaging, which requires uncompressed entries
 * aligned to 64-byte boundaries per Apple USDZ guidance.
 *
 * Alignment padding uses ZIP extra-field tag 0x1986 (Apple USDZ).
 */

export interface ZipEntry {
  path: string;
  data: Uint8Array;
}

const LOCAL_HEADER = 0x04034b50;
const CENTRAL_HEADER = 0x02014b50;
const END_RECORD = 0x06054b50;
const ALIGN = 64;
/** Apple USDZ alignment extra-field tag. */
const USDZ_PADDING_TAG = 0x1986;

export function createStoreZip(entries: ZipEntry[]): ArrayBuffer {
  if (entries.length === 0) {
    throw new Error('ZIP archive requires at least one entry.');
  }

  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = new TextEncoder().encode(entry.path);
    const crc = crc32(entry.data);
    const size = entry.data.byteLength;
    const extra = buildAlignmentExtra(offset, 30 + nameBytes.length);
    const padding = extra.length;

    const local = new Uint8Array(30 + nameBytes.length + padding + size);
    const localView = new DataView(local.buffer);
    localView.setUint32(0, LOCAL_HEADER, true);
    localView.setUint16(4, 20, true); // version needed
    localView.setUint16(6, 0, true); // flags
    localView.setUint16(8, 0, true); // STORE
    localView.setUint16(10, 0, true); // time
    localView.setUint16(12, 0, true); // date
    localView.setUint32(14, crc, true);
    localView.setUint32(18, size, true);
    localView.setUint32(22, size, true);
    localView.setUint16(26, nameBytes.length, true);
    localView.setUint16(28, padding, true);
    local.set(nameBytes, 30);
    if (padding > 0) local.set(extra, 30 + nameBytes.length);
    local.set(entry.data, 30 + nameBytes.length + padding);
    localParts.push(local);

    // Central directory omits the alignment extra field (Apple USDZ practice).
    const central = new Uint8Array(46 + nameBytes.length);
    const centralView = new DataView(central.buffer);
    centralView.setUint32(0, CENTRAL_HEADER, true);
    centralView.setUint16(4, 20, true);
    centralView.setUint16(6, 20, true);
    centralView.setUint16(8, 0, true);
    centralView.setUint16(10, 0, true);
    centralView.setUint16(12, 0, true);
    centralView.setUint16(14, 0, true);
    centralView.setUint32(16, crc, true);
    centralView.setUint32(20, size, true);
    centralView.setUint32(24, size, true);
    centralView.setUint16(28, nameBytes.length, true);
    centralView.setUint16(30, 0, true); // no extra in central dir
    centralView.setUint16(32, 0, true);
    centralView.setUint16(34, 0, true);
    centralView.setUint16(36, 0, true);
    centralView.setUint32(38, 0, true);
    centralView.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    centralParts.push(central);

    offset += local.length;
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  endView.setUint32(0, END_RECORD, true);
  endView.setUint16(4, 0, true);
  endView.setUint16(6, 0, true);
  endView.setUint16(8, entries.length, true);
  endView.setUint16(10, entries.length, true);
  endView.setUint32(12, centralSize, true);
  endView.setUint32(16, offset, true);
  endView.setUint16(20, 0, true);

  const total = offset + centralSize + end.length;
  const out = new Uint8Array(total);
  let cursor = 0;
  for (const part of localParts) {
    out.set(part, cursor);
    cursor += part.length;
  }
  for (const part of centralParts) {
    out.set(part, cursor);
    cursor += part.length;
  }
  out.set(end, cursor);
  return out.buffer;
}

/**
 * Build a valid ZIP extra-field record so file payload starts on a 64-byte boundary.
 * Tag 0x1986 + 2-byte data length + zero padding.
 */
function buildAlignmentExtra(localHeaderOffset: number, headerBaseWithoutExtra: number): Uint8Array {
  const current = (localHeaderOffset + headerBaseWithoutExtra) % ALIGN;
  if (current === 0) return new Uint8Array(0);

  let padding = ALIGN - current;
  // Extra field needs at least 4 bytes for tag + size.
  if (padding < 4) padding += ALIGN;

  const extra = new Uint8Array(padding);
  const view = new DataView(extra.buffer);
  view.setUint16(0, USDZ_PADDING_TAG, true);
  view.setUint16(2, padding - 4, true);
  return extra;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
