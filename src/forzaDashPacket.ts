/**
 * Offline Forza Motorsport / Horizon "Dash" (324-byte) packet inspector.
 *
 * This is a pure ArrayBuffer parser for bytes the user already holds.
 * It does not open UDP sockets, WebSockets, or any network connection.
 * Live Race Telemetry bridging remains intentionally absent (see lapAnalysis).
 *
 * Offsets follow the commonly documented Dash out layout used by community
 * tools (isRaceOn @ 0, currentEngineRpm @ 16, tire temp FL/FR/RL/RR @ 256…).
 * Field meanings are labeled user_entered when parsed from a user import —
 * never "verified" game telemetry from ATLAS itself.
 */
import type { EvidenceStatus } from './domain.ts';

export const FORZA_DASH_PACKET_SIZE = 324;

export type DashPacketFields = {
  isRaceOn: number;
  currentEngineRpm: number;
  tireTempFlC: number;
  tireTempFrC: number;
  tireTempRlC: number;
  tireTempRrC: number;
};

export type ParsedDashPacket = {
  ok: true;
  evidence: EvidenceStatus;
  source: 'user_imported_bytes';
  format: 'forza_dash_324';
  fields: DashPacketFields;
  notes: string[];
} | {
  ok: false;
  evidence: EvidenceStatus;
  error: string;
};

function readFloat32LE(view: DataView, offset: number): number {
  return view.getFloat32(offset, true);
}

function readInt32LE(view: DataView, offset: number): number {
  return view.getInt32(offset, true);
}

/** Accept a 324-byte Dash buffer (ArrayBuffer or Uint8Array). */
export function parseForzaDashPacket(bytes: ArrayBuffer | Uint8Array): ParsedDashPacket {
  const buffer = bytes instanceof Uint8Array
    ? bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
    : bytes;
  if (buffer.byteLength < FORZA_DASH_PACKET_SIZE) {
    return {
      ok: false,
      evidence: 'missing',
      error: `Dash packet must be ${FORZA_DASH_PACKET_SIZE} bytes; got ${buffer.byteLength}.`,
    };
  }

  const view = new DataView(buffer, 0, FORZA_DASH_PACKET_SIZE);
  const isRaceOn = readInt32LE(view, 0);
  const currentEngineRpm = readFloat32LE(view, 16);
  const tireTempFlC = readFloat32LE(view, 256);
  const tireTempFrC = readFloat32LE(view, 260);
  const tireTempRlC = readFloat32LE(view, 264);
  const tireTempRrC = readFloat32LE(view, 268);

  const finite = [currentEngineRpm, tireTempFlC, tireTempFrC, tireTempRlC, tireTempRrC]
    .every(Number.isFinite);
  if (!finite) {
    return {
      ok: false,
      evidence: 'unverified',
      error: 'Dash packet floats were non-finite; bytes may be corrupt or not Dash format.',
    };
  }

  return {
    ok: true,
    evidence: 'user_entered',
    source: 'user_imported_bytes',
    format: 'forza_dash_324',
    fields: {
      isRaceOn,
      currentEngineRpm,
      tireTempFlC,
      tireTempFrC,
      tireTempRlC,
      tireTempRrC,
    },
    notes: [
      'Parsed offline from user-supplied bytes. ATLAS did not open a network socket.',
      'Evidence: user_entered. Not a live UDP stream and not verified by RANGE_REGISTRY.',
    ],
  };
}

/** Parse a hex dump (optional spaces/newlines) into a Dash packet. */
export function parseForzaDashPacketHex(hex: string): ParsedDashPacket {
  const cleaned = hex.replace(/[^0-9a-fA-F]/g, '');
  if (cleaned.length % 2 !== 0) {
    return { ok: false, evidence: 'missing', error: 'Hex dump has an odd number of digits.' };
  }
  const bytes = new Uint8Array(cleaned.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Number.parseInt(cleaned.slice(i * 2, i * 2 + 2), 16);
  }
  return parseForzaDashPacket(bytes);
}

/** Build a minimal synthetic Dash buffer for unit tests only. */
export function buildTestDashPacket(fields: Partial<DashPacketFields> = {}): Uint8Array {
  const bytes = new Uint8Array(FORZA_DASH_PACKET_SIZE);
  const view = new DataView(bytes.buffer);
  view.setInt32(0, fields.isRaceOn ?? 1, true);
  view.setFloat32(16, fields.currentEngineRpm ?? 7200, true);
  view.setFloat32(256, fields.tireTempFlC ?? 88, true);
  view.setFloat32(260, fields.tireTempFrC ?? 90, true);
  view.setFloat32(264, fields.tireTempRlC ?? 85, true);
  view.setFloat32(268, fields.tireTempRrC ?? 86, true);
  return bytes;
}
