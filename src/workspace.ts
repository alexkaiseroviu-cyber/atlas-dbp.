/** Local workspace rules for ATLAS-D.B.P.
 *
 * Upgrade names are a user checklist, not a game catalog. Tuning numbers the
 * user types are notes. Engine output is stored only when a native call
 * succeeds under the verified-range gate. Nothing here invents ranges.
 */
export const APP_VERSION = '0.1.0';
export const ENGINE_SOURCE_VERSION = '0.8.0-tuning-intelligence-abi3';
export const ENGINE_ABI_VERSION = 3;
export const WORKSPACE_FORMAT = 'atlas-dbp.workspace';
export const WORKSPACE_SCHEMA_VERSION = 3;
export const PRIMARY_DESTINATIONS = ['Garage', 'Tune', 'Compare', 'Setups', 'Laps', 'Settings'] as const;
export type PrimaryDestination = (typeof PRIMARY_DESTINATIONS)[number];
export type WorkspaceScreen = PrimaryDestination | 'Build';

export const SUPPORTED_GAMES = ['Forza Horizon 5', 'Forza Horizon 6', 'Forza Motorsport (2023)'] as const;
export type SupportedGame = (typeof SUPPORTED_GAMES)[number];

export type TuneValues = Record<string, (number | null)[]>;
export type SetupRevision = {
  id: string;
  savedAt: number;
  name: string;
  notes: string;
  values: TuneValues;
  reason: 'created' | 'edited' | 'restored';
};
export type StoredTune = {
  id: string;
  vehicleId: string;
  buildId: string;
  buildSignature: string;
  name: string;
  game: string;
  discipline: string;
  values: TuneValues;
  updatedAt: number;
  notes?: string;
  evidence?: 'user_entered' | 'engine_verified';
  engineValues?: Record<string, number> | null;
  revisions?: SetupRevision[];
};

export const UPGRADE_CATEGORIES: { id: string; items: string[] }[] = [
  { id: 'Engine', items: ['Air filter', 'Intake manifold', 'Fuel system', 'Ignition', 'Exhaust', 'Camshaft', 'Valves', 'Engine block', 'Pistons / compression', 'Displacement', 'Oil / cooling', 'Flywheel', 'Engine swap', 'Aspiration conversion'] },
  { id: 'Drivetrain', items: ['Clutch', 'Transmission', 'Driveline', 'Differential', 'Drivetrain conversion'] },
  { id: 'Tires', items: ['Tire compound', 'Front tire width', 'Rear tire width', 'Track width', 'Rim style / weight'] },
  { id: 'Platform and handling', items: ['Chassis reinforcement', 'Weight reduction'] },
  { id: 'Suspension', items: ['Springs and dampers', 'Front antiroll bars', 'Rear antiroll bars'] },
  { id: 'Brakes', items: ['Brakes'] },
  { id: 'Aero and appearance', items: ['Front aero', 'Rear wing', 'Forza aero package'] },
];

const LEGACY_CATEGORY: Record<string, string> = {
  'ENGINE & POWER': 'Engine',
  DRIVETRAIN: 'Drivetrain',
  'TIRES & RIMS': 'Tires',
  'AERO & APPEARANCE': 'Aero and appearance',
};
const PLATFORM_SPLIT: Record<string, string> = {
  Brakes: 'Brakes',
  'Springs and dampers': 'Suspension',
  'Front antiroll bars': 'Suspension',
  'Rear antiroll bars': 'Suspension',
  'Chassis reinforcement': 'Platform and handling',
  'Weight reduction': 'Platform and handling',
};

export function navSelection(screen: string): string {
  return screen === 'Build' ? 'Garage' : screen;
}

