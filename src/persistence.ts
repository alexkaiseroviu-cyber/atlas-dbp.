export const STORE_KEY = 'atlas.preview.v2';
export const LEGACY_KEY = 'atlas.mockup.v1';
export const CURRENT_VERSION = 3;
export type StorageLike = { getItem(key: string): Promise<string | null>; setItem(key: string, value: string): Promise<void>; removeItem(key: string): Promise<void> };
export type Workspace = { version: 3; vehicles: unknown[]; tunes: unknown[]; sessions: unknown[]; preferences: Record<string, unknown>; selectedVehicleId: string | null; recovery: string[] };
export type RestoreResult = { workspace: Workspace; status: 'empty' | 'restored' | 'migrated' | 'recovered'; sourceKey?: string };
const blank = (): Workspace => ({ version: CURRENT_VERSION, vehicles: [], tunes: [], sessions: [], preferences: {}, selectedVehicleId: null, recovery: [] });
function isRecord(x: unknown): x is Record<string, unknown> { return !!x && typeof x === 'object' && !Array.isArray(x); }
export async function restoreWorkspace(storage: StorageLike): Promise<RestoreResult> {
  const current = await storage.getItem(STORE_KEY);
  const legacy = current === null ? await storage.getItem(LEGACY_KEY) : null;
  const raw = current ?? legacy;
  if (raw === null) return { workspace: blank(), status: 'empty' };
  const key = current !== null ? STORE_KEY : LEGACY_KEY;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) throw new Error('Stored workspace root is not an object.');
    const recovery: string[] = [];
    if (!Array.isArray(parsed.vehicles)) recovery.push('Vehicle records were missing or malformed; original source data remains untouched.');
    if (parsed.tunes !== undefined && !Array.isArray(parsed.tunes)) recovery.push('Tune records were malformed; original source data remains untouched.');
    if (parsed.sessions !== undefined && !Array.isArray(parsed.sessions)) recovery.push('Session records were malformed; original source data remains untouched.');
    const workspace: Workspace = {
      version: CURRENT_VERSION,
      vehicles: Array.isArray(parsed.vehicles) ? parsed.vehicles : [],
      tunes: Array.isArray(parsed.tunes) ? parsed.tunes : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      preferences: isRecord(parsed.preferences) ? parsed.preferences : isRecord(parsed.prefs) ? parsed.prefs : {},
      selectedVehicleId: typeof parsed.selectedVehicleId === 'string' ? parsed.selectedVehicleId : typeof parsed.selectedId === 'string' ? parsed.selectedId : null,
      recovery,
    };
    return { workspace, status: recovery.length ? 'recovered' : current === null || parsed.version !== CURRENT_VERSION ? 'migrated' : 'restored', sourceKey: key };
  } catch (e) {
    return { workspace: { ...blank(), recovery: [`Saved workspace could not be parsed (${e instanceof Error ? e.message : 'unknown error'}). Original data in ${key} was preserved; no demo records were inserted.`] }, status: 'recovered', sourceKey: key };
  }
}
export async function saveWorkspace(storage: StorageLike, workspace: Workspace): Promise<void> {
  const safe: Workspace = { ...workspace, version: CURRENT_VERSION, sessions: Array.isArray(workspace.sessions) ? workspace.sessions : [] };
  await storage.setItem(STORE_KEY, JSON.stringify(safe));
}
