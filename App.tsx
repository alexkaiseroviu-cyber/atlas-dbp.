import React, { useEffect, useRef, useState } from 'react';
import {
  Alert, KeyboardAvoidingView, Modal, Platform, Pressable, SafeAreaView,
  ScrollView, Share, StatusBar, StyleSheet, Text, TextInput, useWindowDimensions, View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { composeGripStreet, getEngineCapabilities, type EngineCapabilities, type EngineGameId, type EngineSolution } from 'expo-atlas-engine';
import {
  ENGINE_DISCIPLINES, mapUiDisciplineToEngine, validateEngineDisciplineId, requestTuningIntelligence,
  compareIntelligenceParameters, buildIntelligenceSnapshot, engineValuesFromSnapshot,
  type IntelligenceView,
} from './src/tuningIntelligence';
import { fromKilograms, fromKilowatts, fromMeters, fromNewtonMeters, toEngineVehicleInput, toKilograms, toKilowatts, toMeters, toNewtonMeters, unitLabels, type UnitSystem } from './src/units';
import { LEGACY_KEY, restoreWorkspace, saveWorkspace, STORE_KEY } from './src/persistence';
import { createUserVehicle, validateVehicleRecord, type VehicleRecord, type GameId } from './src/vehicleData';
import { EMPTY_VEHICLE_CATALOG, searchVehicleCatalog, type VehicleCatalog, type VehicleGameId } from './src/vehicleCatalog';
import {
  initialCatalogLifecycle,
  importCatalogDocument,
  persistCatalogLifecycle,
  restoreCatalogLifecycle,
  type CatalogLifecycle,
} from './src/catalogPersistence';
import { validateTuningRequest } from './src/domain';
import { inspectImportedDashPacketHex, LAP_CHANNELS, telemetryParserStatus, userTimeDelta, type UserSession } from './src/lapAnalysis';
import { LEGAL_DOCUMENTS, type LegalId } from './src/legal';
import {
  APP_VERSION, ENGINE_ABI_VERSION, ENGINE_SOURCE_VERSION, PRIMARY_DESTINATIONS, SUPPORTED_GAMES, UPGRADE_CATEGORIES,
  buildRecordSignature, commitSetup, diffLists, diffParameterMaps, diffRevisionViews, engineDiscipline, migrateStoredTune, migrateUpgrades, navSelection, parseWorkspaceDocument, revisionViews,
  profileErrors, restoreSetupRevision, setupMatches, toggleSelection, upgradeCategoriesFor, vehicleMatches,
  verifiedSolutionAllowed, workspaceExport, type StoredTune, type TuneValues, type WorkspaceScreen,
} from './src/workspace';
import { isProductionRangeVerified } from './src/tuningRanges';
import {
  composeProvisional, DEFAULT_STYLE_CONTROLS, diffProvisionalSolutions, formatProvisionalCopy,
  isVerifiedProductionPathOpen, type ParameterDelta, type ProvisionalSolution, type StyleControls,
} from './src/provisionalComposer';
import {
  STYLE_PRESETS, buildChassisRigModel, stylePresetById, type StylePresetId,
} from './src/chassisTelemetryRig';
import type { ParsedDashPacket } from './src/forzaDashPacket';

type Game = (typeof SUPPORTED_GAMES)[number] | 'Unknown';
type Drivetrain = 'AWD' | 'RWD' | 'FWD' | 'Unknown';
type Screen = WorkspaceScreen;
type BuildProfile = { id: string; name: string; upgrades: Record<string, string[]>; updatedAt: number };
type Vehicle = {
  id: string; game: Game; year: string; make: string; model: string; pi: string; className: string;
  weight: string; front: string; drivetrain: Drivetrain; power: string; torque: string;
  wheelbase: string; track: string; tireDiameter: string; engineConfiguration: string; aspiration: string; tireNote: string;
  builds: BuildProfile[]; activeBuildId: string; notes?: string;
  physicalInputSource?: 'user-entered'; physicalInputUnits?: UnitSystem; adjustableAero?: boolean | null;
};
type Tune = StoredTune;
type QuickIdentity = {
  game: Game; make: string; model: string; pi: string; weight: string; front: string; drivetrain: Drivetrain;
  units: UnitSystem; power?: string; torque?: string; wheelbase?: string; track?: string; tireDiameter?: string; vehicleId?: string;
};
type Preferences = {
  units: UnitSystem; precision: 0 | 1 | 2; haptics: boolean; preferredGame?: Game; onboardingComplete?: boolean; reducedMotion?: boolean;
  lastQuickIdentity?: QuickIdentity;
};
type DraftVehicle = {
  game: Game; year: string; make: string; model: string; pi: string; weight: string; front: string;
  power: string; torque: string; wheelbase: string; track: string; tireDiameter: string; drivetrain: Drivetrain;
  adjustableAero: boolean | null; notes: string; engineConfiguration: string; aspiration: string; tireNote: string;
};

const GAMES: Game[] = [...SUPPORTED_GAMES];
const HORIZON_DISCIPLINES = ['Circuit / Road Course', 'Street / Road Sport', 'Hillclimb / Touge', 'Oval / Speedway', 'Drag', 'Drift', 'Rally Stage', 'Rallycross', 'Cross-Country / Off-Road Racing'];
const MOTORSPORT_DISCIPLINES = ['Circuit · Grip Race', 'Circuit · Time Attack / Qualifying', 'Circuit · Endurance / Race Pace', 'Oval / Speedway · Sprint', 'Oval / Speedway · Endurance', 'Drift · Drift Zone / Score', 'Drift · Drift Meetup'];
const TABS = ['Tires', 'Gearing', 'Alignment', 'Antiroll Bars', 'Springs', 'Damping', 'Aero', 'Brake', 'Differential'];
const PARAMS: Record<string, string[]> = {
  Tires: ['Front pressure', 'Rear pressure'],
  Gearing: ['Final ratio', '1st gear', '2nd gear', '3rd gear', '4th gear', '5th gear', '6th gear'],
  Alignment: ['Front camber', 'Rear camber', 'Front toe', 'Rear toe', 'Caster'],
  'Antiroll Bars': ['Front stiffness', 'Rear stiffness'],
  Springs: ['Front spring rate', 'Rear spring rate', 'Front ride height', 'Rear ride height'],
  Damping: ['Front rebound', 'Rear rebound', 'Front bump', 'Rear bump'],
  Aero: ['Front downforce', 'Rear downforce'],
  Brake: ['Balance', 'Pressure'],
  Differential: ['Front acceleration', 'Front deceleration', 'Rear acceleration', 'Rear deceleration'],
};
const PARSER = telemetryParserStatus();
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const cloneValues = (): TuneValues => ({});
function parsePhysicalNumber(value: string, field: string): number {
  const normalized = value.trim().replace(/,/g, '');
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized)) throw new Error(`${field} must be a number without a unit suffix; use the displayed unit.`);
  const numeric = Number(normalized);
  if (!Number.isFinite(numeric)) throw new Error(`${field} must be finite.`);
  return numeric;
}
function displayPhysical(raw: string, kind: 'mass' | 'length' | 'power' | 'torque', source: UnitSystem | undefined, target: UnitSystem, precision: number): string {
  if (!raw.trim()) return '—';
  if (!source) return `${raw} · unit not recorded`;
  try {
    const value = parsePhysicalNumber(raw, kind);
    const si = kind === 'mass' ? toKilograms(value, source) : kind === 'power' ? toKilowatts(value, source) : kind === 'torque' ? toNewtonMeters(value, source) : toMeters(value, source);
    const converted = kind === 'mass' ? fromKilograms(si, target) : kind === 'power' ? fromKilowatts(si, target) : kind === 'torque' ? fromNewtonMeters(si, target) : fromMeters(si, target);
    const labels = unitLabels(target);
    const unit = kind === 'mass' ? labels.mass : kind === 'length' ? labels.length : kind === 'power' ? labels.power : labels.torque;
    return `${converted.toFixed(precision)} ${unit}`;
  } catch { return `${raw} · invalid`; }
}
function physicalValueInUnits(raw: string, kind: 'mass' | 'length' | 'power' | 'torque', source: UnitSystem | undefined, target: UnitSystem): number | null {
  if (!raw.trim() || !source) return null;
  try {
    const value = parsePhysicalNumber(raw, kind);
    const si = kind === 'mass' ? toKilograms(value, source) : kind === 'power' ? toKilowatts(value, source) : kind === 'torque' ? toNewtonMeters(value, source) : toMeters(value, source);
    return kind === 'mass' ? fromKilograms(si, target) : kind === 'power' ? fromKilowatts(si, target) : kind === 'torque' ? fromNewtonMeters(si, target) : fromMeters(si, target);
  } catch { return null; }
}
function convertPhysicalRaw(raw: string, kind: 'mass' | 'length' | 'power' | 'torque', source: UnitSystem, target: UnitSystem): string {
  if (!raw.trim() || source === target) return raw;
  try {
    const value = parsePhysicalNumber(raw, kind);
    const si = kind === 'mass' ? toKilograms(value, source) : kind === 'power' ? toKilowatts(value, source) : kind === 'torque' ? toNewtonMeters(value, source) : toMeters(value, source);
    const converted = kind === 'mass' ? fromKilograms(si, target) : kind === 'power' ? fromKilowatts(si, target) : kind === 'torque' ? fromNewtonMeters(si, target) : fromMeters(si, target);
    return String(Number(converted.toFixed(4)));
  } catch { return raw; }
}
const ENGINE_GAME: Partial<Record<Game, EngineGameId>> = { 'Forza Horizon 5': 0, 'Forza Horizon 6': 1, 'Forza Motorsport (2023)': 2 };
const GAME_ID: Partial<Record<Game, GameId>> = { 'Forza Horizon 5': 'FH5', 'Forza Horizon 6': 'FH6', 'Forza Motorsport (2023)': 'FM2023' };
const STYLE_SLIDERS: { key: keyof StyleControls; label: string; min: number; max: number; step: number }[] = [
  { key: 'overallBalance', label: 'Overall balance', min: -1, max: 1, step: 0.1 },
  { key: 'turnEntryBalance', label: 'Turn-entry balance', min: -1, max: 1, step: 0.1 },
  { key: 'turnExitBalance', label: 'Turn-exit balance', min: -1, max: 1, step: 0.1 },
  { key: 'rideStiffness', label: 'Ride stiffness', min: 0.5, max: 1.5, step: 0.05 },
  { key: 'rollStiffness', label: 'Roll stiffness', min: 0.5, max: 1.5, step: 0.05 },
];
function nudgeStyle(current: number, step: number, min: number, max: number, direction: -1 | 1): number {
  return Math.min(max, Math.max(min, Number((current + direction * step).toFixed(4))));
}
const EMPTY_BUILD: BuildProfile = { id: 'unconfigured', name: 'Unconfigured', upgrades: {}, updatedAt: 0 };
const EMPTY_VEHICLE: Vehicle = {
  id: 'empty', game: 'Forza Horizon 5', year: '', make: '', model: '', pi: '', className: '—', weight: '', front: '', drivetrain: 'Unknown',
  power: '', torque: '', wheelbase: '', track: '', tireDiameter: '', engineConfiguration: '', aspiration: '', tireNote: '', builds: [EMPTY_BUILD], activeBuildId: EMPTY_BUILD.id,
};
const EMPTY_DRAFT: DraftVehicle = {
  game: 'Forza Horizon 5', year: '', make: '', model: '', pi: '', weight: '', front: '', power: '', torque: '', wheelbase: '', track: '', tireDiameter: '',
  drivetrain: 'Unknown', adjustableAero: null, notes: '', engineConfiguration: '', aspiration: '', tireNote: '',
};
const palette = {
  bg: '#080A0D', panel: '#11161C', panel2: '#171F27', raised: '#202A34', line: '#2A3540',
  white: '#F4F6F8', muted: '#A8B3BD', silver: '#C5CED6', titanium: '#B7C2CC', green: '#6FCB9F', red: '#E07A7A', orange: '#F07840',
};
const styles = makeStyles();

function activeBuild(vehicle: Vehicle): BuildProfile {
  return vehicle.builds.find(item => item.id === vehicle.activeBuildId) || vehicle.builds[0] || EMPTY_BUILD;
}
function buildSignature(build: BuildProfile): string {
  return buildRecordSignature(build.upgrades);
}
function normalizeBuild(raw: any, fallbackName: string): BuildProfile {
  return {
    id: String(raw?.id || uid()),
    name: typeof raw?.name === 'string' && raw.name ? raw.name : fallbackName,
    upgrades: migrateUpgrades(raw?.upgrades && typeof raw.upgrades === 'object' ? raw.upgrades : {}),
    updatedAt: typeof raw?.updatedAt === 'number' ? raw.updatedAt : Date.now(),
  };
}
function migrateVehicles(input: unknown[]): Vehicle[] {
  if (!Array.isArray(input)) return [];
  return input.map((raw: any, index: number) => {
    const builds = Array.isArray(raw?.builds) && raw.builds.length
      ? raw.builds.map((item: any, buildIndex: number) => normalizeBuild(item, buildIndex === 0 ? 'Imported build' : `Imported build ${buildIndex + 1}`))
      : [normalizeBuild({ name: raw?.build, upgrades: raw?.upgrades }, 'Imported build')];
    const activeBuildId = builds.some((item: BuildProfile) => item.id === raw?.activeBuildId) ? raw.activeBuildId : builds[0].id;
    return {
      id: String(raw?.id || `imported-${index}`),
      game: GAMES.includes(raw?.game) ? raw.game : 'Unknown',
      year: String(raw?.year || ''), make: String(raw?.make || ''), model: String(raw?.model || ''),
      pi: String(raw?.pi || ''), className: String(raw?.className || String(raw?.pi || '').split(' ')[0] || '—'),
      weight: String(raw?.weight || ''), front: String(raw?.front || ''),
      drivetrain: ['AWD', 'RWD', 'FWD'].includes(raw?.drivetrain) ? raw.drivetrain : 'Unknown',
      power: String(raw?.power || ''), torque: String(raw?.torque || ''),
      wheelbase: String(raw?.wheelbase || ''), track: String(raw?.track || ''), tireDiameter: String(raw?.tireDiameter || ''),
      engineConfiguration: String(raw?.engineConfiguration || ''), aspiration: String(raw?.aspiration || ''), tireNote: String(raw?.tireNote || ''),
      builds, activeBuildId, notes: String(raw?.notes || ''),
      physicalInputSource: raw?.physicalInputSource === 'user-entered' ? 'user-entered' : undefined,
      physicalInputUnits: raw?.physicalInputUnits === 'Metric' || raw?.physicalInputUnits === 'Imperial' ? raw.physicalInputUnits : undefined,
      adjustableAero: raw?.adjustableAero === true || raw?.adjustableAero === false ? raw.adjustableAero : null,
    };
  });
}
function migrateTunes(input: unknown[]): Tune[] {
  if (!Array.isArray(input)) return [];
  return input.map(item => migrateStoredTune(item)).filter((item): item is Tune => item !== null);
}
function migrateSessions(input: unknown[]): UserSession[] {
  if (!Array.isArray(input)) return [];
  return input.filter((item: any) => item && item.source === 'user_entered' && typeof item.id === 'string' && typeof item.vehicleId === 'string').map((item: any) => ({
    id: item.id, vehicleId: item.vehicleId, game: String(item.game || 'Unknown'), label: String(item.label || 'User session'),
    laps: Array.isArray(item.laps) ? item.laps.filter((lap: any) => lap && typeof lap.id === 'string').map((lap: any) => ({ id: lap.id, timeText: String(lap.timeText || '') })) : [],
    note: String(item.note || ''), createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(), source: 'user_entered' as const,
  }));
}
function AppText({ children, style, numberOfLines }: { children: React.ReactNode; style?: any; numberOfLines?: number }) {
  return <Text style={[styles.text, style]} numberOfLines={numberOfLines}>{children}</Text>;
}
function Label({ children }: { children: React.ReactNode }) {
  return <AppText style={styles.label}>{String(children).toUpperCase()}</AppText>;
}
function Card({ children, style }: { children: React.ReactNode; style?: any }) {
  return <View style={[styles.card, style]}>{children}</View>;
}
function Button({ title, onPress, variant = 'secondary', compact = false, stretch = false, disabled = false }: {
  title: string; onPress: () => void; variant?: 'primary' | 'secondary' | 'quiet' | 'danger'; compact?: boolean; stretch?: boolean; disabled?: boolean;
}) {
  const variantStyle = variant === 'primary' ? styles.button_primary : variant === 'danger' ? styles.button_danger : variant === 'quiet' ? styles.button_quiet : styles.button_secondary;
  return <Pressable accessibilityRole="button" accessibilityLabel={title} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.button, variantStyle, compact && styles.buttonCompact, stretch && styles.buttonStretch, disabled && styles.buttonDisabled, pressed && !disabled && styles.buttonPressed]}>
    <AppText style={[styles.buttonText, variant === 'primary' && styles.buttonTextPrimary, compact && styles.buttonTextCompact]}>{title}</AppText>
  </Pressable>;
}
function Chip({ title, selected, onPress }: { title: string; selected: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={[styles.chip, selected && styles.chipSelected]}>
    <AppText style={[styles.chipText, selected && styles.chipTextSelected]}>{title}</AppText>
  </Pressable>;
}
function Field({ label, value, onChangeText, placeholder, keyboardType = 'default', multiline = false }: {
  label: string; value: string; onChangeText: (value: string) => void; placeholder?: string; keyboardType?: 'default' | 'numeric' | 'decimal-pad'; multiline?: boolean;
}) {
  return <View style={styles.field}><Label>{label}</Label><TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText}
    placeholder={placeholder || label} placeholderTextColor={palette.muted} keyboardType={keyboardType} multiline={multiline}
    autoCapitalize={multiline ? 'sentences' : keyboardType === 'default' ? 'words' : 'none'} style={[styles.input, multiline && styles.multilineInput]} /></View>;
}
function SectionTitle({ title, trailing }: { title: string; trailing?: string }) {
  return <View style={styles.sectionHeader}><AppText style={styles.sectionTitle}>{title}</AppText>{trailing ? <AppText style={styles.micro}>{trailing}</AppText> : <View style={styles.rule} />}</View>;
}
function Stat({ value, label }: { value: string; label: string }) {
  return <View style={styles.stat}><AppText style={styles.statValue} numberOfLines={1}>{value}</AppText><Label>{label}</Label></View>;
}
function Notice({ children }: { children: React.ReactNode }) {
  return <View style={styles.notice}><AppText style={styles.noticeText}>{children}</AppText></View>;
}
function shortGame(game: string): string {
  return game.replace('Forza ', '').replace(' (2023)', '');
}