export function migrateUpgrades(upgrades: Record<string, string[]> | null | undefined): Record<string, string[]> {
  const next: Record<string, string[]> = {};
  const add = (category: string, item: string) => {
    const name = item.trim();
    if (!name) return;
    const list = next[category] || [];
    if (!list.includes(name)) list.push(name);
    next[category] = list;
  };
  for (const [group, items] of Object.entries(upgrades || {})) {
    if (!Array.isArray(items)) continue;
    if (group === 'PLATFORM & HANDLING') {
      for (const item of items) add(PLATFORM_SPLIT[item] || 'Platform and handling', String(item));
      continue;
    }
    const category = LEGACY_CATEGORY[group] || group;
    for (const item of items) add(category, String(item));
  }
  return next;
}

export function upgradeCategoriesFor(upgrades: Record<string, string[]>): string[] {
  const known = UPGRADE_CATEGORIES.map(category => category.id);
  const extra = Object.keys(upgrades).filter(key => !known.includes(key) && (upgrades[key] || []).length > 0);
  return [...known, ...extra];
}

export function cloneTuneValues(values: TuneValues | undefined): TuneValues {
  const next: TuneValues = {};
  for (const [key, list] of Object.entries(values || {})) next[key] = Array.isArray(list) ? list.map(value => value) : [];
  return next;
}

function revisionFrom(tune: StoredTune, id: string, savedAt: number, reason: SetupRevision['reason']): SetupRevision {
  return { id, savedAt, name: tune.name, notes: tune.notes || '', values: cloneTuneValues(tune.values), reason };
}

export function commitSetup(existing: StoredTune | null, draft: Omit<StoredTune, 'id' | 'updatedAt' | 'revisions'>, now: number, id: string): StoredTune {
  if (!existing) {
    const created: StoredTune = { ...draft, id, updatedAt: now, revisions: [], values: cloneTuneValues(draft.values), evidence: draft.evidence || 'user_entered' };
    created.revisions = [revisionFrom(created, `${id}-r0`, now, 'created')];
    return created;
  }
  const prior = revisionFrom(existing, `${id}-prev`, existing.updatedAt, 'edited');
  const revisions = [...(existing.revisions || []), prior].slice(-24);
  return { ...existing, ...draft, id: existing.id, updatedAt: now, revisions, values: cloneTuneValues(draft.values) };
}

export function restoreSetupRevision(tune: StoredTune, revisionId: string, now: number, id: string): StoredTune | null {
  const revision = (tune.revisions || []).find(item => item.id === revisionId);
  if (!revision) return null;
  const prior = revisionFrom(tune, id, tune.updatedAt, 'edited');
  const restored: SetupRevision = { ...revision, id: `${id}-restored`, savedAt: now, reason: 'restored' };
  const revisions: SetupRevision[] = [...(tune.revisions || []), prior, restored].slice(-24);
  return { ...tune, name: revision.name, notes: revision.notes, values: cloneTuneValues(revision.values), updatedAt: now, revisions };
}

export type VehicleQuery = { make: string; model: string; year: string; game: string; pi: string; drivetrain: string; engineConfiguration?: string; aspiration?: string };

export function vehicleMatches(vehicle: VehicleQuery, query: string, game: string): boolean {
  if (game !== 'All' && vehicle.game !== game) return false;
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const haystack = [vehicle.make, vehicle.model, vehicle.year, vehicle.game, vehicle.pi, vehicle.drivetrain, vehicle.engineConfiguration || '', vehicle.aspiration || ''].join(' ').toLowerCase();
  return haystack.includes(needle);
}

export function setupMatches(tune: { name: string; discipline: string; game: string; vehicleId: string }, vehicleLabel: string, query: string, game: string, vehicleId: string, discipline: string): boolean {
  if (game !== 'All' && tune.game !== game) return false;
  if (vehicleId !== 'All' && tune.vehicleId !== vehicleId) return false;
  if (discipline !== 'All' && tune.discipline !== discipline) return false;
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return `${tune.name} ${tune.discipline} ${tune.game} ${vehicleLabel}`.toLowerCase().includes(needle);
}

export function toggleSelection(current: string[], id: string, limit: number): string[] {
  if (current.includes(id)) return current.filter(item => item !== id);
  if (current.length < limit) return [...current, id];
  return [...current.slice(1), id];
}

