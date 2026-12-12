/** Lap Analysis seam.
 *
 * Telemetry parsing belongs to the separate contributor's parser. This module
 * does not implement, simulate, or replace that parser. User-typed lap times
 * are a different record and are never described as telemetry.
 */
export type TelemetryParserStatus = {
  available: false;
  integration: 'not-present';
  reason: string;
};

export function telemetryParserStatus(): TelemetryParserStatus {
  return {
    available: false,
    integration: 'not-present',
    reason: 'No telemetry parser is present in this build. The engine C ABI does not expose lap analytics. Charts, sectors, speed, braking, acceleration, and cornering stay empty until that parser supplies measured channels.',
  };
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

export function userTimeDelta(left: string, right: string): { seconds: number } | null {
  const a = parseLapTime(left);
  const b = parseLapTime(right);
  if (a === null || b === null) return null;
  return { seconds: b - a };
}
