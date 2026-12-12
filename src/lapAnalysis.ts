/** Lap Analysis seam.
 *
 * Live Forza UDP / WebSocket race telemetry belongs to a separate contributor
 * parser and is intentionally not present. This module does not open sockets,
 * simulate a live stream, or invent sector times. User-typed lap times are a
 * different record and are never described as telemetry.
 *
 * Offline Dash (324-byte) packet inspection lives in forzaDashPacket.ts for
 * user-imported bytes only — that is not a live parser integration.
 */
import { parseForzaDashPacket, parseForzaDashPacketHex, type ParsedDashPacket } from './forzaDashPacket.ts';

export type TelemetryParserStatus = {
  available: false;
  integration: 'not-present';
  reason: string;
  /** Offline hex/byte Dash inspection is available; live UDP is not. */
  offlineDashInspect: true;
};

export function telemetryParserStatus(): TelemetryParserStatus {
  return {
    available: false,
    integration: 'not-present',
    reason: 'No live telemetry parser is present in this build. The engine C ABI does not expose lap analytics. Charts, sectors, speed, braking, acceleration, and cornering stay empty until that parser supplies measured channels. Offline Dash packet inspection does not count as a live parser.',
    offlineDashInspect: true,
  };
}

/** Inspect a user-imported Dash buffer. Does not enable live UDP. */
export function inspectImportedDashPacket(bytes: ArrayBuffer | Uint8Array): ParsedDashPacket {
  return parseForzaDashPacket(bytes);
}

/** Inspect a user-pasted Dash hex dump. Does not enable live UDP. */
export function inspectImportedDashPacketHex(hex: string): ParsedDashPacket {
  return parseForzaDashPacketHex(hex);
}

export const LAP_CHANNELS = ['Lap summaries', 'Lap-time comparison', 'Sector analysis', 'Speed', 'Braking', 'Acceleration', 'Cornering', 'Telemetry graph', 'Performance comparison', 'Session history'] as const;

export type UserLap = { id: string; timeText: string };
export type UserSession = {
  id: string;
  vehicleId: string;
  game: string;
  label: string;
  laps: UserLap[];
  note: string;
  createdAt: number;
  source: 'user_entered';
};

/** Accepts `m:ss.sss`, `m:ss`, or a seconds value. Returns null when the text is not a lap time. */
export function parseLapTime(text: string): number | null {
  const value = text.trim();
  const clock = /^(\d+):([0-5]\d)(?:\.(\d{1,3}))?$/.exec(value);
  if (clock) {
    const minutes = Number(clock[1]);
    const seconds = Number(clock[2]);
    const fraction = clock[3] ? Number(clock[3].padEnd(3, '0')) / 1000 : 0;
    const total = minutes * 60 + seconds + fraction;
    return Number.isFinite(total) ? total : null;
  }
  if (!/^\d+(?:\.\d+)?$/.test(value)) return null;
  const seconds = Number(value);
  return Number.isFinite(seconds) ? seconds : null;
}

/** Sends an already-derived prediction and observation to the engine. Does not parse telemetry and does not subtract locally. */
export async function compareModelObservation(predicted: number, observed: number): Promise<
  | { available: false; reason: string }
  | { available: true; error: number; absoluteError?: number; relativeError?: number; limitations?: string; classification?: number }
> {
  if (!Number.isFinite(predicted) || !Number.isFinite(observed)) {
    return { available: false, reason: 'Finite predicted and observed values are required. This module does not compute the residual.' };
  }
  try {
    const engine = await import('expo-atlas-engine');
    const result = await engine.engineeringEval(13, [predicted, observed], [1, 2]);
    const present = result.present ?? [];
    const values = result.values ?? [];
    if (!result.ok || present[0] !== 1 || typeof values[0] !== 'number') {
      return { available: false, reason: result.error || result.explanation || 'The engine did not return a comparison.' };
    }
    return {
      available: true,
      error: values[0],
      absoluteError: present[1] === 1 ? values[1] : undefined,
      relativeError: present[2] === 1 ? values[2] : undefined,
      limitations: result.limitations,
      classification: result.classification,
    };
  } catch (error) {
    return { available: false, reason: error instanceof Error ? error.message : 'Engine comparison is unavailable.' };
  }
}

export function userTimeDelta(left: string, right: string): { seconds: number } | null {
  const a = parseLapTime(left);
  const b = parseLapTime(right);
  if (a === null || b === null) return null;
  return { seconds: b - a };
}