export function diffLists(left: string[], right: string[]): { shared: string[]; onlyLeft: string[]; onlyRight: string[] } {
  const rightSet = new Set(right);
  const leftSet = new Set(left);
  return {
    shared: left.filter(item => rightSet.has(item)),
    onlyLeft: left.filter(item => !rightSet.has(item)),
    onlyRight: right.filter(item => !leftSet.has(item)),
  };
}

export type ParameterDiff = { category: string; parameter: string; left: number | null; right: number | null; relation: 'same' | 'different' | 'only-left' | 'only-right' };

export function buildRecordSignature(upgrades: Record<string, string[]> | null | undefined): string {
  return Object.keys(upgrades || {}).sort().map(key => `${key}:${[...((upgrades || {})[key] || [])].sort().join(',')}`).join('|');
}

export type RevisionView = { id: string; marker: string; values: TuneValues; name: string };

export function revisionViews(tune: StoredTune): RevisionView[] {
  const current: RevisionView = { id: `current:${tune.id}`, marker: 'current', values: cloneTuneValues(tune.values), name: tune.name };
  const history = (tune.revisions || []).map(revision => ({
    id: revision.id,
    marker: `${revision.reason}:${revision.savedAt}`,
    values: cloneTuneValues(revision.values),
    name: revision.name,
  }));
  return [current, ...history];
}

export function diffRevisionViews(tune: StoredTune, leftId: string, rightId: string, order: Record<string, string[]>): { left: RevisionView; right: RevisionView; rows: ParameterDiff[] } | null {
  if (leftId === rightId) return null;
  const views = revisionViews(tune);
  const left = views.find(item => item.id === leftId);
  const right = views.find(item => item.id === rightId);
  if (!left || !right) return null;
  return { left, right, rows: diffParameterMaps(left.values, right.values, order) };
}

export function diffParameterMaps(left: TuneValues, right: TuneValues, order: Record<string, string[]>): ParameterDiff[] {
  const categories = [...new Set([...Object.keys(order), ...Object.keys(left), ...Object.keys(right)])];
  const rows: ParameterDiff[] = [];
  for (const category of categories) {
    const names = order[category] || [];
    const width = Math.max(names.length, left[category]?.length || 0, right[category]?.length || 0);
    for (let index = 0; index < width; index += 1) {
      const parameter = names[index] || `Value ${index + 1}`;
      const l = left[category]?.[index] ?? null;
      const r = right[category]?.[index] ?? null;
      if (l === null && r === null) continue;
      const relation = l === null ? 'only-right' : r === null ? 'only-left' : l === r ? 'same' : 'different';
      rows.push({ category, parameter, left: l, right: r, relation });
    }
  }
  return rows;
}

export type EngineGate = { available?: boolean; rangesVerified?: boolean; gripStreet?: boolean; catalogEvidence?: number };

export function verifiedSolutionAllowed(gate: EngineGate): boolean {
  return Boolean(gate.available && gate.rangesVerified && gate.gripStreet);
}

export function engineDiscipline(gameId: string, gripSupported: boolean, rangesVerified: boolean): { id: string; gameId: string; name: string; status: 'verified' | 'unconfirmed_fixture'; engineSupported: boolean } {
  return {
    id: 'grip-street',
    gameId,
    name: 'Grip-Street',
    status: rangesVerified ? 'verified' : 'unconfirmed_fixture',
    engineSupported: gripSupported,
  };
}