export default function App() {
  const { width } = useWindowDimensions();
  const wide = width >= 768;
  const [screen, setScreen] = useState<Screen>('Garage');
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState('');
  const [tunes, setTunes] = useState<Tune[]>([]);
  const [sessions, setSessions] = useState<UserSession[]>([]);
  const [values, setValues] = useState<TuneValues>(cloneValues);
  const [manualInputs, setManualInputs] = useState<Record<string, string[]>>({});
  const [tuneTab, setTuneTab] = useState('Tires');
  const [discipline, setDiscipline] = useState(HORIZON_DISCIPLINES[0]);
  const [activeTuneId, setActiveTuneId] = useState<string | null>(null);
  const [preferences, setPreferences] = useState<Preferences>({ units: 'Metric', precision: 1, haptics: true, preferredGame: 'Forza Horizon 5', onboardingComplete: false, reducedMotion: false });
  const [compareMode, setCompareMode] = useState<'vehicles' | 'builds' | 'setups' | 'revisions'>('vehicles');
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareBuildKeys, setCompareBuildKeys] = useState<string[]>([]);
  const [compareSetupIds, setCompareSetupIds] = useState<string[]>([]);
  const [revisionSetupId, setRevisionSetupId] = useState<string | null>(null);
  const [revisionPick, setRevisionPick] = useState<string[]>([]);
  const [addOpen, setAddOpen] = useState(false);
  const [editingVehicleId, setEditingVehicleId] = useState<string | null>(null);
  const [garageQuery, setGarageQuery] = useState('');
  const [garageGame, setGarageGame] = useState('All');
  const [catalogQuery, setCatalogQuery] = useState('');
  const [catalogGame, setCatalogGame] = useState<VehicleGameId>('FH5');
  const [catalogLifecycle, setCatalogLifecycle] = useState<CatalogLifecycle>(() => initialCatalogLifecycle());
  const [vehicleCatalog, setVehicleCatalog] = useState<VehicleCatalog>(EMPTY_VEHICLE_CATALOG);
  const [catalogImportText, setCatalogImportText] = useState('');
  const [catalogImportError, setCatalogImportError] = useState('');
  const intelligenceBusyRef = useRef(false);
  const intelligenceRequestIdRef = useRef(0);
  const [draftUnits, setDraftUnits] = useState<UnitSystem>('Metric');
  const [draftUnitsConfirmed, setDraftUnitsConfirmed] = useState(true);
  const [setupQuery, setSetupQuery] = useState('');
  const [setupGame, setSetupGame] = useState('All');
  const [setupVehicle, setSetupVehicle] = useState('All');
  const [setupDiscipline, setSetupDiscipline] = useState('All');
  const [historyTuneId, setHistoryTuneId] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportText, setExportText] = useState('');
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState('');
  const [legalId, setLegalId] = useState<LegalId | null>(null);
  const [sessionLabel, setSessionLabel] = useState('');
  const [sessionTime, setSessionTime] = useState('');
  const [draft, setDraft] = useState<DraftVehicle>(EMPTY_DRAFT);
  const [loaded, setLoaded] = useState(false);
  const [persistenceWritable, setPersistenceWritable] = useState(true);
  const [engineCapabilities, setEngineCapabilities] = useState<EngineCapabilities | null>(null);
  const [engineSolution, setEngineSolution] = useState<EngineSolution | null>(null);
  const [engineMode, setEngineMode] = useState<'verified' | 'fixture' | null>(null);
  const [engineBusy, setEngineBusy] = useState(false);
  const [recoveryMessage, setRecoveryMessage] = useState('');
  const [customPart, setCustomPart] = useState<Record<string, string>>({});
  const [nameDrafts, setNameDrafts] = useState<Record<string, string>>({});
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [styleControls, setStyleControls] = useState<StyleControls>(DEFAULT_STYLE_CONTROLS);
  const [provisionalSolution, setProvisionalSolution] = useState<ProvisionalSolution | null>(null);
  const [provisionalBaseline, setProvisionalBaseline] = useState<ProvisionalSolution | null>(null);
  const [provisionalDeltas, setProvisionalDeltas] = useState<ParameterDelta[]>([]);
  const [provisionalError, setProvisionalError] = useState('');
  const [copyText, setCopyText] = useState('');
  const [vehicleFormMode, setVehicleFormMode] = useState<'quick' | 'full'>('quick');
  const [stylePresetId, setStylePresetId] = useState<StylePresetId>('NEUTRAL');
  const [dashHex, setDashHex] = useState('');
  const [dashInspect, setDashInspect] = useState<ParsedDashPacket | null>(null);
  const [intelligence, setIntelligence] = useState<IntelligenceView | null>(null);
  const [intelligenceBusy, setIntelligenceBusy] = useState(false);
  const [engineDisciplineId, setEngineDisciplineId] = useState(1);
  const [cgHeightInput, setCgHeightInput] = useState('');
  const [targetSpeedInput, setTargetSpeedInput] = useState('');
  const [redlineInput, setRedlineInput] = useState('');
  const [gearCountInput, setGearCountInput] = useState('');
  /** Fixture / provisional / chassis-rig tools stay collapsed until verified ranges exist. */
  const [showUnconfirmedTools, setShowUnconfirmedTools] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const restored = await restoreWorkspace(AsyncStorage);
        if (!alive) return;
        const data = restored.workspace;
        setPersistenceWritable(restored.status !== 'recovered');
        setVehicles(migrateVehicles(data.vehicles));
        setTunes(migrateTunes(data.tunes));
        setSessions(migrateSessions(data.sessions));
        const restoredPreferences = data.preferences as Partial<Preferences>;
        setPreferences(current => ({ ...current, ...restoredPreferences, onboardingComplete: restoredPreferences.onboardingComplete ?? (data.vehicles.length > 0 || restored.status !== 'empty') }));
        setSelectedVehicleId(data.selectedVehicleId || '');
        if (restored.status === 'migrated') setRecoveryMessage('Saved local records were migrated to storage version 3. Original legacy records remain available.');
        if (data.recovery.length) setRecoveryMessage(data.recovery.join(' '));
      } catch (error) {
        setRecoveryMessage(`Local workspace could not be read: ${error instanceof Error ? error.message : 'storage error'}. No records were invented.`);
      } finally { if (alive) setLoaded(true); }
    })();
    return () => { alive = false; };
  }, []);
  useEffect(() => {
    if (!loaded || !persistenceWritable) return;
    saveWorkspace(AsyncStorage, { version: 3, vehicles, tunes, sessions, preferences, selectedVehicleId: selectedVehicleId || null, recovery: [] })
      .catch(error => Alert.alert('Storage warning', `The latest local changes could not be saved: ${error instanceof Error ? error.message : 'unknown storage error'}`));
  }, [loaded, persistenceWritable, vehicles, tunes, sessions, preferences, selectedVehicleId]);

  useEffect(() => {
    let alive = true;
    restoreCatalogLifecycle(AsyncStorage).then(lifecycle => {
      if (!alive) return;
      setCatalogLifecycle(lifecycle);
      setVehicleCatalog(lifecycle.catalog);
      if (lifecycle.message) setRecoveryMessage(lifecycle.message);
    });
    return () => { alive = false; };
  }, []);

  useEffect(() => () => {
    intelligenceRequestIdRef.current += 1;
    intelligenceBusyRef.current = false;
  }, []);

  useEffect(() => {
    if (!catalogLifecycle.persistenceEnabled) return;
    if (catalogLifecycle.status !== 'ready' && catalogLifecycle.status !== 'empty') return;
    const generation = catalogLifecycle.generation;
    persistCatalogLifecycle(AsyncStorage, catalogLifecycle, vehicleCatalog, generation).then(result => {
      if (!result.ok && result.reason !== 'Stale catalog generation; persist skipped.') {
        Alert.alert('Catalog storage warning', 'The vehicle catalog could not be saved locally: ' + result.reason);
      }
    });
  }, [catalogLifecycle, vehicleCatalog]);

  const vehicle = vehicles.find(item => item.id === selectedVehicleId) || vehicles[0] || EMPTY_VEHICLE;
  const hasVehicle = vehicles.some(item => item.id === vehicle.id);
  const build = hasVehicle ? activeBuild(vehicle) : EMPTY_BUILD;
  const selectedUpgrades = Object.values(build.upgrades).reduce((count, list) => count + list.length, 0);
  const disciplines = vehicle.game === 'Forza Motorsport (2023)' ? MOTORSPORT_DISCIPLINES : HORIZON_DISCIPLINES;
  const currentSignature = buildSignature(build);
  const labels = unitLabels(preferences.units);
  useEffect(() => {
    let active = true;
    setEngineCapabilities(null);
    setEngineSolution(null);
    setEngineMode(null);
    setStyleControls(DEFAULT_STYLE_CONTROLS);
    const gameId = ENGINE_GAME[vehicle.game];
    if (gameId === undefined) { setEngineCapabilities({ available: false, error: 'No engine mapping exists for this game.' }); return () => { active = false; }; }
    getEngineCapabilities(gameId).then(result => { if (active) setEngineCapabilities(result); });
    return () => { active = false; };
  }, [vehicle.id, vehicle.game]);
  useEffect(() => {
    // Physical edits keep the same vehicle id/game; clear stale provisional numbers so copy cannot outlive inputs.
    setProvisionalSolution(null);
    setProvisionalBaseline(null);
    setProvisionalDeltas([]);
    setProvisionalError('');
    setCopyText('');
  }, [
    vehicle.id, vehicle.weight, vehicle.front, vehicle.power, vehicle.torque, vehicle.wheelbase, vehicle.track,
    vehicle.tireDiameter, vehicle.drivetrain, vehicle.physicalInputUnits, vehicle.adjustableAero,
  ]);

  const updateVehicle = (id: string, patch: Partial<Vehicle> | ((current: Vehicle) => Vehicle)) => setVehicles(list => list.map(item => {
    if (item.id !== id) return item;
    return typeof patch === 'function' ? patch(item) : { ...item, ...patch };
  }));
  const updateBuild = (patch: Partial<BuildProfile>) => updateVehicle(vehicle.id, current => ({
    ...current, builds: current.builds.map(item => item.id === activeBuild(current).id ? { ...item, ...patch, updatedAt: Date.now() } : item),
  }));
  const selectVehicle = (id: string, keepDraft = false) => {
    intelligenceRequestIdRef.current += 1;
    intelligenceBusyRef.current = false;
    setIntelligenceBusy(false);
    setIntelligence(null);
    setSelectedVehicleId(id);
    if (!keepDraft) { setActiveTuneId(null); setManualInputs({}); setValues(cloneValues()); setEngineSolution(null); setEngineMode(null); }
  };
  const clearDraft = () => { setActiveTuneId(null); setManualInputs({}); setValues(cloneValues()); };
  const openVehicleEditor = (item: Vehicle) => {
    setEditingVehicleId(item.id);
    setVehicleFormMode('full');
    setDraft({
      game: item.game === 'Unknown' ? (preferences.preferredGame || 'Forza Horizon 5') : item.game,
      year: item.year, make: item.make, model: item.model, pi: item.pi, weight: item.weight, front: item.front,
      power: item.power, torque: item.torque, wheelbase: item.wheelbase, track: item.track, tireDiameter: item.tireDiameter,
      drivetrain: item.drivetrain, adjustableAero: item.adjustableAero ?? null, notes: item.notes || '',
      engineConfiguration: item.engineConfiguration, aspiration: item.aspiration, tireNote: item.tireNote,
    });
    setDraftUnits(item.physicalInputUnits || preferences.units);
    setDraftUnitsConfirmed(Boolean(item.physicalInputUnits));
    setAddOpen(true);
  };
  const openVehicleCreator = (mode: 'quick' | 'full' = 'quick') => {
    setEditingVehicleId(null);
    setVehicleFormMode(mode);
    const last = preferences.lastQuickIdentity;
    const reuse = mode === 'quick' && last;
    setDraft({
      ...EMPTY_DRAFT,
      game: last?.game && last.game !== 'Unknown' ? last.game : (preferences.preferredGame && preferences.preferredGame !== 'Unknown' ? preferences.preferredGame : 'Forza Horizon 5'),
      make: reuse ? last.make : '',
      model: reuse ? last.model : '',
      pi: reuse ? last.pi : '',
      weight: reuse ? last.weight : '',
      front: reuse ? last.front : '',
      power: reuse ? (last.power || '') : '',
      torque: reuse ? (last.torque || '') : '',
      wheelbase: reuse ? (last.wheelbase || '') : '',
      track: reuse ? (last.track || '') : '',
      tireDiameter: reuse ? (last.tireDiameter || '') : '',
      drivetrain: reuse && last.drivetrain ? last.drivetrain : 'Unknown',
    });
    setDraftUnits(reuse && last.units ? last.units : preferences.units);
    setDraftUnitsConfirmed(true);
    setAddOpen(true);
  };
  const reuseLastQuickVehicle = () => {
    const last = preferences.lastQuickIdentity;
    if (!last) { openVehicleCreator('quick'); return; }
    if (last.vehicleId && vehicles.some(item => item.id === last.vehicleId)) {
      selectVehicle(last.vehicleId);
      setScreen('Tune');
      return;
    }
    const match = vehicles.find(item => item.make === last.make && item.model === last.model && item.game === last.game);
    if (match) {
      selectVehicle(match.id);
      setPreferences(current => ({ ...current, lastQuickIdentity: { ...last, vehicleId: match.id } }));
      setScreen('Tune');
      return;
    }
    openVehicleCreator('quick');
  };
  const saveVehicle = () => {
    if (!draft.make.trim() || !draft.model.trim()) { Alert.alert('Vehicle identity required', 'Enter a manufacturer and model. Specifications you do not know stay blank.'); return; }
    if (!draftUnitsConfirmed) { Alert.alert('Confirm measurement units', 'Choose Metric or Imperial for the numbers already in this profile before saving.'); return; }
    if (vehicleFormMode === 'quick' && draft.drivetrain === 'Unknown') {
      Alert.alert('Drivetrain required', 'Quick identity needs FWD, RWD, or AWD. Unknown physicals stay blank — do not invent them.');
      return;
    }
    try {
      for (const [field, value] of [['Weight', draft.weight], ['Front weight', draft.front], ['Power', draft.power], ['Torque', draft.torque], ['Wheelbase', draft.wheelbase], ['Track width', draft.track], ['Tire diameter', draft.tireDiameter]] as const) {
        if (value.trim()) parsePhysicalNumber(value, field);
      }
    } catch (error) { Alert.alert('Check vehicle data', error instanceof Error ? error.message : 'Enter numeric values only.'); return; }
    const gameId = GAME_ID[draft.game] || 'FH5';
    const rich = createUserVehicle({
      gameId,
      manufacturer: draft.make.trim(),
      model: draft.model.trim(),
      year: draft.year.trim() ? { value: Number(draft.year), status: 'user_entered' } : undefined,
      drivetrain: draft.drivetrain !== 'Unknown' ? { value: draft.drivetrain as 'FWD' | 'RWD' | 'AWD' | 'Unknown', status: 'user_entered' } : undefined,
      engineConfiguration: draft.engineConfiguration.trim() ? { value: draft.engineConfiguration.trim(), status: 'user_entered' } : undefined,
      aspiration: draft.aspiration.trim() ? { value: draft.aspiration.trim(), status: 'user_entered' } : undefined,
      powerKw: draft.power.trim() ? { value: Number(draft.power), status: 'user_entered' } : undefined,
      torqueNm: draft.torque.trim() ? { value: Number(draft.torque), status: 'user_entered' } : undefined,
      massKg: draft.weight.trim() ? { value: Number(draft.weight), status: 'user_entered' } : undefined,
      frontWeightFraction: draft.front.trim() ? { value: Number(draft.front) / 100, status: 'user_entered' } : undefined,
      wheelbaseM: draft.wheelbase.trim() ? { value: Number(draft.wheelbase), status: 'user_entered' } : undefined,
      trackM: draft.track.trim() ? { value: Number(draft.track), status: 'user_entered' } : undefined,
      tireDiameterM: draft.tireDiameter.trim() ? { value: Number(draft.tireDiameter), status: 'user_entered' } : undefined,
      pi: draft.pi.trim() ? { value: draft.pi.trim(), status: 'user_entered' } : undefined,
      adjustableAero: draft.adjustableAero !== null ? { value: draft.adjustableAero, status: 'user_entered' } : undefined,
      notes: draft.notes.trim(),
    });
    const validation = validateVehicleRecord(rich);
    if (!validation.valid) {
      Alert.alert('Vehicle data rejected', validation.errors.join('\n'));
      return;
    }
    const existing = editingVehicleId ? vehicles.find(item => item.id === editingVehicleId) : undefined;
    const firstBuild: BuildProfile = { id: uid(), name: 'Stock / unconfigured', upgrades: {}, updatedAt: Date.now() };
    const next: Vehicle = {
      ...(existing || {} as Vehicle), id: existing?.id || rich.id, game: draft.game, year: draft.year.trim(), make: draft.make.trim(), model: draft.model.trim(),
      pi: draft.pi.trim(), className: (draft.pi.trim() || '—').split(' ')[0], weight: draft.weight.trim(), front: draft.front.trim(), drivetrain: draft.drivetrain,
      power: draft.power.trim(), torque: draft.torque.trim(), wheelbase: draft.wheelbase.trim(), track: draft.track.trim(), tireDiameter: draft.tireDiameter.trim(),
      engineConfiguration: draft.engineConfiguration.trim(), aspiration: draft.aspiration.trim(), tireNote: draft.tireNote.trim(), notes: draft.notes.trim(),
      builds: existing?.builds || [firstBuild], activeBuildId: existing?.activeBuildId || firstBuild.id,
      physicalInputSource: 'user-entered', physicalInputUnits: draftUnits, adjustableAero: draft.adjustableAero,
    };
    setVehicles(old => existing ? old.map(item => item.id === existing.id ? next : item) : [...old, next]);
    setSelectedVehicleId(next.id);
    setPreferences(current => ({
      ...current,
      lastQuickIdentity: {
        game: next.game, make: next.make, model: next.model, pi: next.pi, weight: next.weight, front: next.front,
        drivetrain: next.drivetrain, units: draftUnits, power: next.power, torque: next.torque,
        wheelbase: next.wheelbase, track: next.track, tireDiameter: next.tireDiameter, vehicleId: next.id,
      },
    }));
    setEditingVehicleId(null);
    setDraftUnitsConfirmed(true);
    setAddOpen(false);
    if (!existing) { clearDraft(); setScreen(vehicleFormMode === 'quick' ? 'Tune' : 'Build'); }
  };
  const deleteVehicle = () => {
    if (!hasVehicle) return;
    Alert.alert('Delete vehicle profile?', 'This removes the vehicle, its recorded builds, its setups, and its user-entered lap notes from this device.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => {
        const remaining = vehicles.filter(item => item.id !== vehicle.id);
        setVehicles(remaining);
        setSelectedVehicleId(remaining[0]?.id || '');
        setTunes(old => old.filter(item => item.vehicleId !== vehicle.id));
        setSessions(old => old.filter(item => item.vehicleId !== vehicle.id));
        clearDraft();
        setScreen('Garage');
      } },
    ]);
  };
  const duplicateVehicle = () => {
    if (!hasVehicle) return;
    const id = uid();
    const activeIndex = Math.max(0, vehicle.builds.findIndex(item => item.id === vehicle.activeBuildId));
    const builds = vehicle.builds.map(item => ({ ...item, id: uid(), upgrades: migrateUpgrades(item.upgrades) }));
    setVehicles(old => [...old, { ...vehicle, id, builds, activeBuildId: builds[activeIndex]?.id || builds[0].id }]);
    selectVehicle(id);
  };
  const runEngine = async (requireVerifiedRanges: boolean) => {
    if (!hasVehicle || vehicle.physicalInputSource !== 'user-entered') {
      Alert.alert('User-entered profile required', 'Add a vehicle and type its physical values. Imported records without that provenance are not sent to the engine.');
      return;
    }
    const errors = profileErrors({
      game: vehicle.game, make: vehicle.make, model: vehicle.model, drivetrain: vehicle.drivetrain, unitsKnown: Boolean(vehicle.physicalInputUnits),
      adjustableAero: vehicle.adjustableAero ?? null,
      numbers: { Weight: vehicle.weight, 'Front weight': vehicle.front, Power: vehicle.power, Torque: vehicle.torque, Wheelbase: vehicle.wheelbase, 'Track width': vehicle.track, 'Tire diameter': vehicle.tireDiameter },
    });
    if (errors.length) { Alert.alert('Profile incomplete', errors.join('\n')); return; }
    if (vehicle.drivetrain === 'Unknown' || vehicle.adjustableAero == null || !vehicle.physicalInputUnits) {
      Alert.alert('Profile incomplete', 'Drivetrain, adjustable aero, and unit provenance are required before an engine call.');
      return;
    }
    if (!engineCapabilities?.available) { Alert.alert('Engine unavailable', engineCapabilities?.error || 'The native engine module is not in this runtime.'); return; }
    const gameId = ENGINE_GAME[vehicle.game];
    if (gameId === undefined || !vehicle.physicalInputUnits) { Alert.alert('Engine unavailable', 'This game or unit provenance cannot be sent to the engine.'); return; }
    const request = validateTuningRequest({
      game: { id: vehicle.game, name: vehicle.game, status: 'user_entered', engineGameId: gameId },
      vehicle: {
        id: vehicle.id, gameId: { value: vehicle.game, status: 'user_entered' },
        year: { value: Number(vehicle.year) || null, status: vehicle.year ? 'user_entered' : 'missing' },
        make: { value: vehicle.make, status: 'user_entered' }, model: { value: vehicle.model, status: 'user_entered' },
        pi: { value: vehicle.pi || null, status: vehicle.pi ? 'user_entered' : 'missing' },
        mass: { value: Number(vehicle.weight), status: 'user_entered' }, frontWeightPercent: { value: Number(vehicle.front), status: 'user_entered' },
        drivetrain: { value: vehicle.drivetrain, status: 'user_entered' }, power: { value: Number(vehicle.power), status: 'user_entered' },
        torque: { value: Number(vehicle.torque), status: 'user_entered' }, wheelbase: { value: Number(vehicle.wheelbase), status: 'user_entered' },
        track: { value: Number(vehicle.track), status: 'user_entered' }, tireDiameter: { value: Number(vehicle.tireDiameter), status: 'user_entered' },
        adjustableAero: { value: vehicle.adjustableAero ?? null, status: 'user_entered' },
      },
      build: { id: build.id, vehicleId: vehicle.id, name: build.name, upgrades: [], updatedAt: build.updatedAt },
      discipline: engineDiscipline(vehicle.game, Boolean(engineCapabilities.features?.grip_street_tune), Boolean(engineCapabilities.rangesVerified)),
      physicalUnits: vehicle.physicalInputUnits,
    });
    if (!request.valid) { Alert.alert('Tuning request blocked', request.errors.join('\n')); return; }
    try {
      const input = toEngineVehicleInput({
        mass: parsePhysicalNumber(vehicle.weight, 'Weight'), frontWeightPercent: parsePhysicalNumber(vehicle.front, 'Front weight distribution'),
        wheelbase: parsePhysicalNumber(vehicle.wheelbase, 'Wheelbase'), track: parsePhysicalNumber(vehicle.track, 'Track width'),
        tireDiameter: parsePhysicalNumber(vehicle.tireDiameter, 'Tire diameter'), drivetrain: vehicle.drivetrain,
        adjustableAero: vehicle.adjustableAero === true, power: parsePhysicalNumber(vehicle.power, 'Power'), torque: parsePhysicalNumber(vehicle.torque, 'Torque'),
      }, vehicle.physicalInputUnits);
      setEngineBusy(true);
      setEngineSolution(null);
      setEngineMode(requireVerifiedRanges ? 'verified' : 'fixture');
      const result = await composeGripStreet(gameId, { ...input }, requireVerifiedRanges);
      setEngineSolution(result);
      if (!result.success) Alert.alert(requireVerifiedRanges ? 'Verified composition refused' : 'Engine calculation failed', result.error || 'The engine rejected this input.');
    } catch (error) {
      Alert.alert('Physical input validation failed', error instanceof Error ? error.message : 'Check the physical inputs and unit system.');
    } finally { setEngineBusy(false); }
  };
  const runTuningIntelligence = async () => {
    if (intelligenceBusyRef.current) return;
    if (!hasVehicle || vehicle.physicalInputSource !== 'user-entered' || !vehicle.physicalInputUnits) {
      Alert.alert('Vehicle required', 'Select a user-entered vehicle with complete physical specifications.');
      return;
    }
    if (vehicle.drivetrain === 'Unknown' || vehicle.adjustableAero == null) {
      Alert.alert('Profile incomplete', 'Drivetrain and adjustable aero are required.');
      return;
    }
    const gameId = ENGINE_GAME[vehicle.game];
    if (gameId === undefined) { Alert.alert('Engine unavailable', 'This game cannot be sent to the engine.'); return; }
    const disciplineCheck = validateEngineDisciplineId(engineDisciplineId);
    if (!disciplineCheck.ok) {
      Alert.alert('Unsupported discipline', disciplineCheck.error);
      return;
    }
    const cg = cgHeightInput.trim() ? Number(cgHeightInput) : null;
    const speed = targetSpeedInput.trim() ? Number(targetSpeedInput) : null;
    const redline = redlineInput.trim() ? Number(redlineInput) : null;
    const gears = gearCountInput.trim() ? Number(gearCountInput) : null;
    if (cgHeightInput.trim() && !Number.isFinite(cg)) { Alert.alert('Invalid CG height', 'CG height must be a finite number in meters, or left blank.'); return; }
    if (targetSpeedInput.trim() && !Number.isFinite(speed)) { Alert.alert('Invalid target speed', 'Target speed must be a finite number in kph, or left blank.'); return; }
    if (redlineInput.trim() && !Number.isFinite(redline)) { Alert.alert('Invalid redline', 'Redline must be a finite RPM value, or left blank.'); return; }
    if (gearCountInput.trim() && (!Number.isInteger(gears) || (gears !== 0 && (gears! < 2 || gears! > 8)))) {
      Alert.alert('Invalid gear count', 'Gear count must be blank (engine default 6), 0, or an integer from 2 to 8.');
      return;
    }
    try {
      const input = toEngineVehicleInput({
        mass: parsePhysicalNumber(vehicle.weight, 'weight'), frontWeightPercent: parsePhysicalNumber(vehicle.front, 'Front weight distribution'),
        wheelbase: parsePhysicalNumber(vehicle.wheelbase, 'Wheelbase'), track: parsePhysicalNumber(vehicle.track, 'Track width'),
        tireDiameter: parsePhysicalNumber(vehicle.tireDiameter, 'Tire diameter'), drivetrain: vehicle.drivetrain,
        adjustableAero: vehicle.adjustableAero === true, power: parsePhysicalNumber(vehicle.power, 'Power'), torque: parsePhysicalNumber(vehicle.torque, 'Torque'),
      }, vehicle.physicalInputUnits);
      intelligenceBusyRef.current = true;
      setIntelligenceBusy(true);
      setIntelligence(null);
      const requestId = ++intelligenceRequestIdRef.current;
      const result = await requestTuningIntelligence({
        game: gameId,
        discipline: disciplineCheck.id,
        vehicle: input,
        cgHeightM: cg !== null && Number.isFinite(cg) ? cg : null,
        targetSpeedKph: speed !== null && Number.isFinite(speed) ? speed : null,
        redlineRpm: redline !== null && Number.isFinite(redline) ? redline : null,
        gearCount: gears !== null && Number.isFinite(gears) ? gears : 0,
        upgradeCompatibility: 0,
        requireVerifiedSliders: true,
      });
      if (requestId !== intelligenceRequestIdRef.current) return;
      setIntelligence(result);
      if (!result.ok) {
        const title = result.status === 'invalid_request' ? 'Invalid request'
          : result.status === 'unavailable' ? 'Evidence insufficient'
            : 'Tuning intelligence unavailable';
        Alert.alert(title, result.error || result.rejectionReason || result.classificationReason || 'Request failed.');
      }
    } catch (error) {
      Alert.alert('Physical input validation failed', error instanceof Error ? error.message : 'Check the physical inputs and unit system.');
    } finally {
      intelligenceBusyRef.current = false;
      setIntelligenceBusy(false);
    }
  };
  const buildProvisionalInput = () => {
    if (!hasVehicle || vehicle.physicalInputSource !== 'user-entered' || !vehicle.physicalInputUnits) return null;
    if (vehicle.drivetrain === 'Unknown') return null;
    const required = {
      Weight: vehicle.weight, 'Front weight': vehicle.front, Power: vehicle.power, Torque: vehicle.torque,
      Wheelbase: vehicle.wheelbase, 'Track width': vehicle.track, 'Tire diameter': vehicle.tireDiameter,
    };
    if (Object.values(required).some(value => !value.trim())) return null;
    try {
      const input = toEngineVehicleInput({
        mass: parsePhysicalNumber(vehicle.weight, 'Weight'),
        frontWeightPercent: parsePhysicalNumber(vehicle.front, 'Front weight distribution'),
        wheelbase: parsePhysicalNumber(vehicle.wheelbase, 'Wheelbase'),
        track: parsePhysicalNumber(vehicle.track, 'Track width'),
        tireDiameter: parsePhysicalNumber(vehicle.tireDiameter, 'Tire diameter'),
        drivetrain: vehicle.drivetrain,
        adjustableAero: vehicle.adjustableAero === true,
        power: parsePhysicalNumber(vehicle.power, 'Power'),
        torque: parsePhysicalNumber(vehicle.torque, 'Torque'),
      }, vehicle.physicalInputUnits);
      return {
        massKg: input.mass_kg,
        frontWeightFraction: input.front_weight_fraction,
        wheelbaseM: input.wheelbase_m,
        trackM: input.track_m,
        tireDiameterM: input.tire_diameter_m,
        drivetrain: vehicle.drivetrain as 'FWD' | 'RWD' | 'AWD',
        powerKw: input.power_kw,
        torqueNm: input.torque_nm,
      };
    } catch { return null; }
  };
  const applyProvisionalResult = (nextStyle: StyleControls, baseline: ProvisionalSolution | null) => {
    const input = buildProvisionalInput();
    if (!input) {
      setProvisionalSolution(null);
      setProvisionalBaseline(null);
      setProvisionalDeltas([]);
      setProvisionalError('Enter mass, front weight %, drivetrain, power, torque, wheelbase, track, and tire diameter to run the provisional calculator. Blank fields stay blank — nothing is invented.');
      setCopyText('');
      return;
    }
    const result = composeProvisional(input, nextStyle);
    if (!result.ok) {
      setProvisionalSolution(null);
      setProvisionalDeltas([]);
      setProvisionalError(result.error);
      setCopyText('');
      return;
    }
    const nextBaseline = baseline ?? result.solution;
    setProvisionalBaseline(nextBaseline);
    setProvisionalSolution(result.solution);
    setProvisionalDeltas(diffProvisionalSolutions(nextBaseline, result.solution));
    setProvisionalError('');
    setCopyText(formatProvisionalCopy(result.solution, {
      manufacturer: vehicle.make, model: vehicle.model, game: vehicle.game, pi: vehicle.pi,
    }));
  };
  const recomputeProvisional = (nextStyle: StyleControls = styleControls, resetBaseline = false) => {
    applyProvisionalResult(nextStyle, resetBaseline ? null : provisionalBaseline);
  };
  const updateStyleControl = (key: keyof StyleControls, value: number) => {
    const next = { ...styleControls, [key]: value };
    setStyleControls(next);
    setStylePresetId('CUSTOM');
    applyProvisionalResult(next, provisionalBaseline);
  };
  const applyStylePreset = (id: StylePresetId) => {
    const preset = stylePresetById(id);
    if (!preset) return;
    setStylePresetId(id);
    setStyleControls(preset.style);
    applyProvisionalResult(preset.style, provisionalBaseline);
  };
  const shareCopyOutput = async () => {
    if (!copyText) { Alert.alert('Nothing to copy', 'Run the provisional calculator first.'); return; }
    try {
      await Share.share({ message: copyText, title: 'ATLAS provisional tune' });
    } catch (error) {
      Alert.alert('Share unavailable', error instanceof Error ? error.message : 'Select the text below and copy it manually.');
    }
  };
  const parsedManual = (): TuneValues | null => {
    const parsed: TuneValues = {};
    try {
      for (const [category, entries] of Object.entries(manualInputs)) {
        const converted = entries.map(text => {
          if (!text.trim()) return null;
          const value = Number(text);
          if (!Number.isFinite(value)) throw new Error(`${category} values must be finite numbers.`);
          return value;
        });
        if (converted.some(value => value !== null)) parsed[category] = converted;
      }
      return parsed;
    } catch (error) { Alert.alert('Check manual values', error instanceof Error ? error.message : 'Enter finite numeric values.'); return null; }
  };
  const saveTune = (forceNew = false) => {
    if (!hasVehicle) { Alert.alert('No vehicle', 'Create a vehicle profile before saving a setup.'); return; }
    const parsed = parsedManual();
    if (!parsed) return;
    const existing = forceNew ? null : tunes.find(item => item.id === activeTuneId && item.vehicleId === vehicle.id) || null;
    const draftTune = {
      vehicleId: vehicle.id, buildId: build.id, buildSignature: currentSignature,
      name: existing?.name || `${vehicle.make} ${vehicle.model} · ${discipline}`,
      game: vehicle.game, discipline, values: parsed, notes: existing?.notes || '',
      // Typed values remain user-entered. Preserve attached engine provenance instead of wiping it.
      evidence: existing?.evidence === 'engine_verified' || existing?.evidence === 'physical_analysis'
        ? existing.evidence
        : 'user_entered' as const,
      engineValues: existing?.engineValues ?? null,
      intelligenceSnapshot: existing?.intelligenceSnapshot ?? null,
    };
    const next = commitSetup(existing, draftTune, Date.now(), uid());
    setValues(parsed);
    setTunes(old => existing ? old.map(item => item.id === existing.id ? next : item) : [next, ...old]);
    setActiveTuneId(next.id);
    Alert.alert(existing ? 'Setup updated' : 'Setup saved', 'Typed fields stored as user-entered values. Attached engine provenance was preserved when present.');
  };
  const loadTune = (tune: Tune) => {
    const target = vehicles.find(item => item.id === tune.vehicleId);
    if (!target) { Alert.alert('Vehicle unavailable', 'The vehicle linked to this setup is no longer on this device.'); return; }
    const targetBuild = target.builds.find(item => item.id === tune.buildId);
    selectVehicle(target.id, true);
    if (targetBuild) updateVehicle(target.id, { activeBuildId: targetBuild.id });
    setValues({ ...tune.values });
    setManualInputs(Object.fromEntries(Object.entries(tune.values).map(([key, list]) => [key, list.map(value => value === null ? '' : String(value))])));
    setDiscipline(tune.discipline);
    setActiveTuneId(tune.id);
    setScreen('Tune');
    if (!targetBuild || buildSignature(targetBuild) !== tune.buildSignature) Alert.alert('Build record changed', 'This setup was saved against a different recorded upgrade list.');
  };
  const openExport = () => {
    setExportText(workspaceExport({ vehicles, tunes, sessions, preferences, selectedVehicleId: selectedVehicleId || null }));
    setExportOpen(true);
  };
  const importWorkspace = () => {
    let parsed: unknown;
    try { parsed = JSON.parse(importText); } catch { setImportError('The text is not valid JSON.'); Alert.alert('Import failed', 'The text is not valid JSON.'); return; }
    const result = parseWorkspaceDocument(parsed);
    if (!result.ok) { setImportError(result.error); Alert.alert('Import failed', result.error); return; }
    setImportError('');
    const importedVehicles = migrateVehicles(result.document.vehicles);
    const importedTunes = migrateTunes(result.document.tunes);
    const importedSessions = migrateSessions(result.document.sessions);
    Alert.alert('Replace local workspace?', `Import ${importedVehicles.length} vehicle profile(s), ${importedTunes.length} setup(s), and ${importedSessions.length} user-entered session(s). This replaces the current on-device workspace.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Replace local data', style: 'destructive', onPress: () => {
        setVehicles(importedVehicles);
        setTunes(importedTunes);
        setSessions(importedSessions);
        setSelectedVehicleId(importedVehicles.some(item => item.id === result.document.selectedVehicleId) ? result.document.selectedVehicleId || '' : importedVehicles[0]?.id || '');
        setPreferences(current => ({ ...current, ...(result.document.preferences as Partial<Preferences>), onboardingComplete: true }));
        clearDraft();
        setRecoveryMessage('Imported a local ATLAS workspace file.');
        setExportOpen(false);
        setImportText('');
        setScreen('Garage');
      } },
    ]);
  };
  const importOfflineCatalog = () => {
    let parsed: unknown;
    try { parsed = JSON.parse(catalogImportText); }
    catch { setCatalogImportError('The catalog text is not valid JSON.'); return; }
    const applied = importCatalogDocument(catalogLifecycle, vehicleCatalog, parsed);
    if (!applied.ok) {
      setCatalogImportError(applied.error);
      return;
    }
    setCatalogLifecycle(applied.lifecycle);
    setVehicleCatalog(applied.lifecycle.catalog);
    setCatalogImportText('');
    setCatalogImportError('');
    const report = applied.report;
    Alert.alert('Catalog imported', report.acceptedCount + ' record(s) added. ' + report.conflicts.length + ' conflicted record(s) were preserved for review; ' + report.reviewRequired.length + ' record(s) need review. The Garage was not modified.');
  };

  const recoverCatalogFromPreserved = () => {
    if (!catalogLifecycle.preservedRaw) {
      Alert.alert('No preserved catalog', 'There is no preserved catalog payload available for recovery.');
      return;
    }
    try {
      const parsed: unknown = JSON.parse(catalogLifecycle.preservedRaw);
      const recoveryLifecycle: CatalogLifecycle = {
        ...catalogLifecycle,
        status: catalogLifecycle.status === 'loading' ? 'failed' : catalogLifecycle.status,
      };
      const applied = importCatalogDocument(recoveryLifecycle, EMPTY_VEHICLE_CATALOG, parsed);
      if (!applied.ok) {
        setRecoveryMessage(applied.error);
        return;
      }
      setCatalogLifecycle(applied.lifecycle);
      setVehicleCatalog(applied.lifecycle.catalog);
      setRecoveryMessage('Recovered the preserved vehicle catalog into the active catalog.');
    } catch {
      setRecoveryMessage('The preserved vehicle catalog could not be parsed for recovery.');
    }
  };

  const resetWorkspace = () => Alert.alert('Erase local workspace?', 'This deletes vehicles, builds, setups, user-entered lap notes, and preferences stored by ATLAS on this device.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Erase', style: 'destructive', onPress: async () => {
      await AsyncStorage.removeItem(STORE_KEY);
      await AsyncStorage.removeItem(LEGACY_KEY);
      setPersistenceWritable(true);
      setVehicles([]); setSelectedVehicleId(''); setTunes([]); setSessions([]);
      clearDraft();
      setPreferences({ units: 'Metric', precision: 1, haptics: true, preferredGame: 'Forza Horizon 5', onboardingComplete: false, reducedMotion: false });
      setScreen('Garage');
    } },
  ]);

  const visibleVehicles = vehicles.filter(item => vehicleMatches(item, garageQuery, garageGame));
  const catalogResults = searchVehicleCatalog(vehicleCatalog, catalogQuery, { gameId: catalogGame });
  const visibleTunes = tunes.filter(item => setupMatches(item, `${vehicles.find(v => v.id === item.vehicleId)?.make || ''} ${vehicles.find(v => v.id === item.vehicleId)?.model || ''}`, setupQuery, setupGame, setupVehicle, setupDiscipline));
  const disciplineOptions = ['All', ...new Set(tunes.map(item => item.discipline).filter(Boolean))];
  const metricRows: [string, string][] = [
    ['GAME', vehicle.game], ['PERFORMANCE INDEX', vehicle.pi || '—'], ['CLASS', vehicle.className || '—'],
    [`WEIGHT (${labels.mass})`, displayPhysical(vehicle.weight, 'mass', vehicle.physicalInputUnits, preferences.units, preferences.precision)],
    ['FRONT WEIGHT', vehicle.front ? `${vehicle.front}%` : '—'], ['DRIVETRAIN', vehicle.drivetrain],
    [`POWER (${labels.power})`, displayPhysical(vehicle.power, 'power', vehicle.physicalInputUnits, preferences.units, preferences.precision)],
    [`TORQUE (${labels.torque})`, displayPhysical(vehicle.torque, 'torque', vehicle.physicalInputUnits, preferences.units, preferences.precision)],
    [`WHEELBASE (${labels.length})`, displayPhysical(vehicle.wheelbase, 'length', vehicle.physicalInputUnits, preferences.units, preferences.precision)],
    [`TRACK (${labels.length})`, displayPhysical(vehicle.track, 'length', vehicle.physicalInputUnits, preferences.units, preferences.precision)],
    [`TIRE DIAMETER (${labels.length})`, displayPhysical(vehicle.tireDiameter, 'length', vehicle.physicalInputUnits, preferences.units, preferences.precision)],
    ['ENGINE', vehicle.engineConfiguration || '—'], ['ASPIRATION', vehicle.aspiration || '—'], ['TIRES', vehicle.tireNote || '—'],
  ];
  const header = (eyebrow: string, heading: string, subtitle: string) => (
    <View style={styles.pageHeader}><Label>{eyebrow}</Label><AppText style={styles.pageTitle}>{heading}</AppText><AppText style={styles.pageSubtitle}>{subtitle}</AppText></View>
  );
  const verifiedAllowed = verifiedSolutionAllowed({
    available: engineCapabilities?.available, rangesVerified: engineCapabilities?.rangesVerified,
    gripStreet: engineCapabilities?.features?.grip_street_tune, catalogEvidence: engineCapabilities?.catalogEvidence,
  });
  const gameIdForVehicle = GAME_ID[vehicle.game];

  let body: React.ReactNode = null;
  if (!preferences.onboardingComplete) {
    body = <>
      {header('ATLAS-D.B.P', 'Local baseline', 'Choose the Forza title you work with most. Change it later in Settings. Nothing leaves this device.')}
      <Card><Label>Default game</Label><View style={styles.disciplineGrid}>{GAMES.map(game => <Chip key={game} title={game} selected={(preferences.preferredGame || 'Forza Horizon 5') === game} onPress={() => setPreferences(current => ({ ...current, preferredGame: game }))} />)}</View>
        <Notice>The embedded vehicle database is being populated from verified, redistributable sources. Until a record is verified, add your own vehicle profile. Unknown values stay blank.</Notice>
        <Button title="OPEN GARAGE" variant="primary" onPress={() => setPreferences(current => ({ ...current, onboardingComplete: true }))} /></Card>
    </>;
  } else if (screen === 'Garage') {
    body = <>
      {header('GARAGE', 'Vehicles', 'User-entered profiles, separated by game. The active vehicle feeds Build and Tune.')}
      <Card style={styles.heroCard}>
        {!hasVehicle ? <><AppText style={styles.heroName}>Garage is empty</AppText><AppText style={styles.pageSubtitle}>Create a profile from values you know. ATLAS does not insert a sample vehicle.</AppText>
          <View style={styles.buttonRow}><Button title="QUICK IDENTITY" variant="primary" onPress={() => openVehicleCreator('quick')} /><Button title="FULL PROFILE" onPress={() => openVehicleCreator('full')} /></View>
          {preferences.lastQuickIdentity ? <Button title={`REUSE ${preferences.lastQuickIdentity.make} ${preferences.lastQuickIdentity.model}`.toUpperCase()} onPress={reuseLastQuickVehicle} /> : null}</>
          : <><View style={styles.heroTop}><View style={styles.heroMonogram}><AppText style={styles.heroMonogramText}>{(vehicle.make || '?').slice(0, 1).toUpperCase()}</AppText></View>
            <View style={styles.heroIdentity}><Label>Active vehicle · user-entered</Label><AppText style={styles.heroName}>{vehicle.make} {vehicle.model}</AppText><AppText style={styles.pageSubtitle}>{vehicle.year || 'Year not recorded'} · {vehicle.game}</AppText></View>
            <View style={styles.classBadge}><AppText style={styles.classBadgeText}>{vehicle.pi || 'PI —'}</AppText></View></View>
            <View style={styles.heroMetrics}><Stat value={vehicle.drivetrain} label="Layout" /><Stat value={displayPhysical(vehicle.weight, 'mass', vehicle.physicalInputUnits, preferences.units, preferences.precision)} label="Weight" /><Stat value={vehicle.front ? `${vehicle.front}%` : '—'} label="Front" /></View>
            <View style={styles.buttonRow}><Button title="VEHICLE BUILD" onPress={() => setScreen('Build')} /><Button title="TUNE" variant="primary" onPress={() => setScreen('Tune')} /></View>
            <View style={styles.buttonRow}><Button title="QUICK IDENTITY" onPress={() => openVehicleCreator('quick')} /><Button title="ONE-TAP RETUNE" onPress={reuseLastQuickVehicle} /></View></>}
      </Card>
      <View style={styles.statsRow}><Stat value={String(vehicles.length).padStart(2, '0')} label="Vehicles" /><Stat value={String(tunes.length).padStart(2, '0')} label="Setups" /><Stat value={String(vehicles.reduce((count, item) => count + item.builds.length, 0)).padStart(2, '0')} label="Builds" /></View>
      <SectionTitle title="VEHICLE DATABASE" trailing={String(catalogResults.length) + ' MATCHES'} />
      <View style={styles.chipWrap}>
        {([{ id: 'FH5', label: 'HORIZON 5' }, { id: 'FH6', label: 'HORIZON 6' }, { id: 'FM2023', label: 'MOTORSPORT' }] as const).map(game => <Chip key={game.id} title={game.label} selected={catalogGame === game.id} onPress={() => setCatalogGame(game.id)} />)}
      </View>
      <TextInput accessibilityLabel="Search vehicle database" value={catalogQuery} onChangeText={setCatalogQuery} placeholder="Search manufacturer or model" placeholderTextColor={palette.muted} style={styles.input} />
      {catalogResults.length === 0 ? <Notice>No vehicle records are currently stored for {catalogGame}. Import a locally sourced catalog below. No placeholder vehicles or specifications are inserted.</Notice> : catalogResults.map(record => <Card key={record.id}>
        <View style={styles.heroTop}><View style={styles.heroIdentity}><Label>{record.gameId} · {record.recordStatus.replace(/_/g, ' ')}</Label><AppText style={styles.cardHeading}>{record.displayName.value || ((record.manufacturer.value || 'Unknown') + ' ' + (record.model.value || 'Vehicle'))}</AppText><AppText style={styles.smallMuted}>{record.modelYear.value ?? 'Year not verified'} · {record.category.value || 'Category unavailable'}</AppText></View></View>
        <View style={styles.heroMetrics}><Stat value={record.drivetrain.value || '—'} label="Layout" /><Stat value={record.powerKilowatts.value === null ? '—' : String(record.powerKilowatts.value)} label="kW" /><Stat value={record.massKilograms.value === null ? '—' : String(record.massKilograms.value)} label="kg" /></View>
        <View style={styles.stackBlock}>
          <AppText style={styles.micro}>FIELD EVIDENCE · IDENTITY {record.manufacturer.status} / {record.model.status} · YEAR {record.modelYear.status} · DRIVETRAIN {record.drivetrain.status} · POWER {record.powerKilowatts.status} · MASS {record.massKilograms.status}</AppText>
          {vehicleCatalog.sources.filter(source => {
            const fields = [record.manufacturer, record.model, record.modelYear, record.displayName, record.classification, record.category, record.dlc, record.engineConfiguration, record.displacementLitres, record.aspiration, record.drivetrain, record.powerKilowatts, record.torqueNewtonMetres, record.massKilograms, record.frontWeightFraction, record.cylinderCount, record.transmission, record.gearCount];
            return fields.some(field => field.sourceIds.includes(source.id));
          }).map(source => <AppText key={source.id} style={styles.smallMuted}>SOURCE · {source.title} · {source.publisher} · {source.license} · {source.retrievedAt}</AppText>)}
          {record.conflicts.length > 0 ? <Notice>CONFLICTED FIELDS · {record.conflicts.map(conflict => conflict.field).join(', ')}. Competing candidates are retained; this record is not promoted to verified.</Notice> : null}
          {record.notes.map((note, index) => <AppText key={record.id + '-note-' + index} style={styles.smallMuted}>{note}</AppText>)}
        </View>
      </Card>)}
      <Card><Label>Offline catalog import · schema 1</Label>
        <AppText style={styles.smallMuted}>Paste a JSON catalog containing sources and records. Imports are validated atomically and stored locally, separately from Garage profiles. Duplicate identities reject the batch; conflicted records remain marked for review.</AppText>
        <AppText style={styles.micro}>Restore status: {catalogLifecycle.status} · persistence {catalogLifecycle.persistenceEnabled ? 'enabled' : 'blocked'}</AppText>
        {catalogLifecycle.message ? <Notice>{catalogLifecycle.message}</Notice> : null}
        {catalogLifecycle.preservedRaw ? <Button title="RECOVER PRESERVED CATALOG" onPress={recoverCatalogFromPreserved} /> : null}
        <TextInput accessibilityLabel="Offline vehicle catalog JSON" value={catalogImportText} onChangeText={setCatalogImportText} multiline placeholder="Paste catalog JSON" placeholderTextColor={palette.muted} style={[styles.input, styles.exportBox]} />
        <Button title="VALIDATE AND IMPORT CATALOG" variant="primary" disabled={catalogLifecycle.status === 'loading' || !catalogImportText.trim()} onPress={importOfflineCatalog} />
        {catalogImportError ? <Notice>{catalogImportError}</Notice> : null}
        <AppText style={styles.micro}>{vehicleCatalog.records.length} locally stored record(s) · {vehicleCatalog.sources.length} source(s) · offline</AppText>
      </Card>

      <SectionTitle title="Filter" trailing={`${visibleVehicles.length} SHOWN`} />
      <TextInput accessibilityLabel="Search vehicles" value={garageQuery} onChangeText={setGarageQuery} placeholder="Search make, model, year, PI, drivetrain" placeholderTextColor={palette.muted} style={styles.input} />
      <View style={styles.chipWrap}><Chip title="All games" selected={garageGame === 'All'} onPress={() => setGarageGame('All')} />{GAMES.map(game => <Chip key={game} title={shortGame(game)} selected={garageGame === game} onPress={() => setGarageGame(game)} />)}</View>
      {visibleVehicles.map(item => <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: item.id === vehicle.id }} onPress={() => selectVehicle(item.id)} style={[styles.vehicleCard, item.id === vehicle.id && styles.vehicleCardActive]}>
        <View style={styles.vehicleMark}><AppText style={styles.vehicleMarkText}>{(item.make || '?').slice(0, 1).toUpperCase()}</AppText></View>
        <View style={styles.vehicleInfo}><AppText style={styles.vehicleName}>{item.make || 'Unnamed'} {item.model}</AppText><AppText style={styles.smallMuted}>{item.game} · {item.year || 'Year —'} · {item.drivetrain}</AppText></View>
        <AppText style={styles.vehicleState}>{item.id === vehicle.id ? 'ACTIVE' : 'SELECT'}</AppText>
      </Pressable>)}
      {vehicles.length > 0 && visibleVehicles.length === 0 ? <Notice>No profiles match this search and game filter.</Notice> : null}
      {hasVehicle ? <View style={styles.buttonRow}><Button title="EDIT" onPress={() => openVehicleEditor(vehicle)} /><Button title="DUPLICATE" onPress={duplicateVehicle} /><Button title="ADD" onPress={() => openVehicleCreator('quick')} /></View> : null}
      {hasVehicle ? <Button title="DELETE ACTIVE VEHICLE" variant="danger" onPress={deleteVehicle} /> : null}
      {hasVehicle ? <Button title="ADD VEHICLE" variant="primary" onPress={openVehicleCreator} /> : null}
      {recoveryMessage ? <Notice>{recoveryMessage}</Notice> : null}
    </>;
  } else if (screen === 'Build') {
    const categories = upgradeCategoriesFor(build.upgrades);
    body = <>
      {header('VEHICLE BUILD', 'Recorded configuration', 'These notes describe parts you record locally. They are not an in-game install confirmation or an official parts catalog.')}
      {!hasVehicle ? <Card><AppText style={styles.cardHeading}>No active vehicle</AppText><Button title="GO TO GARAGE" variant="primary" onPress={() => setScreen('Garage')} /></Card> : <>
        <Card><Label>Active vehicle</Label><AppText style={styles.cardHeading}>{vehicle.make} {vehicle.model}</AppText><AppText style={styles.smallMuted}>{vehicle.game} · {vehicle.drivetrain} · {vehicle.engineConfiguration || 'Engine configuration not recorded'} · {vehicle.aspiration || 'Aspiration not recorded'}</AppText>
          <View style={styles.dataGrid}>{metricRows.map(([key, value]) => <View key={key} style={styles.dataCell}><Label>{key}</Label><AppText style={styles.dataValue}>{value}</AppText></View>)}</View>
          <Button title="EDIT SPECIFICATIONS" compact onPress={() => openVehicleEditor(vehicle)} /></Card>
        <Card><View style={styles.rowBetween}><View><Label>Build configurations</Label><AppText style={styles.cardHeading}>{vehicle.builds.length} recorded</AppText></View>
          <Button title="NEW BUILD" compact onPress={() => {
            const next: BuildProfile = { id: uid(), name: `Build ${vehicle.builds.length + 1}`, upgrades: Object.fromEntries(Object.entries(build.upgrades).map(([key, list]) => [key, [...list]])), updatedAt: Date.now() };
            updateVehicle(vehicle.id, { builds: [...vehicle.builds, next], activeBuildId: next.id });
            clearDraft();
          }} /></View>
          <View style={styles.chipWrap}>{vehicle.builds.map(item => <Chip key={item.id} title={item.name} selected={item.id === build.id} onPress={() => { updateVehicle(vehicle.id, { activeBuildId: item.id }); clearDraft(); }} />)}</View>
          <Field label="Build name" value={build.name} onChangeText={name => updateBuild({ name })} />
          <AppText style={styles.smallMuted}>{selectedUpgrades} recorded parts · updated on this device</AppText>
          {vehicle.builds.length > 1 ? <Button title="DELETE THIS BUILD" variant="danger" onPress={() => Alert.alert('Delete build record?', 'Setups that pointed at this build will show a missing-build warning.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Delete', style: 'destructive', onPress: () => {
              const remaining = vehicle.builds.filter(item => item.id !== build.id);
              updateVehicle(vehicle.id, { builds: remaining, activeBuildId: remaining[0].id });
              clearDraft();
            } },
          ])} /> : null}
        </Card>
        {categories.map(category => {
          const preset = UPGRADE_CATEGORIES.find(item => item.id === category)?.items || [];
          const selected = build.upgrades[category] || [];
          const extras = selected.filter(item => !preset.includes(item));
          const items = [...preset, ...extras];
          return <Card key={category}><View style={styles.rowBetween}><AppText style={styles.cardHeading}>{category}</AppText><AppText style={styles.micro}>{selected.length} RECORDED</AppText></View>
            <View style={styles.upgradeGrid}>{items.map(item => {
              const on = selected.includes(item);
              return <Pressable key={item} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => {
                const next = on ? selected.filter(value => value !== item) : [...selected, item];
                updateBuild({ upgrades: { ...build.upgrades, [category]: next } });
              }} style={[styles.upgradeOption, on && styles.upgradeOptionSelected]}>
                <AppText style={[styles.upgradeCheck, on && styles.upgradeCheckSelected]}>{on ? '✓' : '+'}</AppText>
                <AppText style={styles.upgradeLabel}>{item}</AppText>
              </Pressable>;
            })}</View>
            <View style={styles.buttonRow}><TextInput accessibilityLabel={`Custom part for ${category}`} value={customPart[category] || ''} onChangeText={text => setCustomPart(old => ({ ...old, [category]: text }))} placeholder="Add a user-entered part note" placeholderTextColor={palette.muted} style={[styles.input, { flex: 1 }]} />
              <Button title="ADD" compact onPress={() => {
                const name = (customPart[category] || '').trim();
                if (!name || selected.includes(name)) return;
                updateBuild({ upgrades: { ...build.upgrades, [category]: [...selected, name] } });
                setCustomPart(old => ({ ...old, [category]: '' }));
              }} /></View>
          </Card>;
        })}
        <Button title="CONTINUE TO TUNE" variant="primary" onPress={() => setScreen('Tune')} />
        <Notice>USER-ENTERED BUILD · Checklist labels are local organization, not verified compatibility. The engine call does not receive this parts list.</Notice>
      </>}
    </>;
  } else if (screen === 'Tune') {
    const savedForBuild = tunes.filter(item => item.vehicleId === vehicle.id && item.buildId === build.id);
    body = <>
      {header('TUNE', 'Workspace', '1 Vehicle  2 Specifications  3 Recorded build  4 Discipline label  5 Your values  6 Engine, when verified  7 Review  8 Save')}
      {!hasVehicle ? <Card><AppText style={styles.cardHeading}>Select a vehicle in Garage</AppText><Button title="OPEN GARAGE" variant="primary" onPress={() => setScreen('Garage')} /></Card> : <>
        <Card><Label>Vehicle and build</Label><AppText style={styles.cardHeading}>{vehicle.make} {vehicle.model}</AppText>
          <AppText style={styles.smallMuted}>{vehicle.game} · {build.name} · {selectedUpgrades} recorded parts · {vehicle.physicalInputUnits || 'units not recorded'}</AppText>
          <View style={styles.buttonRow}><Button title="SPECIFICATIONS" compact stretch onPress={() => openVehicleEditor(vehicle)} /><Button title="BUILD" compact stretch onPress={() => setScreen('Build')} /></View>
          <Label>Setup organization label</Label>
          <View style={styles.disciplineGrid}>{disciplines.map(item => <Chip key={item} title={item} selected={discipline === item} onPress={() => {
            setDiscipline(item);
            const mapped = mapUiDisciplineToEngine(item);
            if (mapped.ok) setEngineDisciplineId(mapped.engineId);
            else Alert.alert('Unsupported discipline', mapped.error);
          }} />)}</View>
          <Label>Engine discipline objective</Label>
          <View style={styles.disciplineGrid}>{ENGINE_DISCIPLINES.map(item => <Chip key={item.id} title={item.label} selected={engineDisciplineId === item.id} onPress={() => setEngineDisciplineId(item.id)} />)}</View>
          <AppText style={styles.smallMuted}>Organization labels stay local and map exhaustively onto engine discipline IDs. Unknown labels are rejected — they never silently become circuit. Neither invents a verified Forza game mode.</AppText>
        </Card>
        <Card><View style={styles.rowBetween}><AppText style={styles.cardHeading}>Tuning intelligence</AppText><AppText style={styles.pillTag}>ABI v3</AppText></View>
          <Notice>PRIMARY PATH · Physical SI analysis runs locally. Game-slider recommendations stay evidence-gated until verified ranges exist. Missing evidence is reported, never invented. Physical analysis is never labeled as a verified game recommendation.</Notice>
          <Notice>FORMULA STATUS · Engine outputs match documented SI relationships and unit tests. Those tests prove implementation fidelity, not real-world vehicle validation or verified Forza calibration.</Notice>
          <Notice>OPTIONAL ASSUMPTIONS · Leave blank when unknown. Blank fields are not treated as verified vehicle specifications. The engine may apply its own documented defaults only when an optional field is omitted.</Notice>
          <Label>Optional CG height (m) · user-entered assumption · required for brake load-transfer</Label>
          <TextInput accessibilityLabel="CG height meters" value={cgHeightInput} onChangeText={setCgHeightInput} placeholder="leave blank if unknown" placeholderTextColor={palette.muted} keyboardType="decimal-pad" style={styles.input} />
          <Label>Optional target speed (kph) · user-entered assumption · gearing / aero</Label>
          <TextInput accessibilityLabel="Target speed kph" value={targetSpeedInput} onChangeText={setTargetSpeedInput} placeholder="leave blank if unknown" placeholderTextColor={palette.muted} keyboardType="decimal-pad" style={styles.input} />
          <Label>Optional redline (rpm) · user-entered assumption</Label>
          <TextInput accessibilityLabel="Redline rpm" value={redlineInput} onChangeText={setRedlineInput} placeholder="leave blank if unknown" placeholderTextColor={palette.muted} keyboardType="decimal-pad" style={styles.input} />
          <Label>Optional gear count · blank or 0 uses engine default (6); valid explicit values are 2–8</Label>
          <TextInput accessibilityLabel="Gear count" value={gearCountInput} onChangeText={setGearCountInput} placeholder="leave blank for engine default" placeholderTextColor={palette.muted} keyboardType="number-pad" style={styles.input} />
          <Button title={intelligenceBusy ? 'ANALYZING…' : 'REQUEST PHYSICAL ANALYSIS'} variant="primary" disabled={intelligenceBusy} onPress={runTuningIntelligence} />
          {intelligence ? <View style={styles.engineResults}>
            <AppText style={styles.parameterName}>Status: {intelligence.status} · classification: {intelligence.classification}</AppText>
            <AppText style={styles.smallMuted}>Ranges verified: {intelligence.rangesVerified ? 'yes' : 'no'} · physical analysis: {intelligence.physicalAnalysisComplete ? 'complete' : 'incomplete'}</AppText>
            {intelligence.classificationReason ? <AppText style={styles.micro}>{intelligence.classificationReason}</AppText> : null}
            <AppText style={styles.smallMuted}>{intelligence.summary || intelligence.error || intelligence.rejectionReason}</AppText>
            {intelligence.classification === 'physical_analysis_only' ? <Notice>PHYSICAL ANALYSIS ONLY · These results are SI engineering calculations, not verified Forza slider recommendations.</Notice> : null}
            {intelligence.classification === 'evidence_insufficient' ? <Notice>EVIDENCE INSUFFICIENT · Actionable game recommendations are blocked until verified ranges exist.</Notice> : null}
            {intelligence.warnings.map((warning, index) => <Notice key={`iw-${index}`}>{warning}</Notice>)}
            {compareIntelligenceParameters(intelligence).length > 0 ? <>
              <AppText style={styles.parameterName}>Baseline → proposed</AppText>
              {compareIntelligenceParameters(intelligence).map(delta => <View key={delta.id} style={styles.dataRow}>
                <AppText style={styles.smallMuted}>{delta.id}</AppText>
                <AppText style={styles.dataValue}>{delta.from} → {delta.to}</AppText>
              </View>)}
            </> : null}
            {intelligence.parameters.map(parameter => <View key={parameter.id} style={styles.stackBlock}>
              <View style={styles.rowBetween}>
                <AppText style={styles.parameterName}>{parameter.id}</AppText>
                <AppText style={styles.pillTag}>{parameter.availability}</AppText>
              </View>
              <AppText style={styles.smallMuted}>Current: {parameter.current === null ? '—' : String(parameter.current)} · Proposed: {parameter.proposed === null ? '—' : String(parameter.proposed)} {parameter.unit}</AppText>
              <AppText style={styles.micro}>Evidence: {parameter.evidence} · Confidence: {parameter.confidence}</AppText>
              {parameter.explanation ? <AppText style={styles.smallMuted}>{parameter.explanation}</AppText> : null}
              {parameter.expectedEffect ? <AppText style={styles.smallMuted}>Effect: {parameter.expectedEffect}</AppText> : null}
              {parameter.tradeOffs && parameter.tradeOffs !== parameter.expectedEffect ? <AppText style={styles.smallMuted}>Trade-offs: {parameter.tradeOffs}</AppText> : null}
              {parameter.assumptions ? <AppText style={styles.micro}>{parameter.assumptions}</AppText> : null}
              {parameter.missingEvidence ? <AppText style={styles.micro}>Missing: {parameter.missingEvidence}</AppText> : null}
              {parameter.warning ? <Notice>{parameter.warning}</Notice> : null}
            </View>)}
            {intelligence.ok && intelligence.parameters.some(p => p.proposed !== null) ? <Button title="SAVE INTELLIGENCE SNAPSHOT" onPress={() => {
              const disciplineCheck = validateEngineDisciplineId(engineDisciplineId);
              if (!disciplineCheck.ok) {
                Alert.alert('Unsupported discipline', disciplineCheck.error);
                return;
              }
              const now = Date.now();
              const snapshot = buildIntelligenceSnapshot({
                game: vehicle.game,
                vehicleId: vehicle.id,
                buildId: build.id,
                disciplineLabel: discipline,
                engineDisciplineId: disciplineCheck.id,
                view: intelligence,
                assumptions: {
                  cg_height_m: cgHeightInput.trim() || null,
                  target_speed_kph: targetSpeedInput.trim() || null,
                  redline_rpm: redlineInput.trim() || null,
                  gear_count: gearCountInput.trim() || null,
                  cg_height_m_provenance: cgHeightInput.trim() ? 'user_entered' : 'unset',
                  target_speed_kph_provenance: targetSpeedInput.trim() ? 'user_entered' : 'unset',
                  redline_rpm_provenance: redlineInput.trim() ? 'user_entered' : 'unset',
                  gear_count_provenance: gearCountInput.trim() ? 'user_entered' : 'engine_default_when_zero',
                  require_verified_sliders: true,
                  classification: intelligence.classification,
                  classification_reason: intelligence.classificationReason || null,
                },
                calculatedAt: now,
                engineVersion: intelligence.engineVersion || ENGINE_SOURCE_VERSION,
                abiVersion: ENGINE_ABI_VERSION,
              });
              const values = engineValuesFromSnapshot(snapshot);
              const next = commitSetup(null, {
                vehicleId: vehicle.id, buildId: build.id, buildSignature: currentSignature,
                name: `${vehicle.make} ${vehicle.model} · Intelligence`, game: vehicle.game, discipline,
                values: {},
                notes: `Phase 5 intelligence snapshot (${intelligence.classification}). Typed fields were not overwritten.`,
                evidence: intelligence.classification === 'verified_game_recommendation' ? 'engine_verified' : 'physical_analysis',
                engineValues: values,
                intelligenceSnapshot: snapshot,
              }, now, uid());
              setTunes(old => [next, ...old]);
              Alert.alert('Snapshot saved', 'Stored with versioned intelligence provenance. Typed fields were not overwritten.');
            }} /> : null}
          </View> : null}
        </Card>
        <Card>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1 }}>
              <AppText style={styles.cardHeading}>Unconfirmed tools</AppText>
              <AppText style={styles.smallMuted}>Provisional fixture calculator, chassis balance rig, and native fixture composer. Collapsed by default because verified Forza ranges are not present.</AppText>
            </View>
            <AppText style={styles.pillTag}>SECONDARY</AppText>
          </View>
          <Button
            title={showUnconfirmedTools ? 'HIDE UNCONFIRMED TOOLS' : 'SHOW UNCONFIRMED TOOLS'}
            onPress={() => setShowUnconfirmedTools(current => !current)}
          />
          {!showUnconfirmedTools ? <Notice>Use Tuning intelligence above for physical SI analysis. Open unconfirmed tools only when you need labeled fixture exploration — never as verified game recommendations.</Notice> : null}
        </Card>
        {showUnconfirmedTools ? <>
        <Card><View style={styles.rowBetween}><AppText style={styles.cardHeading}>Provisional calculator</AppText><AppText style={styles.pillTag}>UNCONFIRMED FIXTURE</AppText></View>
          <Notice>PROVISIONAL PATH · Returns labeled unconfirmed_fixture numbers while RANGE_REGISTRY has no verified data. Never treat these as confirmed game settings or real-car guidance.</Notice>
          <AppText style={styles.smallMuted}>Verified production path open for {GAME_ID[vehicle.game] || '—'}: {gameIdForVehicle && isVerifiedProductionPathOpen(gameIdForVehicle) ? 'yes' : 'no (gated)'} · Registry tire_pressure verified: {isProductionRangeVerified('FH5', 'tire_pressure') || isProductionRangeVerified('FH6', 'tire_pressure') || isProductionRangeVerified('FM2023', 'tire_pressure') ? 'some' : 'none'}</AppText>
          <Button title="RUN / RESET PROVISIONAL BASELINE" onPress={() => recomputeProvisional(styleControls, true)} />
          <Label>Style / balance controls · model is transparent</Label>
          {STYLE_SLIDERS.map(slider => <View key={slider.key} style={styles.parameterRow}>
            <View style={styles.parameterInfo}>
              <AppText style={styles.parameterName}>{slider.label}</AppText>
              <AppText style={styles.micro}>{slider.min} … {slider.max} · now {styleControls[slider.key]}</AppText>
            </View>
            <View style={styles.buttonRow}>
              <Button title="−" compact onPress={() => updateStyleControl(slider.key, nudgeStyle(styleControls[slider.key], slider.step, slider.min, slider.max, -1))} />
              <Button title="+" compact onPress={() => updateStyleControl(slider.key, nudgeStyle(styleControls[slider.key], slider.step, slider.min, slider.max, 1))} />
            </View>
          </View>)}
          <Button title="RESET STYLE TO NEUTRAL" onPress={() => { setStylePresetId('NEUTRAL'); setStyleControls(DEFAULT_STYLE_CONTROLS); recomputeProvisional(DEFAULT_STYLE_CONTROLS, true); }} />
          <Label>Style presets · change StyleControls only</Label>
          <AppText style={styles.smallMuted}>Adapted from FORZALAB preset chips. These do not invent lap times, PI deltas, parts lists, or tire compounds.</AppText>
          <View style={styles.chipWrap}>
            {STYLE_PRESETS.map(preset => (
              <Chip key={preset.id} title={preset.label} selected={stylePresetId === preset.id} onPress={() => applyStylePreset(preset.id)} />
            ))}
            {stylePresetId === 'CUSTOM' ? <Chip title="CUSTOM" selected onPress={() => undefined} /> : null}
          </View>
          {stylePresetId !== 'CUSTOM' && stylePresetById(stylePresetId) ? <AppText style={styles.micro}>{stylePresetById(stylePresetId)!.note}</AppText> : null}
          {provisionalError ? <Notice>{provisionalError}</Notice> : null}
          {provisionalSolution ? <View style={styles.engineResults}>
            <AppText style={styles.parameterName}>Provisional output · evidence: {provisionalSolution.evidence}</AppText>
            <AppText style={styles.smallMuted}>{provisionalSolution.message}</AppText>
            {provisionalSolution.ordered.map(item => <View key={item.key} style={styles.dataRow}>
              <AppText style={styles.smallMuted}>{item.category} · {item.menuLabel}</AppText>
              <AppText style={styles.dataValue}>{item.increment !== null && item.raw !== item.stepped ? `${item.stepped} (raw ${item.raw.toFixed(2)}, step ${item.increment})` : String(item.stepped)} · {item.evidence}</AppText>
            </View>)}
            <AppText style={styles.parameterName}>{provisionalSolution.gearing.message}</AppText>
            <AppText style={styles.smallMuted}>Gearing evidence: {provisionalSolution.gearing.evidence}</AppText>
            {provisionalDeltas.length > 0 ? <>
              <AppText style={styles.parameterName}>Changed vs baseline</AppText>
              {provisionalDeltas.map(delta => <View key={delta.key} style={styles.dataRow}>
                <AppText style={styles.smallMuted}>{delta.menuLabel}</AppText>
                <AppText style={styles.dataValue}>{delta.from} → {delta.to} ({delta.delta > 0 ? '+' : ''}{delta.delta}) · {delta.evidence}</AppText>
              </View>)}
            </> : <AppText style={styles.smallMuted}>No parameter deltas vs baseline yet. Adjust a style control to recompute.</AppText>}
            {provisionalSolution.notes.map((note, index) => <AppText key={`note-${index}`} style={styles.smallMuted}>{note}</AppText>)}
          </View> : null}
          <Label>One-tap copy · Forza menu order</Label>
          <Button title="SHARE / COPY PROVISIONAL TUNE" disabled={!copyText} onPress={shareCopyOutput} />
          {copyText ? <TextInput accessibilityLabel="Provisional tune copy block" value={copyText} editable={false} multiline selectTextOnFocus style={[styles.input, styles.exportBox]} /> : null}
        </Card>
        {(() => {
          const frontPct = (() => {
            try { return vehicle.front.trim() ? parsePhysicalNumber(vehicle.front, 'Front') : null; } catch { return null; }
          })();
          const rig = buildChassisRigModel({
            drivetrain: vehicle.drivetrain,
            frontWeightPercent: frontPct,
            massLabel: displayPhysical(vehicle.weight, 'mass', vehicle.physicalInputUnits, preferences.units, preferences.precision),
            powerLabel: displayPhysical(vehicle.power, 'power', vehicle.physicalInputUnits, preferences.units, preferences.precision),
            torqueLabel: displayPhysical(vehicle.torque, 'torque', vehicle.physicalInputUnits, preferences.units, preferences.precision),
          }, provisionalSolution, PARSER.available);
          return <Card>
            <View style={styles.rowBetween}><AppText style={styles.cardHeading}>Chassis & balance rig</AppText><AppText style={styles.pillTag}>ATLAS ADAPTATION</AppText></View>
            <Notice>FROM FORZALAB PROTOTYPE · Kept: chassis visualization, balance index, style chips, tune sheet. Removed: bundled car catalog, 15-row lap benchmarks, UDP/WebSocket bridge, fake 0–60 / sector times, invented PI gains.</Notice>
            <AppText style={styles.parameterName}>{rig.source.label}</AppText>
            <AppText style={styles.smallMuted}>Evidence: {rig.source.evidence} · {rig.drivetrain} · front {rig.frontWeightPercent === null ? '—' : `${rig.frontWeightPercent}%`}</AppText>
            <View style={styles.dataRow}><AppText style={styles.smallMuted}>Mass</AppText><AppText style={styles.dataValue}>{rig.massLabel}</AppText></View>
            <View style={styles.dataRow}><AppText style={styles.smallMuted}>Power</AppText><AppText style={styles.dataValue}>{rig.powerLabel}</AppText></View>
            <View style={styles.dataRow}><AppText style={styles.smallMuted}>Torque</AppText><AppText style={styles.dataValue}>{rig.torqueLabel}</AppText></View>
            {rig.springs ? <View style={styles.dataRow}><AppText style={styles.smallMuted}>Springs F / R</AppText><AppText style={styles.dataValue}>{rig.springs.front} / {rig.springs.rear} · {rig.springs.evidence}</AppText></View> : null}
            {rig.arbs ? <View style={styles.dataRow}><AppText style={styles.smallMuted}>ARB F / R</AppText><AppText style={styles.dataValue}>{rig.arbs.front} / {rig.arbs.rear} · {rig.arbs.evidence}</AppText></View> : null}
            {rig.corners ? <View style={styles.stackBlock}>
              <AppText style={styles.parameterName}>Corner callouts · {rig.corners.evidence}</AppText>
              <View style={styles.dataRow}><AppText style={styles.smallMuted}>FL camber</AppText><AppText style={styles.dataValue}>{rig.corners.fl}</AppText></View>
              <View style={styles.dataRow}><AppText style={styles.smallMuted}>FR pressure</AppText><AppText style={styles.dataValue}>{rig.corners.fr}</AppText></View>
              <View style={styles.dataRow}><AppText style={styles.smallMuted}>RL camber</AppText><AppText style={styles.dataValue}>{rig.corners.rl}</AppText></View>
              <View style={styles.dataRow}><AppText style={styles.smallMuted}>RR pressure</AppText><AppText style={styles.dataValue}>{rig.corners.rr}</AppText></View>
            </View> : <AppText style={styles.smallMuted}>Run the provisional calculator to fill fixture corner callouts.</AppText>}
            {rig.balance ? <View style={styles.stackBlock}>
              <AppText style={styles.parameterName}>Balance · {rig.balance.evidence}</AppText>
              <AppText style={styles.cardHeading}>{rig.balance.text}</AppText>
              <View style={styles.balanceTrack}>
                <View style={[styles.balanceMarker, { left: `${rig.balance.markerPercent}%` }]} />
              </View>
              <View style={styles.rowBetween}>
                <AppText style={[styles.micro, { color: palette.red }]}>UNDERSTEER</AppText>
                <AppText style={[styles.micro, { color: palette.silver }]}>OVERSTEER</AppText>
              </View>
              <AppText style={styles.smallMuted}>{rig.balance.formulaNote}</AppText>
            </View> : null}
            <AppText style={styles.parameterName}>{rig.gearingNote}</AppText>
            {rig.notes.map((note, index) => <AppText key={`rig-note-${index}`} style={styles.smallMuted}>{note}</AppText>)}
          </Card>;
        })()}
        </> : null}
        <Card><View style={styles.rowBetween}><AppText style={styles.cardHeading}>Native engine</AppText><AppText style={styles.pillTag}>{engineCapabilities?.available ? 'MODULE LOADED' : 'UNAVAILABLE'}</AppText></View>
          <AppText style={styles.smallMuted}>{engineCapabilities?.available ? `Runtime ${engineCapabilities.engineVersion || 'version unread'} · ABI ${engineCapabilities.abiVersion ?? '—'} · source contract ${ENGINE_SOURCE_VERSION}` : engineCapabilities?.error || 'Checking the local module…'}</AppText>
          <AppText style={styles.smallMuted}>Grip-Street feature: {engineCapabilities?.features?.grip_street_tune ? 'reported' : 'not reported'} · Verified ranges: {engineCapabilities?.rangesVerified ? 'yes' : 'no'} · Catalog lookup: {engineCapabilities?.features?.catalog_lookup ? 'reported' : 'not in this ABI'} · Catalog evidence: {engineCapabilities?.catalogEvidence === 2 ? 'verified' : engineCapabilities?.catalogEvidence === 1 ? 'unconfirmed fixture' : 'missing'} · Count: {engineCapabilities?.catalogCount ?? '—'}</AppText>
          <AppText style={styles.smallMuted}>Native gearing/aero solvers exist with unsupported calibration — they are not presented as recommendations. Lap analytics is not in the ABI.</AppText>
          {!verifiedAllowed ? <Notice>VERIFIED SOLUTION WITHHELD · No production-verified ranges exist for this game. Composition is refused by the engine. Open Unconfirmed tools only for labeled fixture exploration.</Notice> : <Notice>Verified-range composition is allowed. Output is engine data, separate from values you type.</Notice>}
          <Button title={engineBusy ? 'CALCULATING…' : 'RUN VERIFIED-RANGE COMPOSITION'} variant="primary" disabled={engineBusy || !verifiedAllowed} onPress={() => runEngine(true)} />
          {showUnconfirmedTools ? <Button title="EXERCISE NATIVE FIXTURE COMPOSER" disabled={engineBusy || !engineCapabilities?.available} onPress={() => runEngine(false)} /> : null}
          {engineSolution ? <View style={styles.engineResults}>
            <AppText style={styles.parameterName}>{engineMode === 'fixture' ? 'Native fixture composer output' : 'Verified-range request'}</AppText>
            <AppText style={styles.smallMuted}>{engineSolution.success ? `Evidence: ${engineSolution.rangeEvidenceStatus || 'not reported'}` : `Engine response: ${engineSolution.error || 'failed'}`}</AppText>
            {engineSolution.success && engineSolution.values ? Object.entries(engineSolution.values).map(([key, value]) => <View key={key} style={styles.dataRow}><AppText style={styles.smallMuted}>{key}</AppText><AppText style={styles.dataValue}>{String(value)}</AppText></View>) : null}
            {engineSolution.notes ? <AppText style={styles.smallMuted}>{engineSolution.notes}</AppText> : null}
            <AppText style={styles.smallMuted}>{engineMode === 'fixture' ? 'Native fixture numbers are not verified game data and are not copied into the fields below.' : 'Verified engine numbers stay in this panel until you save them as their own setup. They are not copied into the fields below.'}</AppText>
            {engineMode === 'verified' && engineSolution.success && engineSolution.values && verifiedAllowed ? <Button title="SAVE VERIFIED ENGINE SOLUTION" onPress={() => {
              if (!engineSolution.values) return;
              const next = commitSetup(null, {
                vehicleId: vehicle.id, buildId: build.id, buildSignature: currentSignature,
                name: `${vehicle.make} ${vehicle.model} · Grip-Street`, game: vehicle.game, discipline: 'Grip-Street',
                values: {}, notes: 'Saved from a verified-range engine call. Typed setup fields were not replaced.',
                evidence: 'engine_verified', engineValues: engineSolution.values,
              }, Date.now(), uid());
              setTunes(old => [next, ...old]);
              Alert.alert('Verified solution saved', 'Stored separately from user-entered fields.');
            }} /> : null}
          </View> : null}
        </Card>
        <SectionTitle title="Your values" trailing="9 CATEGORIES" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRail}>
          {TABS.map(tab => <Pressable key={tab} accessibilityRole="tab" accessibilityState={{ selected: tuneTab === tab }} onPress={() => setTuneTab(tab)} style={[styles.tuneTab, tuneTab === tab && styles.tuneTabActive]}><AppText style={[styles.tuneTabText, tuneTab === tab && styles.tuneTabTextActive]}>{tab.toUpperCase()}</AppText></Pressable>)}
        </ScrollView>
        <Card><View style={styles.rowBetween}><View><AppText style={styles.cardHeading}>{tuneTab}</AppText><AppText style={styles.smallMuted}>User-entered · unit and range not verified</AppText></View>
          <Button title="CLEAR" compact onPress={() => { setManualInputs(old => ({ ...old, [tuneTab]: [] })); setValues(old => { const next = { ...old }; delete next[tuneTab]; return next; }); }} /></View>
          {tuneTab === 'Gearing' ? <Notice>GEARING — NOT YET CALIBRATED · The gearing solver is not surfaced. Leave blanks or type your own notes. Absence is intentional, not a silent omission.</Notice> : null}
          {(PARAMS[tuneTab] || []).map((parameter, index) => <View key={parameter} style={styles.parameterRow}>
            <View style={styles.parameterInfo}><AppText style={styles.parameterName}>{parameter}</AppText><AppText style={styles.micro}>{tuneTab === 'Gearing' ? 'Not yet calibrated' : 'No official slider range'}</AppText></View>
            <TextInput accessibilityLabel={parameter} value={manualInputs[tuneTab]?.[index] || ''} onChangeText={text => setManualInputs(old => { const next = [...(old[tuneTab] || [])]; next[index] = text; return { ...old, [tuneTab]: next }; })} placeholder="—" placeholderTextColor={palette.muted} keyboardType="decimal-pad" style={styles.manualValueInput} />
          </View>)}
          <Notice>Values you type are saved as your notes. They are not checked against a game slider and they are not engine recommendations.</Notice>
        </Card>
        <Card><Label>{activeTuneId ? 'Update the open setup' : 'Save a new setup'}</Label>
          <Button title={activeTuneId ? 'UPDATE SETUP' : 'SAVE SETUP'} variant="primary" onPress={() => saveTune(false)} />
          {activeTuneId ? <Button title="SAVE AS NEW SETUP" onPress={() => saveTune(true)} /> : null}
          <Button title={`SETUPS FOR THIS BUILD (${savedForBuild.length})`} onPress={() => setScreen('Setups')} />
        </Card>
      </>}
    </>;
  } else if (screen === 'Compare') {
    const selectedVehicles = compareIds.map(id => vehicles.find(item => item.id === id)).filter(Boolean) as Vehicle[];
    const buildChoices = vehicles.flatMap(item => item.builds.map(entry => ({ key: `${item.id}::${entry.id}`, vehicle: item, build: entry })));
    const selectedBuilds = compareBuildKeys.map(key => buildChoices.find(item => item.key === key)).filter(Boolean) as typeof buildChoices;
    const selectedSetups = compareSetupIds.map(id => tunes.find(item => item.id === id)).filter(Boolean) as Tune[];
    const pair = selectedVehicles.length >= 2 ? selectedVehicles : null;
    body = <>
      {header('COMPARE', 'Recorded differences', 'Facts you stored, and engine output only when a setup actually has it. No lap-time or handling prediction.')}
      <View style={styles.chipWrap}>
        <Chip title="Vehicles" selected={compareMode === 'vehicles'} onPress={() => setCompareMode('vehicles')} />
        <Chip title="Builds" selected={compareMode === 'builds'} onPress={() => setCompareMode('builds')} />
        <Chip title="Setups" selected={compareMode === 'setups'} onPress={() => setCompareMode('setups')} />
        <Chip title="Revisions" selected={compareMode === 'revisions'} onPress={() => setCompareMode('revisions')} />
      </View>
      {compareMode === 'vehicles' ? <Card><Label>Select up to four vehicles</Label>
        {vehicles.length === 0 ? <AppText style={styles.smallMuted}>The garage is empty.</AppText> : vehicles.map(item => <Pressable key={item.id} accessibilityRole="checkbox" accessibilityState={{ checked: compareIds.includes(item.id) }} accessibilityLabel={`${item.make} ${item.model}`} onPress={() => setCompareIds(toggleSelection(compareIds, item.id, 4))} style={[styles.compareSelect, compareIds.includes(item.id) && styles.vehicleCardActive]}>
          <AppText style={styles.upgradeCheck}>{compareIds.includes(item.id) ? '✓' : '○'}</AppText>
          <View style={styles.vehicleInfo}><AppText style={styles.vehicleName}>{item.make} {item.model}</AppText><AppText style={styles.smallMuted}>{item.game} · {item.drivetrain}</AppText></View>
        </Pressable>)}
        {selectedVehicles.map((item, index) => <View key={item.id} style={styles.stackBlock}><AppText style={styles.cardHeading}>{String.fromCharCode(65 + index)} · {item.make} {item.model}</AppText>
          {[['Game', item.game], ['Drivetrain', item.drivetrain], ['Weight', displayPhysical(item.weight, 'mass', item.physicalInputUnits, preferences.units, preferences.precision)], ['Front', item.front ? `${item.front}%` : '—'], ['Power', displayPhysical(item.power, 'power', item.physicalInputUnits, preferences.units, preferences.precision)], ['Torque', displayPhysical(item.torque, 'torque', item.physicalInputUnits, preferences.units, preferences.precision)], ['Engine', item.engineConfiguration || '—'], ['Aspiration', item.aspiration || '—'], ['Active build', activeBuild(item).name]].map(([key, value]) => <View key={key} style={styles.dataRow}><AppText style={styles.smallMuted}>{key}</AppText><AppText style={styles.dataValue}>{value}</AppText></View>)}
        </View>)}
        {pair ? <View style={styles.stackBlock}><Label>B − A · user-entered physical values</Label>
          {([['Weight', 'weight', 'mass'], ['Power', 'power', 'power'], ['Torque', 'torque', 'torque'], ['Wheelbase', 'wheelbase', 'length']] as const).map(([title, field, kind]) => {
            const left = physicalValueInUnits(pair[0][field], kind, pair[0].physicalInputUnits, preferences.units);
            const right = physicalValueInUnits(pair[1][field], kind, pair[1].physicalInputUnits, preferences.units);
            const unit = kind === 'mass' ? labels.mass : kind === 'power' ? labels.power : kind === 'torque' ? labels.torque : labels.length;
            const text = left === null || right === null ? 'Missing value or source units' : `${right - left > 0 ? '+' : ''}${(right - left).toFixed(preferences.precision)} ${unit}`;
            return <View key={title} style={styles.dataRow}><AppText style={styles.smallMuted}>{title}</AppText><AppText style={styles.dataValue}>{text}</AppText></View>;
          })}
          {pair[0].game !== pair[1].game ? <Notice>These profiles are from different games. Physical-unit conversion is not a game-tuning conversion.</Notice> : null}
        </View> : <AppText style={styles.smallMuted}>Select at least two vehicles to show differences. Additional selections stay as recorded facts.</AppText>}
      </Card> : null}
      {compareMode === 'builds' ? <Card><Label>Select up to four recorded builds</Label>
        {buildChoices.map(item => <Pressable key={item.key} accessibilityRole="checkbox" accessibilityState={{ checked: compareBuildKeys.includes(item.key) }} accessibilityLabel={item.build.name} onPress={() => setCompareBuildKeys(toggleSelection(compareBuildKeys, item.key, 4))} style={[styles.compareSelect, compareBuildKeys.includes(item.key) && styles.vehicleCardActive]}>
          <AppText style={styles.upgradeCheck}>{compareBuildKeys.includes(item.key) ? '✓' : '○'}</AppText>
          <View style={styles.vehicleInfo}><AppText style={styles.vehicleName}>{item.build.name}</AppText><AppText style={styles.smallMuted}>{item.vehicle.make} {item.vehicle.model} · {item.vehicle.game}</AppText></View>
        </Pressable>)}
        {selectedBuilds.length >= 2 ? (() => {
          const left = Object.entries(selectedBuilds[0].build.upgrades).flatMap(([group, items]) => items.map(part => `${group}: ${part}`));
          const right = Object.entries(selectedBuilds[1].build.upgrades).flatMap(([group, items]) => items.map(part => `${group}: ${part}`));
          const diff = diffLists(left, right);
          return <View style={styles.stackBlock}><Label>Build B versus build A · recorded parts</Label>
            <AppText style={styles.smallMuted}>Only in A: {diff.onlyLeft.join(', ') || '—'}</AppText>
            <AppText style={styles.smallMuted}>Only in B: {diff.onlyRight.join(', ') || '—'}</AppText>
            <AppText style={styles.smallMuted}>In both: {diff.shared.join(', ') || '—'}</AppText>
          </View>;
        })() : <AppText style={styles.smallMuted}>Select two builds to list recorded part differences.</AppText>}
      </Card> : null}
      {compareMode === 'setups' ? <Card><Label>Select up to four setups</Label>
        {tunes.map(item => <Pressable key={item.id} accessibilityRole="checkbox" accessibilityState={{ checked: compareSetupIds.includes(item.id) }} accessibilityLabel={item.name} onPress={() => setCompareSetupIds(toggleSelection(compareSetupIds, item.id, 4))} style={[styles.compareSelect, compareSetupIds.includes(item.id) && styles.vehicleCardActive]}>
          <AppText style={styles.upgradeCheck}>{compareSetupIds.includes(item.id) ? '✓' : '○'}</AppText>
          <View style={styles.vehicleInfo}><AppText style={styles.vehicleName}>{item.name}</AppText><AppText style={styles.smallMuted}>{item.game} · {item.discipline} · {item.evidence === 'engine_verified' ? 'Engine verified' : item.evidence === 'physical_analysis' ? 'Physical analysis' : 'User-entered'}</AppText></View>
        </Pressable>)}
        {selectedSetups.length >= 2 ? <View style={styles.stackBlock}><Label>Setup values · recorded numbers only</Label>
          {diffParameterMaps(selectedSetups[0].values, selectedSetups[1].values, PARAMS).map(row => <View key={`${row.category}-${row.parameter}`} style={styles.dataRow}><AppText style={styles.smallMuted}>{row.category} · {row.parameter}</AppText><AppText style={styles.dataValue}>{row.left ?? '—'} → {row.right ?? '—'} · {row.relation}</AppText></View>)}
          <AppText style={styles.smallMuted}>A difference is not a performance gain. Units were not verified when the numbers were typed.</AppText>
        </View> : <AppText style={styles.smallMuted}>Select two setups to compare the numbers you saved.</AppText>}
      </Card> : null}
      {compareMode === 'revisions' ? <Card><Label>One setup, two saved revisions</Label>
        {tunes.length === 0 ? <AppText style={styles.smallMuted}>Save a setup before comparing its history.</AppText> : tunes.map(item => <Pressable key={item.id} accessibilityRole="radio" accessibilityState={{ selected: revisionSetupId === item.id }} accessibilityLabel={item.name} onPress={() => { setRevisionSetupId(item.id); setRevisionPick([]); }} style={[styles.compareSelect, revisionSetupId === item.id && styles.vehicleCardActive]}>
          <AppText style={styles.upgradeCheck}>{revisionSetupId === item.id ? '✓' : '○'}</AppText>
          <View style={styles.vehicleInfo}><AppText style={styles.vehicleName}>{item.name}</AppText><AppText style={styles.smallMuted}>{(item.revisions || []).length} stored revision{(item.revisions || []).length === 1 ? '' : 's'} · current values included</AppText></View>
        </Pressable>)}
        {(() => {
          const tune = tunes.find(item => item.id === revisionSetupId);
          if (!tune) return <AppText style={styles.smallMuted}>Choose a setup to list its current values and earlier revisions.</AppText>;
          const views = revisionViews(tune);
          const picked = revisionPick.map(id => views.find(item => item.id === id)).filter(Boolean);
          const diff = revisionPick.length === 2 ? diffRevisionViews(tune, revisionPick[0], revisionPick[1], PARAMS) : null;
          return <View style={styles.stackBlock}><Label>Select two snapshots</Label>
            {views.map(view => <Pressable key={view.id} accessibilityRole="checkbox" accessibilityState={{ checked: revisionPick.includes(view.id) }} accessibilityLabel={`${view.name} ${view.marker}`} onPress={() => setRevisionPick(toggleSelection(revisionPick, view.id, 2))} style={[styles.compareSelect, revisionPick.includes(view.id) && styles.vehicleCardActive]}>
              <AppText style={styles.upgradeCheck}>{revisionPick.includes(view.id) ? '✓' : '○'}</AppText>
              <View style={styles.vehicleInfo}><AppText style={styles.vehicleName}>{view.marker === 'current' ? 'Current values' : view.marker}</AppText><AppText style={styles.smallMuted}>{view.name}</AppText></View>
            </Pressable>)}
            {diff ? <>
              <Label>{diff.left.marker} versus {diff.right.marker}</Label>
              {diff.rows.length === 0 ? <AppText style={styles.smallMuted}>The two snapshots store the same numbers.</AppText> : diff.rows.map(row => <View key={`${row.category}-${row.parameter}`} style={styles.dataRow}><AppText style={styles.smallMuted}>{row.category} · {row.parameter}</AppText><AppText style={styles.dataValue}>{row.left ?? '—'} → {row.right ?? '—'} · {row.relation}</AppText></View>)}
              <AppText style={styles.smallMuted}>This is a difference between saved snapshots. It is not a lap-time or handling prediction.</AppText>
            </> : <AppText style={styles.smallMuted}>{picked.length < 2 ? 'Select two snapshots of this setup.' : 'Those two selections are the same snapshot.'}</AppText>}
          </View>;
        })()}
      </Card> : null}
    </>;
  } else if (screen === 'Setups') {
    body = <>
      {header('SETUPS', 'Local library', 'Create from Tune. Rename, note, duplicate, restore, delete, and transfer the versioned workspace file.')}
      <View style={styles.buttonRow}><Button title="EXPORT FILE" onPress={() => { setImportError(''); openExport(); }} /><Button title="IMPORT FILE" onPress={() => { setExportText(''); setImportError(''); setExportOpen(true); }} /></View>
      <View style={styles.statsRow}><Stat value={String(tunes.length).padStart(2, '0')} label="Setups" /><Stat value={String(new Set(tunes.map(item => item.game)).size).padStart(2, '0')} label="Games" /><Stat value={String(new Set(tunes.map(item => item.discipline)).size).padStart(2, '0')} label="Labels" /></View>
      <TextInput accessibilityLabel="Search setups" value={setupQuery} onChangeText={setSetupQuery} placeholder="Search name, vehicle, discipline" placeholderTextColor={palette.muted} style={styles.input} />
      <View style={styles.chipWrap}><Chip title="All games" selected={setupGame === 'All'} onPress={() => setSetupGame('All')} />{GAMES.map(game => <Chip key={game} title={shortGame(game)} selected={setupGame === game} onPress={() => setSetupGame(game)} />)}</View>
      <View style={styles.chipWrap}><Chip title="All vehicles" selected={setupVehicle === 'All'} onPress={() => setSetupVehicle('All')} />{vehicles.map(item => <Chip key={item.id} title={`${item.make} ${item.model}`.trim() || 'Vehicle'} selected={setupVehicle === item.id} onPress={() => setSetupVehicle(item.id)} />)}</View>
      <View style={styles.chipWrap}>{disciplineOptions.map(item => <Chip key={item} title={item} selected={setupDiscipline === item} onPress={() => setSetupDiscipline(item)} />)}</View>
      {tunes.length === 0 ? <Card><AppText style={styles.cardHeading}>No setups yet</AppText><AppText style={styles.smallMuted}>Save user-entered values from Tune. Nothing is seeded.</AppText><Button title="OPEN TUNE" variant="primary" onPress={() => setScreen('Tune')} /></Card> : null}
      {visibleTunes.map(tune => {
        const owner = vehicles.find(item => item.id === tune.vehicleId);
        const savedBuild = owner?.builds.find(item => item.id === tune.buildId);
        const stale = !savedBuild || buildSignature(savedBuild) !== tune.buildSignature;
        const open = historyTuneId === tune.id;
        return <Card key={tune.id}><View style={styles.rowBetween}><AppText style={styles.cardHeading}>{tune.discipline}</AppText><AppText style={styles.pillTag}>{tune.evidence === 'engine_verified' ? 'ENGINE VERIFIED' : tune.evidence === 'physical_analysis' ? 'PHYSICAL ANALYSIS' : 'USER ENTERED'}</AppText></View>
          <TextInput accessibilityLabel={`Name for ${tune.name}`} value={nameDrafts[tune.id] ?? tune.name} onChangeText={name => setNameDrafts(old => ({ ...old, [tune.id]: name }))} onEndEditing={() => {
            const name = nameDrafts[tune.id];
            if (name === undefined || name === tune.name) return;
            setTunes(old => old.map(item => item.id === tune.id ? commitSetup(tune, { ...tune, name }, Date.now(), uid()) : item));
            setNameDrafts(old => { const next = { ...old }; delete next[tune.id]; return next; });
          }} style={styles.input} />
          <AppText style={styles.vehicleName}>{owner ? `${owner.make} ${owner.model}` : 'Vehicle unavailable'}</AppText>
          <AppText style={styles.smallMuted}>{tune.game} · {savedBuild?.name || 'Original build unavailable'}</AppText>
          <AppText style={styles.micro}>{new Date(tune.updatedAt).toLocaleString()} · {(tune.revisions || []).length} revision{(tune.revisions || []).length === 1 ? '' : 's'}</AppText>
          <TextInput accessibilityLabel={`Notes for ${tune.name}`} value={noteDrafts[tune.id] ?? tune.notes ?? ''} onChangeText={notes => setNoteDrafts(old => ({ ...old, [tune.id]: notes }))} onEndEditing={() => {
            const notes = noteDrafts[tune.id];
            if (notes === undefined || notes === (tune.notes || '')) return;
            setTunes(old => old.map(item => item.id === tune.id ? commitSetup(tune, { ...tune, notes }, Date.now(), uid()) : item));
            setNoteDrafts(old => { const next = { ...old }; delete next[tune.id]; return next; });
          }} placeholder="Conditions, priorities, reminders" placeholderTextColor={palette.muted} multiline style={[styles.input, styles.multilineInput]} />
          {stale ? <Notice>BUILD MISMATCH · The recorded parts changed after this setup was saved.</Notice> : null}
          {tune.engineValues ? <AppText style={styles.smallMuted}>Separate engine values are attached. They are not mixed into the typed fields.</AppText> : null}
          {tune.intelligenceSnapshot ? <AppText style={styles.smallMuted}>Intelligence provenance: {tune.intelligenceSnapshot.classification} · ABI {tune.intelligenceSnapshot.abiVersion} · {tune.intelligenceSnapshot.parameters.length} parameters</AppText> : null}
          <View style={styles.buttonRow}><Button title="OPEN IN TUNE" compact stretch onPress={() => loadTune(tune)} /><Button title="DUPLICATE" compact stretch onPress={() => {
            const copy = commitSetup(null, {
              ...tune,
              name: `${tune.name} copy`,
              evidence: tune.evidence || 'user_entered',
              engineValues: tune.engineValues ?? null,
              intelligenceSnapshot: tune.intelligenceSnapshot ?? null,
            }, Date.now(), uid());
            setTunes(old => [copy, ...old]);
          }} /></View>
          <Button title={open ? 'HIDE HISTORY' : 'REVISION HISTORY'} onPress={() => setHistoryTuneId(open ? null : tune.id)} />
          {open ? (tune.revisions || []).length === 0 ? <AppText style={styles.smallMuted}>No earlier revision is stored.</AppText> : (tune.revisions || []).slice().reverse().map(revision => <View key={revision.id} style={styles.stackBlock}>
            <AppText style={styles.smallMuted}>{new Date(revision.savedAt).toLocaleString()} · {revision.reason} · {revision.name}</AppText>
            <Button title="RESTORE THIS REVISION" compact onPress={() => {
              const next = restoreSetupRevision(tune, revision.id, Date.now(), uid());
              if (next) setTunes(old => old.map(item => item.id === tune.id ? next : item));
            }} />
          </View>) : null}
          <Button title="DELETE SETUP" compact variant="danger" onPress={() => Alert.alert('Delete setup?', 'This removes the local setup and its revision history.', [
            { text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => setTunes(old => old.filter(item => item.id !== tune.id)) },
          ])} />
        </Card>;
      })}
      {tunes.length > 0 && visibleTunes.length === 0 ? <Notice>No setups match these filters.</Notice> : null}
    </>;
  } else if (screen === 'Laps') {
    const vehicleSessions = sessions.filter(item => !hasVehicle || item.vehicleId === vehicle.id);
    body = <>
      {header('LAP ANALYSIS', 'Measured data unavailable', PARSER.reason)}
      <Card><Label>Active vehicle</Label><AppText style={styles.cardHeading}>{hasVehicle ? `${vehicle.make} ${vehicle.model}` : 'No vehicle selected'}</AppText><AppText style={styles.smallMuted}>{hasVehicle ? `${vehicle.game} · ${build.name}` : 'Garage is empty'}</AppText>
        <AppText style={styles.pillTag}>PARSER NOT PRESENT</AppText></Card>
      <Card>
        <View style={styles.rowBetween}><AppText style={styles.cardHeading}>Integration boundary</AppText><AppText style={styles.pillTag}>OTHER AGENT</AppText></View>
        <Notice>HANDOFF · Live Forza UDP / WebSocket telemetry parsing is owned by a separate development agent. This ATLAS build does not open sockets, invent sectors, or duplicate that parser. When the parser lands, it should feed measured channels into these empty surfaces without rewriting Garage, Tune, or the C++ engine.</Notice>
        <AppText style={styles.smallMuted}>Expected handoff: measured sessions with source telemetry_parser, channel payloads for {LAP_CHANNELS.slice(0, 4).join(', ')}, and explicit evidence labels. User-entered lap notes remain a separate record type.</AppText>
        <AppText style={styles.micro}>Integration status: {PARSER.integration} · offline Dash inspect: {PARSER.offlineDashInspect ? 'local only' : 'unavailable'}</AppText>
      </Card>
      {LAP_CHANNELS.map(channel => <View key={channel} style={styles.moduleRow}><AppText style={styles.moduleName}>{channel}</AppText><AppText style={styles.moduleStatus}>AWAITING PARSER</AppText></View>)}
      <Card><AppText style={styles.cardHeading}>User-entered lap times</AppText><AppText style={styles.smallMuted}>Times you type are notes. They are not telemetry, sector splits, or a parser import.</AppText>
        <Field label="Session label" value={sessionLabel} onChangeText={setSessionLabel} placeholder="Practice, qualifying, or a reminder" />
        <Field label="Lap time" value={sessionTime} onChangeText={setSessionTime} placeholder="m:ss.sss or seconds" keyboardType="decimal-pad" />
        <Button title="ADD USER-ENTERED LAP" variant="primary" disabled={!hasVehicle} onPress={() => {
          if (!hasVehicle) return;
          if (!sessionTime.trim()) { Alert.alert('Lap time required', 'Type a time. ATLAS will not invent one.'); return; }
          const session: UserSession = { id: uid(), vehicleId: vehicle.id, game: vehicle.game, label: sessionLabel.trim() || 'User session', laps: [{ id: uid(), timeText: sessionTime.trim() }], note: '', createdAt: Date.now(), source: 'user_entered' };
          setSessions(old => [session, ...old]);
          setSessionTime('');
        }} />
        <Button title="IMPORT TELEMETRY FILE" disabled onPress={() => undefined} />
        <AppText style={styles.smallMuted}>Live file / UDP import stays disabled until the separate parser is integrated. Offline Dash hex inspection below is not a live stream.</AppText>
      </Card>
      <Card>
        <View style={styles.rowBetween}><AppText style={styles.cardHeading}>Offline Dash packet inspect</AppText><AppText style={styles.pillTag}>NO NETWORK</AppText></View>
        <AppText style={styles.smallMuted}>Paste a 324-byte Forza Dash hex dump you already captured elsewhere. ATLAS parses it locally and never opens UDP or WebSocket. Evidence stays user_entered.</AppText>
        <TextInput
          accessibilityLabel="Dash packet hex dump"
          value={dashHex}
          onChangeText={text => { setDashHex(text); setDashInspect(null); }}
          placeholder="Hex bytes… (648 hex chars for 324 bytes)"
          placeholderTextColor={palette.muted}
          multiline
          autoCapitalize="none"
          autoCorrect={false}
          style={[styles.input, styles.exportBox]}
        />
        <Button title="INSPECT DASH HEX" onPress={() => setDashInspect(inspectImportedDashPacketHex(dashHex))} />
        {dashInspect ? dashInspect.ok ? <View style={styles.engineResults}>
          <AppText style={styles.parameterName}>Parsed · evidence: {dashInspect.evidence} · {dashInspect.format}</AppText>
          <View style={styles.dataRow}><AppText style={styles.smallMuted}>isRaceOn</AppText><AppText style={styles.dataValue}>{String(dashInspect.fields.isRaceOn)}</AppText></View>
          <View style={styles.dataRow}><AppText style={styles.smallMuted}>RPM</AppText><AppText style={styles.dataValue}>{Math.round(dashInspect.fields.currentEngineRpm)}</AppText></View>
          <View style={styles.dataRow}><AppText style={styles.smallMuted}>Tire °C FL/FR/RL/RR</AppText><AppText style={styles.dataValue}>{[dashInspect.fields.tireTempFlC, dashInspect.fields.tireTempFrC, dashInspect.fields.tireTempRlC, dashInspect.fields.tireTempRrC].map(v => Math.round(v)).join(' / ')}</AppText></View>
          {dashInspect.notes.map((note, index) => <AppText key={`dash-note-${index}`} style={styles.smallMuted}>{note}</AppText>)}
        </View> : <Notice>{dashInspect.error}</Notice> : null}
      </Card>
      {vehicleSessions.length === 0 ? <Notice>No user-entered sessions for this vehicle. Telemetry graphs stay empty.</Notice> : vehicleSessions.map(session => <Card key={session.id}><View style={styles.rowBetween}><AppText style={styles.cardHeading}>{session.label}</AppText><AppText style={styles.pillTag}>USER ENTERED</AppText></View>
        <AppText style={styles.smallMuted}>{session.game} · {new Date(session.createdAt).toLocaleString()}</AppText>
        {session.laps.map((lap, index) => <View key={lap.id} style={styles.dataRow}><AppText style={styles.smallMuted}>Lap {index + 1}</AppText><AppText style={styles.dataValue}>{lap.timeText}</AppText></View>)}
        {session.laps.length >= 2 ? <AppText style={styles.smallMuted}>Last minus previous, from the typed text: {(() => { const delta = userTimeDelta(session.laps[session.laps.length - 2].timeText, session.laps[session.laps.length - 1].timeText); return delta ? `${delta.seconds > 0 ? '+' : ''}${delta.seconds.toFixed(3)} s` : 'not both parseable as times'; })()}</AppText> : null}
        <Button title="DELETE SESSION" compact variant="danger" onPress={() => Alert.alert('Delete session notes?', 'This removes only the times you typed.', [
          { text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => setSessions(old => old.filter(item => item.id !== session.id)) },
        ])} />
      </Card>)}
    </>;
  } else if (legalId) {
    const document = LEGAL_DOCUMENTS.find(item => item.id === legalId);
    body = document ? <>
      {header('SETTINGS', document.title, 'This text is stored in the app. Opening it does not use a network connection.')}
      <Button title="BACK TO SETTINGS" onPress={() => setLegalId(null)} />
      {document.sections.map(section => <Card key={section.heading}><AppText style={styles.cardHeading}>{section.heading}</AppText>
        {section.paragraphs.map((paragraph, index) => <AppText key={`${section.heading}-${index}`} style={styles.smallMuted}>{paragraph}</AppText>)}
      </Card>)}
    </> : <Button title="BACK TO SETTINGS" onPress={() => setLegalId(null)} />;
  } else {
    const runtimeVersion = engineCapabilities?.available ? `${engineCapabilities.engineVersion || 'unread'} · ABI ${engineCapabilities.abiVersion ?? '—'}` : 'Not loaded in this JavaScript runtime';
    body = <>
      {header('SETTINGS', 'Local preferences', 'Units, the default game, backup, and the integration status of this device.')}
      <Card><Label>Measurement system</Label><View style={styles.chipWrap}><Chip title="Metric" selected={preferences.units === 'Metric'} onPress={() => setPreferences(current => ({ ...current, units: 'Metric' }))} /><Chip title="Imperial" selected={preferences.units === 'Imperial'} onPress={() => setPreferences(current => ({ ...current, units: 'Imperial' }))} /></View>
        <AppText style={styles.smallMuted}>Display conversion uses src/units.ts. Each vehicle keeps the units it was typed in. Game slider units are not converted.</AppText></Card>
      <Card><Label>Default game</Label><View style={styles.disciplineGrid}>{GAMES.map(game => <Chip key={game} title={game} selected={preferences.preferredGame === game} onPress={() => setPreferences(current => ({ ...current, preferredGame: game }))} />)}</View></Card>
      <Card><Label>Numerical precision</Label><View style={styles.chipWrap}>{([0, 1, 2] as const).map(value => <Chip key={value} title={`${value} decimal${value === 1 ? '' : 's'}`} selected={preferences.precision === value} onPress={() => setPreferences(current => ({ ...current, precision: value }))} />)}</View></Card>
      <Card><View style={styles.rowBetween}><View><AppText style={styles.cardHeading}>Reduced motion</AppText><AppText style={styles.smallMuted}>Sheets appear without a slide</AppText></View><Button title={preferences.reducedMotion ? 'ON' : 'OFF'} compact variant={preferences.reducedMotion ? 'primary' : 'secondary'} onPress={() => setPreferences(current => ({ ...current, reducedMotion: !current.reducedMotion }))} /></View></Card>
      <Card><View style={styles.rowBetween}><View><AppText style={styles.cardHeading}>Haptic preference</AppText><AppText style={styles.smallMuted}>Stored locally. This build does not fire device haptics.</AppText></View><Button title={preferences.haptics ? 'ON' : 'OFF'} compact onPress={() => setPreferences(current => ({ ...current, haptics: !current.haptics }))} /></View></Card>
      <Card><Label>Data</Label><AppText style={styles.smallMuted}>{vehicles.length} vehicles · {tunes.length} setups · {sessions.length} user-entered sessions · storage {persistenceWritable ? 'writable' : 'writes held'}</AppText>
        <Button title="EXPORT BACKUP" onPress={openExport} />
        <Button title="IMPORT AND REPLACE" onPress={() => { setExportText(''); setImportError(''); setExportOpen(true); }} />
        <Button title="ERASE LOCAL WORKSPACE" variant="danger" onPress={resetWorkspace} /></Card>
      <Card><Label>Privacy</Label><AppText style={styles.smallMuted}>ATLAS-D.B.P does not create an account, open a network connection, sync to a cloud, collect telemetry, send analytics, or use a remote database. Records stay in on-device storage until you copy an export yourself. The documents below are drafts and include unfilled owner fields.</AppText>
        {LEGAL_DOCUMENTS.map(document => <Button key={document.id} title={document.title.toUpperCase()} onPress={() => setLegalId(document.id)} />)}
      </Card>
      <Card><Label>Diagnostics</Label>
        <AppText style={styles.smallMuted}>Application {APP_VERSION}</AppText>
        <AppText style={styles.smallMuted}>Engine source contract {ENGINE_SOURCE_VERSION} · ABI {ENGINE_ABI_VERSION}</AppText>
        <AppText style={styles.smallMuted}>Runtime engine: {runtimeVersion}</AppText>
        <AppText style={styles.smallMuted}>Persistence key {STORE_KEY} · schema 3 · format atlas-dbp.workspace</AppText>
        <AppText style={styles.smallMuted}>Catalog lookup and lap analytics: not exposed. Grip-Street verified gate: {verifiedAllowed ? 'open' : 'closed'}.</AppText>
        <AppText style={styles.smallMuted}>Native module linking is separate from this JavaScript bundle. Expo Go does not load the C++ engine.</AppText>
      </Card>
    </>;
  }

  const navItems: { key: Screen; label: string }[] = PRIMARY_DESTINATIONS.map(key => ({ key, label: key === 'Laps' ? 'LAPS' : key.toUpperCase() }));
  return <SafeAreaView style={styles.safe}>
    <StatusBar barStyle="light-content" />
    <View style={styles.topBar}><View style={styles.brandBlock}><AppText style={styles.brand}>ATLAS <AppText style={styles.brandAccent}>-D.B.P</AppText></AppText><AppText style={styles.brandSub}>BESPOKE PERFORMANCE</AppText></View>
      <View style={styles.statusPill}><View style={styles.statusDot} /><AppText style={styles.statusText}>OFFLINE</AppText></View></View>
    <ScrollView style={styles.scroll} contentContainerStyle={[styles.content, wide && styles.contentWide]} keyboardShouldPersistTaps="handled">
      {!loaded ? <Card><AppText style={styles.cardHeading}>Loading local workspace</AppText><AppText style={styles.smallMuted}>Reading on-device records. No network request is made.</AppText></Card> : body}
      <AppText style={styles.footer}>ATLAS-D.B.P {APP_VERSION} · OFFLINE · LOCAL DATA ONLY</AppText>
    </ScrollView>
    {preferences.onboardingComplete ? <View style={styles.bottomNav}>{navItems.map(item => {
      const selected = navSelection(screen) === item.key;
      return <Pressable key={item.key} accessibilityRole="tab" accessibilityLabel={item.label} accessibilityState={{ selected }} onPress={() => { setLegalId(null); setScreen(item.key); }} style={styles.navItem}>
        <View style={[styles.navGlyph, selected && styles.navGlyphActive]}><AppText style={styles.navGlyphText}>{item.label.slice(0, 1)}</AppText></View>
        <AppText style={[styles.navLabel, selected && styles.navLabelActive]}>{item.label === 'LAPS' ? 'LAPS' : item.label}</AppText>
      </Pressable>;
    })}</View> : null}
    <Modal visible={addOpen} transparent animationType={preferences.reducedMotion ? 'none' : 'slide'} onRequestClose={() => { setAddOpen(false); setEditingVehicleId(null); }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalBackdrop}>
        <View style={styles.modalSheet}><View style={styles.modalHeader}><View><Label>Garage</Label><AppText style={styles.cardHeading}>{editingVehicleId ? 'Edit vehicle' : vehicleFormMode === 'quick' ? 'Quick identity' : 'Add vehicle'}</AppText></View><Button title="CLOSE" compact variant="quiet" onPress={() => { setAddOpen(false); setEditingVehicleId(null); }} /></View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.modalContent}>
            {!editingVehicleId ? <View style={styles.chipWrap}>
              <Chip title="Quick identity" selected={vehicleFormMode === 'quick'} onPress={() => setVehicleFormMode('quick')} />
              <Chip title="Full profile" selected={vehicleFormMode === 'full'} onPress={() => setVehicleFormMode('full')} />
            </View> : null}
            {vehicleFormMode === 'quick' ? <Notice>QUICK PATH · Manufacturer, model, game, mass, front %, drivetrain, and PI. Other physicals stay blank unless you switch to full profile. Nothing is invented.</Notice> : null}
            <Label>Game</Label><View style={styles.chipWrap}>{GAMES.map(game => <Chip key={game} title={shortGame(game)} selected={draft.game === game} onPress={() => setDraft(current => ({ ...current, game }))} />)}</View>
            <Label>Units of the numbers below</Label><View style={styles.chipWrap}>{(['Metric', 'Imperial'] as const).map(system => <Chip key={system} title={system} selected={draftUnits === system} onPress={() => {
              const source = draftUnits;
              setDraft(current => draftUnitsConfirmed ? ({
                ...current,
                weight: convertPhysicalRaw(current.weight, 'mass', source, system),
                power: convertPhysicalRaw(current.power, 'power', source, system),
                torque: convertPhysicalRaw(current.torque, 'torque', source, system),
                wheelbase: convertPhysicalRaw(current.wheelbase, 'length', source, system),
                track: convertPhysicalRaw(current.track, 'length', source, system),
                tireDiameter: convertPhysicalRaw(current.tireDiameter, 'length', source, system),
              }) : current);
              setDraftUnits(system);
              setDraftUnitsConfirmed(true);
            }} />)}</View>
            {!draftUnitsConfirmed ? <Notice>Unit provenance is missing. Choose the system already used by these numbers. They will not be converted until you do.</Notice> : null}
            <View style={styles.formGrid}>
              {vehicleFormMode === 'full' ? <Field label="Year" value={draft.year} onChangeText={year => setDraft(current => ({ ...current, year }))} keyboardType="numeric" /> : null}
              <Field label="Manufacturer" value={draft.make} onChangeText={make => setDraft(current => ({ ...current, make }))} />
              <Field label="Model" value={draft.model} onChangeText={model => setDraft(current => ({ ...current, model }))} />
              <Field label="Performance index" value={draft.pi} onChangeText={pi => setDraft(current => ({ ...current, pi }))} />
              <Field label={`Weight (${unitLabels(draftUnits).mass})`} value={draft.weight} onChangeText={weight => setDraft(current => ({ ...current, weight }))} keyboardType="decimal-pad" />
              <Field label="Front weight (%)" value={draft.front} onChangeText={front => setDraft(current => ({ ...current, front }))} keyboardType="decimal-pad" />
              {vehicleFormMode === 'quick' ? <>
                <Field label={`Power (${unitLabels(draftUnits).power})`} value={draft.power} onChangeText={power => setDraft(current => ({ ...current, power }))} keyboardType="decimal-pad" placeholder="Needed for calculator" />
                <Field label={`Torque (${unitLabels(draftUnits).torque})`} value={draft.torque} onChangeText={torque => setDraft(current => ({ ...current, torque }))} keyboardType="decimal-pad" placeholder="Needed for calculator" />
                <Field label={`Wheelbase (${unitLabels(draftUnits).length})`} value={draft.wheelbase} onChangeText={wheelbase => setDraft(current => ({ ...current, wheelbase }))} keyboardType="decimal-pad" placeholder="Needed for calculator" />
                <Field label={`Track width (${unitLabels(draftUnits).length})`} value={draft.track} onChangeText={track => setDraft(current => ({ ...current, track }))} keyboardType="decimal-pad" placeholder="Needed for calculator" />
                <Field label={`Tire diameter (${unitLabels(draftUnits).length})`} value={draft.tireDiameter} onChangeText={tireDiameter => setDraft(current => ({ ...current, tireDiameter }))} keyboardType="decimal-pad" placeholder="Needed for calculator" />
              </> : <>
                <Field label={`Power (${unitLabels(draftUnits).power})`} value={draft.power} onChangeText={power => setDraft(current => ({ ...current, power }))} keyboardType="decimal-pad" />
                <Field label={`Torque (${unitLabels(draftUnits).torque})`} value={draft.torque} onChangeText={torque => setDraft(current => ({ ...current, torque }))} keyboardType="decimal-pad" />
                <Field label={`Wheelbase (${unitLabels(draftUnits).length})`} value={draft.wheelbase} onChangeText={wheelbase => setDraft(current => ({ ...current, wheelbase }))} keyboardType="decimal-pad" />
                <Field label={`Track width (${unitLabels(draftUnits).length})`} value={draft.track} onChangeText={track => setDraft(current => ({ ...current, track }))} keyboardType="decimal-pad" />
                <Field label={`Tire diameter (${unitLabels(draftUnits).length})`} value={draft.tireDiameter} onChangeText={tireDiameter => setDraft(current => ({ ...current, tireDiameter }))} keyboardType="decimal-pad" />
                <Field label="Engine configuration" value={draft.engineConfiguration} onChangeText={engineConfiguration => setDraft(current => ({ ...current, engineConfiguration }))} placeholder="User-entered, or leave blank" />
                <Field label="Aspiration" value={draft.aspiration} onChangeText={aspiration => setDraft(current => ({ ...current, aspiration }))} placeholder="User-entered, or leave blank" />
                <Field label="Tire note" value={draft.tireNote} onChangeText={tireNote => setDraft(current => ({ ...current, tireNote }))} placeholder="Compound or size you want to remember" />
              </>}
            </View>
            {vehicleFormMode === 'full' ? <Field label="Notes" value={draft.notes} onChangeText={notes => setDraft(current => ({ ...current, notes }))} multiline /> : null}
            <Label>Drivetrain</Label><View style={styles.chipWrap}>{(['AWD', 'RWD', 'FWD'] as Drivetrain[]).map(item => <Chip key={item} title={item} selected={draft.drivetrain === item} onPress={() => setDraft(current => ({ ...current, drivetrain: item }))} />)}</View>
            {vehicleFormMode === 'full' ? <>
              <Label>Adjustable aero on this build</Label><View style={styles.chipWrap}>
                <Chip title="Unknown" selected={draft.adjustableAero === null} onPress={() => setDraft(current => ({ ...current, adjustableAero: null }))} />
                <Chip title="No" selected={draft.adjustableAero === false} onPress={() => setDraft(current => ({ ...current, adjustableAero: false }))} />
                <Chip title="Yes" selected={draft.adjustableAero === true} onPress={() => setDraft(current => ({ ...current, adjustableAero: true }))} />
              </View>
            </> : null}
            <Button title={editingVehicleId ? 'SAVE PROFILE' : vehicleFormMode === 'quick' ? 'SAVE & OPEN TUNE' : 'CREATE VEHICLE'} variant="primary" onPress={saveVehicle} />
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
    <Modal visible={exportOpen} transparent animationType={preferences.reducedMotion ? 'none' : 'slide'} onRequestClose={() => setExportOpen(false)}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalBackdrop}>
        <View style={styles.modalSheet}><View style={styles.modalHeader}><View><Label>Backup</Label><AppText style={styles.cardHeading}>Workspace file</AppText></View><Button title="CLOSE" compact variant="quiet" onPress={() => setExportOpen(false)} /></View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.modalContent}>
            <AppText style={styles.smallMuted}>Format atlas-dbp.workspace, schema 3. Copy the JSON and keep it wherever you choose. Import replaces this device’s workspace after confirmation.</AppText>
            <Button title="GENERATE EXPORT" onPress={openExport} />
            {exportText ? <TextInput accessibilityLabel="Workspace JSON export" value={exportText} editable={false} multiline selectTextOnFocus style={[styles.input, styles.exportBox]} /> : null}
            <Label>Import JSON</Label>
            <TextInput accessibilityLabel="Paste workspace JSON" value={importText} onChangeText={setImportText} multiline placeholder="Paste an atlas-dbp.workspace version 3 export" placeholderTextColor={palette.muted} style={[styles.input, styles.multilineInput]} />
            {importError ? <Notice>{importError}</Notice> : null}
            <Button title="VALIDATE AND REPLACE" variant="danger" disabled={!importText.trim()} onPress={importWorkspace} />
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  </SafeAreaView>;
}

function makeStyles() {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: palette.bg },
    text: { color: palette.white, fontSize: 13 },
    topBar: { minHeight: 58, paddingHorizontal: 16, paddingTop: 6, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: palette.line, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: palette.panel },
    brandBlock: { gap: 1 },
    brand: { fontSize: 18, fontWeight: '800', letterSpacing: 1.4, color: palette.white },
    brandAccent: { color: palette.silver, fontSize: 18, fontWeight: '800' },
    brandSub: { color: palette.muted, fontSize: 8, fontWeight: '700', letterSpacing: 1.2 },
    statusPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1, borderColor: palette.line, borderRadius: 20 },
    statusDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: palette.green },
    statusText: { color: palette.titanium, fontSize: 8, fontWeight: '800', letterSpacing: 1 },
    scroll: { flex: 1 },
    content: { padding: 14, paddingBottom: 28, gap: 12 },
    contentWide: { width: '100%', maxWidth: 960, alignSelf: 'center' },
    pageHeader: { gap: 4 },
    label: { color: palette.muted, fontSize: 9, fontWeight: '800', letterSpacing: 1.2 },
    pageTitle: { color: palette.white, fontSize: 28, fontWeight: '800', letterSpacing: -0.6 },
    pageSubtitle: { color: palette.muted, fontSize: 12, lineHeight: 17 },
    card: { backgroundColor: palette.panel, borderWidth: 1, borderColor: palette.line, borderRadius: 12, padding: 14, gap: 10 },
    heroCard: { backgroundColor: palette.panel2 },
    heroTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    heroMonogram: { width: 44, height: 44, borderRadius: 8, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.raised, alignItems: 'center', justifyContent: 'center' },
    heroMonogramText: { color: palette.silver, fontSize: 20, fontWeight: '800' },
    heroIdentity: { flex: 1, gap: 2 },
    heroName: { color: palette.white, fontSize: 20, fontWeight: '800' },
    classBadge: { paddingHorizontal: 8, paddingVertical: 6, borderWidth: 1, borderColor: palette.line, borderRadius: 6 },
    classBadgeText: { color: palette.silver, fontSize: 10, fontWeight: '800' },
    heroMetrics: { flexDirection: 'row', gap: 8 },
    statsRow: { flexDirection: 'row', gap: 8 },
    stat: { flex: 1, minWidth: 0, backgroundColor: palette.bg, borderWidth: 1, borderColor: palette.line, borderRadius: 8, padding: 10, gap: 4 },
    statValue: { color: palette.white, fontSize: 15, fontWeight: '800' },
    buttonRow: { flexDirection: 'row', gap: 8 },
    button: { minHeight: 44, paddingHorizontal: 12, borderRadius: 8, alignItems: 'center', justifyContent: 'center', flex: 1 },
    button_primary: { backgroundColor: palette.silver },
    button_secondary: { backgroundColor: palette.panel2, borderWidth: 1, borderColor: palette.line },
    button_quiet: { backgroundColor: 'transparent' },
    button_danger: { backgroundColor: '#241416', borderWidth: 1, borderColor: '#6A3A3A' },
    buttonCompact: { minHeight: 44, paddingHorizontal: 10, flex: 0 },
    buttonStretch: { flex: 1 },
    buttonDisabled: { opacity: 0.4 },
    buttonPressed: { opacity: 0.78 },
    buttonText: { color: palette.white, fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
    buttonTextPrimary: { color: palette.bg },
    buttonTextCompact: { fontSize: 9 },
    sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    sectionTitle: { color: palette.white, fontSize: 11, fontWeight: '800', letterSpacing: 1 },
    micro: { color: palette.muted, fontSize: 8, fontWeight: '800', letterSpacing: 0.6 },
    rule: { height: 1, flex: 1, backgroundColor: palette.line },
    vehicleCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 11, backgroundColor: palette.panel, borderWidth: 1, borderColor: palette.line, borderRadius: 10 },
    vehicleCardActive: { borderColor: palette.silver, backgroundColor: '#1A232C' },
    vehicleMark: { width: 34, height: 34, borderRadius: 7, backgroundColor: palette.raised, alignItems: 'center', justifyContent: 'center' },
    vehicleMarkText: { color: palette.silver, fontSize: 16, fontWeight: '800' },
    vehicleInfo: { flex: 1, gap: 2 },
    vehicleName: { color: palette.white, fontSize: 13, fontWeight: '700' },
    smallMuted: { color: palette.muted, fontSize: 11, lineHeight: 16 },
    vehicleState: { color: palette.silver, fontSize: 8, fontWeight: '800', letterSpacing: 0.6 },
    chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    chip: { minHeight: 44, justifyContent: 'center', borderWidth: 1, borderColor: palette.line, borderRadius: 7, paddingHorizontal: 10, backgroundColor: palette.bg },
    chipSelected: { borderColor: palette.silver, backgroundColor: '#27313A' },
    chipText: { color: palette.muted, fontSize: 11, fontWeight: '700' },
    chipTextSelected: { color: palette.white },
    rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    cardHeading: { color: palette.white, fontSize: 15, fontWeight: '800' },
    pillTag: { color: palette.silver, fontSize: 8, fontWeight: '800', letterSpacing: 0.5, borderWidth: 1, borderColor: palette.line, borderRadius: 5, paddingHorizontal: 6, paddingVertical: 4, alignSelf: 'flex-start' },
    dataGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    dataCell: { width: '48%', minHeight: 46, backgroundColor: palette.bg, borderRadius: 8, padding: 8, gap: 4 },
    dataValue: { color: palette.white, fontSize: 12, fontWeight: '700', textAlign: 'right', flexShrink: 1 },
    dataRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: palette.line },
    field: { flex: 1, minWidth: '46%', gap: 5 },
    input: { minHeight: 44, color: palette.white, backgroundColor: palette.bg, borderWidth: 1, borderColor: palette.line, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13 },
    multilineInput: { minHeight: 72, textAlignVertical: 'top' },
    exportBox: { minHeight: 140, textAlignVertical: 'top', fontSize: 10 },
    balanceTrack: { height: 8, borderRadius: 4, backgroundColor: palette.bg, borderWidth: 1, borderColor: palette.line, marginTop: 8, marginBottom: 4, position: 'relative' as const },
    balanceMarker: { position: 'absolute' as const, top: -3, width: 12, height: 12, marginLeft: -6, borderRadius: 6, backgroundColor: palette.silver },
    upgradeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    upgradeOption: { width: '48%', minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, padding: 8, backgroundColor: palette.bg, borderWidth: 1, borderColor: palette.line, borderRadius: 8 },
    upgradeOptionSelected: { borderColor: '#3E6B56', backgroundColor: '#14211B' },
    upgradeCheck: { color: palette.muted, fontSize: 13, fontWeight: '800' },
    upgradeCheckSelected: { color: palette.green },
    upgradeLabel: { color: palette.white, fontSize: 11, fontWeight: '600', flex: 1 },
    disciplineGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    tabRail: { gap: 6, paddingVertical: 2 },
    tuneTab: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, backgroundColor: palette.panel, borderWidth: 1, borderColor: palette.line, borderRadius: 7 },
    tuneTabActive: { backgroundColor: '#27313A', borderColor: palette.silver },
    tuneTabText: { color: palette.muted, fontSize: 10, fontWeight: '800' },
    tuneTabTextActive: { color: palette.white },
    parameterRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: palette.line },
    manualValueInput: { width: 88, minHeight: 44, borderWidth: 1, borderColor: palette.line, borderRadius: 7, backgroundColor: palette.bg, color: palette.white, paddingHorizontal: 8, textAlign: 'right', fontSize: 14, fontWeight: '700' },
    parameterInfo: { flex: 1, gap: 2 },
    parameterName: { color: palette.white, fontSize: 13, fontWeight: '700' },
    notice: { backgroundColor: '#161B20', borderWidth: 1, borderColor: palette.line, borderLeftWidth: 3, borderLeftColor: palette.orange, borderRadius: 8, padding: 10 },
    noticeText: { color: palette.titanium, fontSize: 11, lineHeight: 16 },
    engineResults: { backgroundColor: palette.bg, borderWidth: 1, borderColor: palette.line, borderRadius: 8, padding: 10, gap: 4 },
    compareSelect: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: palette.line, borderRadius: 8, padding: 10 },
    stackBlock: { gap: 6, paddingTop: 6 },
    moduleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 12, borderRadius: 8, backgroundColor: palette.panel, borderWidth: 1, borderColor: palette.line },
    moduleName: { color: palette.white, fontSize: 12, fontWeight: '700' },
    moduleStatus: { color: palette.muted, fontSize: 9, fontWeight: '800' },
    bottomNav: { flexDirection: 'row', paddingTop: 6, paddingBottom: Platform.OS === 'ios' ? 4 : 8, borderTopWidth: 1, borderTopColor: palette.line, backgroundColor: palette.panel },
    navItem: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 3 },
    navGlyph: { width: 26, height: 22, alignItems: 'center', justifyContent: 'center', borderRadius: 6 },
    navGlyphActive: { backgroundColor: palette.raised },
    navGlyphText: { color: palette.silver, fontSize: 11, fontWeight: '800' },
    navLabel: { color: palette.muted, fontSize: 8, fontWeight: '800', letterSpacing: 0.4 },
    navLabelActive: { color: palette.white },
    footer: { textAlign: 'center', color: palette.muted, fontSize: 9, letterSpacing: 0.6, paddingVertical: 8 },
    modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#000000C8' },
    modalSheet: { maxHeight: '94%', backgroundColor: palette.panel, borderTopLeftRadius: 16, borderTopRightRadius: 16, borderWidth: 1, borderColor: palette.line, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 18 },
    modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: palette.line },
    modalContent: { gap: 12, paddingTop: 12, paddingBottom: 24 },
    formGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  });
}