export function profileErrors(input: {
  game: string;
  make: string;
  model: string;
  drivetrain: string;
  unitsKnown: boolean;
  adjustableAero: boolean | null;
  numbers: Record<string, string>;
}): string[] {
  const errors: string[] = [];
  if (!SUPPORTED_GAMES.includes(input.game as SupportedGame)) errors.push('Choose Forza Horizon 5, Forza Horizon 6, or Forza Motorsport (2023).');
  if (!input.make.trim() || !input.model.trim()) errors.push('Manufacturer and model are required. Unknown specifications stay blank.');
  if (!input.unitsKnown) errors.push('Confirm whether the typed physical numbers are Metric or Imperial.');
  if (!['FWD', 'RWD', 'AWD'].includes(input.drivetrain)) errors.push('Select FWD, RWD, or AWD. Drivetrain is not inferred.');
  if (input.adjustableAero === null) errors.push('Choose whether this build has adjustable aero. It is not inferred from the checklist.');
  for (const [name, value] of Object.entries(input.numbers)) {
    if (!value.trim()) errors.push(`${name} is blank.`);
    else if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value.trim().replace(/,/g, ''))) errors.push(`${name} must be a finite number without a unit suffix.`);
  }
  return errors;
}

export type WorkspaceDocument = {
  vehicles: unknown[];
  tunes: unknown[];
  sessions: unknown[];
  preferences: Record<string, unknown>;
  selectedVehicleId: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
function isTuneValues(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return Object.values(value).every(entry => Array.isArray(entry) && entry.every(item => item === null || (typeof item === 'number' && Number.isFinite(item))));
}
function blankId(value: unknown): boolean {
  return typeof value !== 'string' || value.trim() === '';
}
function isRevision(value: unknown): boolean {
  if (!isRecord(value) || blankId(value.id) || typeof value.name !== 'string' || !isTuneValues(value.values)) return false;
  return value.reason === 'created' || value.reason === 'edited' || value.reason === 'restored';
}

export function parseWorkspaceDocument(parsed: unknown): { ok: true; document: WorkspaceDocument } | { ok: false; error: string } {
  if (!isRecord(parsed)) return { ok: false, error: 'Workspace export must be a JSON object.' };
  if (parsed.format !== undefined && parsed.format !== WORKSPACE_FORMAT) return { ok: false, error: `Unsupported format. Expected ${WORKSPACE_FORMAT}.` };
  if (parsed.version !== WORKSPACE_SCHEMA_VERSION) return { ok: false, error: 'Expected an ATLAS local workspace JSON export (version 3).' };
  if (!Array.isArray(parsed.vehicles) || !Array.isArray(parsed.tunes)) return { ok: false, error: 'Expected vehicles and tunes arrays.' };
  if (parsed.preferences !== undefined && !isRecord(parsed.preferences)) return { ok: false, error: 'Preferences must be an object when present.' };
  if (parsed.sessions !== undefined && !Array.isArray(parsed.sessions)) return { ok: false, error: 'Sessions, when present, must be an array of user-entered records.' };
  if (!parsed.vehicles.every(item => isRecord(item) && !blankId(item.id))) return { ok: false, error: 'A vehicle record is missing its id.' };
  if (!parsed.tunes.every(item => isRecord(item) && !blankId(item.id) && !blankId(item.vehicleId) && isTuneValues(item.values) && (item.revisions === undefined || (Array.isArray(item.revisions) && item.revisions.every(isRevision))))) return { ok: false, error: 'A setup record is missing its id or vehicle, its values are not arrays of finite numbers or null, or a revision is malformed.' };
  if (Array.isArray(parsed.sessions) && !parsed.sessions.every(item => isRecord(item) && item.source === 'user_entered' && typeof item.id === 'string')) return { ok: false, error: 'A session record is not marked user_entered.' };
  return {
    ok: true,
    document: {
      vehicles: parsed.vehicles,
      tunes: parsed.tunes,
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      preferences: isRecord(parsed.preferences) ? parsed.preferences : {},
      selectedVehicleId: typeof parsed.selectedVehicleId === 'string' ? parsed.selectedVehicleId : null,
    },
  };
}

export function workspaceExport(document: WorkspaceDocument & { preferences: Record<string, unknown> }): string {
  return JSON.stringify({ format: WORKSPACE_FORMAT, version: WORKSPACE_SCHEMA_VERSION, ...document, recovery: [] }, null, 2);
}
