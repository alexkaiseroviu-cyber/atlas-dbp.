import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert, KeyboardAvoidingView, Modal, Platform, Pressable, SafeAreaView,
  ScrollView, StatusBar, StyleSheet, Text, TextInput, View
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { composeGripStreet, getEngineCapabilities, type EngineCapabilities, type EngineGameId, type EngineSolution } from 'expo-atlas-engine';
import { fromKilograms, fromKilowatts, fromMeters, fromNewtonMeters, toEngineVehicleInput, toKilograms, toKilowatts, toMeters, toNewtonMeters, unitLabels, type UnitSystem } from './src/units';
import { restoreWorkspace, saveWorkspace, STORE_KEY, LEGACY_KEY } from './src/persistence';
import { validateTuningRequest } from './src/domain';

type Game = 'Forza Horizon 5' | 'Forza Horizon 6' | 'Forza Motorsport (2023)' | 'Unknown';
type Drivetrain = 'AWD' | 'RWD' | 'FWD' | 'Unknown';
type Screen = 'Garage' | 'Build' | 'Tune' | 'Compare' | 'Setups' | 'Laps' | 'Settings' | 'More';
type BuildProfile = { id: string; name: string; upgrades: Record<string, string[]>; updatedAt: number };
type Vehicle = {
  id: string; game: Game; year: string; make: string; model: string; pi: string; className: string;
  weight: string; front: string; drivetrain: Drivetrain; power: string; torque: string;
  wheelbase: string; track: string; tireDiameter: string; builds: BuildProfile[]; activeBuildId: string;
  notes?: string;
  physicalInputSource?: 'user-entered'; physicalInputUnits?: 'Metric' | 'Imperial'; adjustableAero?: boolean | null;
};
type Tune = {
  id: string; vehicleId: string; buildId: string; buildSignature: string; name: string;
  game: Game; discipline: string; values: Record<string, (number | null)[]>; updatedAt: number; notes?: string;
};
type Preferences = { units: 'Metric' | 'Imperial'; precision: 0 | 1 | 2; haptics: boolean; preferredGame?: Game; onboardingComplete?: boolean; reducedMotion?: boolean };
type DraftVehicle = {
  game: Game; year: string; make: string; model: string; pi: string; weight: string; front: string;
  power: string; torque: string; wheelbase: string; track: string; tireDiameter: string; drivetrain: Drivetrain;
  adjustableAero: boolean | null;
  notes: string;
};

const GAMES: Game[] = ['Forza Horizon 5', 'Forza Horizon 6', 'Forza Motorsport (2023)'];
const HORIZON_DISCIPLINES = [
  'Circuit / Road Course', 'Street / Road Sport', 'Hillclimb / Touge', 'Oval / Speedway',
  'Drag', 'Drift', 'Rally Stage', 'Rallycross', 'Cross-Country / Off-Road Racing'
];
const MOTORSPORT_DISCIPLINES = [
  'Circuit · Grip Race', 'Circuit · Time Attack / Qualifying', 'Circuit · Endurance / Race Pace',
  'Oval / Speedway · Sprint', 'Oval / Speedway · Endurance', 'Drift · Drift Zone / Score', 'Drift · Drift Meetup'
];
const TABS = ['Tires', 'Gearing', 'Alignment', 'Antiroll Bars', 'Springs', 'Damping', 'Aero', 'Brake', 'Differential'];
const UPGRADE_GROUPS: Record<string, string[]> = {
  'ENGINE & POWER': ['Air filter', 'Intake manifold', 'Fuel system', 'Ignition', 'Exhaust', 'Camshaft',
    'Valves', 'Engine block', 'Pistons / compression', 'Displacement', 'Oil / cooling', 'Flywheel',
    'Engine swap', 'Aspiration conversion'],
  'PLATFORM & HANDLING': ['Brakes', 'Springs and dampers', 'Front antiroll bars', 'Rear antiroll bars',
    'Chassis reinforcement', 'Weight reduction'],
  'DRIVETRAIN': ['Clutch', 'Transmission', 'Driveline', 'Differential', 'Drivetrain conversion'],
  'TIRES & RIMS': ['Tire compound', 'Front tire width', 'Rear tire width', 'Track width', 'Rim style / weight'],
  'AERO & APPEARANCE': ['Front aero', 'Rear wing', 'Forza aero package']
};
const PARAMS: Record<string, string[]> = {
  Tires: ['Front pressure', 'Rear pressure'],
  Gearing: ['Final drive', '1st gear', '2nd gear', '3rd gear', '4th gear', '5th gear', '6th gear'],
  Alignment: ['Front camber', 'Rear camber', 'Front toe', 'Rear toe', 'Caster'],
  'Antiroll Bars': ['Front stiffness', 'Rear stiffness'],
  Springs: ['Front spring rate', 'Rear spring rate', 'Front ride height', 'Rear ride height'],
  Damping: ['Front rebound', 'Rear rebound', 'Front bump', 'Rear bump'],
  Aero: ['Front downforce', 'Rear downforce'],
  Brake: ['Balance', 'Pressure'],
  Differential: ['Front acceleration', 'Front deceleration', 'Rear acceleration', 'Rear deceleration']
};
const DEMO_UPGRADES: Record<string, string[]> = {};
const SAMPLE_LAPS = [
  { lap: '01', time: '1:43.210', delta: '+0.660', sectors: ['0:32.180', '0:39.520', '0:31.510'] },
  { lap: '02', time: '1:42.880', delta: '+0.330', sectors: ['0:32.020', '0:39.440', '0:31.420'] },
  { lap: '03', time: '1:42.550', delta: 'BEST', sectors: ['0:31.960', '0:39.270', '0:31.320'] },
  { lap: '04', time: '1:43.040', delta: '+0.490', sectors: ['0:32.110', '0:39.410', '0:31.520'] }
];
const SAMPLE_CHANNELS: Record<string, number[]> = {
  Speed: [28, 42, 60, 52, 36, 58, 84, 92, 66, 44, 76, 100, 82, 54, 70, 88],
  Throttle: [15, 35, 82, 44, 18, 68, 96, 100, 52, 22, 88, 100, 74, 38, 82, 100],
  Brake: [0, 0, 3, 28, 55, 8, 0, 0, 18, 48, 10, 0, 8, 32, 4, 0],
  'Lateral G': [24, 45, 68, 52, 30, 62, 88, 75, 42, 35, 71, 95, 67, 41, 78, 58]
};
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const cloneValues = () => ({} as Record<string, (number | null)[]>);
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
const ENGINE_GAME: Partial<Record<Game, EngineGameId>> = {
  'Forza Horizon 5': 0, 'Forza Horizon 6': 1, 'Forza Motorsport (2023)': 2
};
const EMPTY_BUILD: BuildProfile = { id: 'unconfigured', name: 'Unconfigured', upgrades: {}, updatedAt: 0 };
const EMPTY_VEHICLE: Vehicle = { id: 'empty', game: 'Forza Horizon 5', year: '', make: '', model: '', pi: '', className: '—', weight: '', front: '', drivetrain: 'Unknown', power: '', torque: '', wheelbase: '', track: '', tireDiameter: '', builds: [EMPTY_BUILD], activeBuildId: EMPTY_BUILD.id };

const EMPTY_DRAFT: DraftVehicle = {
  game: 'Forza Horizon 5', year: '', make: '', model: '', pi: '', weight: '',
  front: '', power: '', torque: '', wheelbase: '', track: '', tireDiameter: '', drivetrain: 'Unknown', adjustableAero: null, notes: ''
};
const palette = {
  bg: '#080A0D', panel: '#11161C', panel2: '#171F27', raised: '#202A34',
  line: '#2A3540', white: '#F3F5F7', muted: '#8995A1', silver: '#C4CDD5',
  green: '#65C79A', orange: '#F08A45', red: '#E27676'
};
const styles = makeStyles();

function activeBuild(vehicle: Vehicle): BuildProfile {
  return vehicle.builds.find(b => b.id === vehicle.activeBuildId) || vehicle.builds[0] || EMPTY_BUILD;
}
function buildSignature(build: BuildProfile): string {
  return Object.keys(build.upgrades).sort().map(k => k + ':' + [...(build.upgrades[k] || [])].sort().join(',')).join('|');
}
function migrateVehicles(input: any[]): Vehicle[] {
  if (!Array.isArray(input)) return [];
  return input.map((raw: any, index: number) => {
    if (Array.isArray(raw.builds) && raw.builds.length) return raw as Vehicle;
    const build: BuildProfile = {
      id: uid(), name: typeof raw.build === 'string' && raw.build ? raw.build : 'Imported build',
      upgrades: raw.upgrades && typeof raw.upgrades === 'object' ? raw.upgrades : {}, updatedAt: Date.now()
    };
    return {
      ...raw,
      id: String(raw.id || 'imported-' + index), game: GAMES.includes(raw.game) ? raw.game : 'Unknown',
      year: String(raw.year || ''), make: String(raw.make || 'Unknown'), model: String(raw.model || 'Vehicle'),
      pi: String(raw.pi || ''), className: String(raw.className || String(raw.pi || '').split(' ')[0] || '—'),
      weight: String(raw.weight || ''), front: String(raw.front || ''),
      drivetrain: ['AWD', 'RWD', 'FWD'].includes(raw.drivetrain) ? raw.drivetrain : 'Unknown',
      power: String(raw.power || ''), torque: String(raw.torque || ''),
      wheelbase: String(raw.wheelbase || ''), track: String(raw.track || ''),
      tireDiameter: String(raw.tireDiameter || ''), builds: [build], activeBuildId: build.id,
      notes: String(raw.notes || '')
    } as Vehicle;
  });
}
function AppText({ children, style }: { children: React.ReactNode; style?: any }) {
  return <Text style={[styles.text, style]}>{children}</Text>;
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
    style={({ pressed }) => [styles.button, variantStyle, compact && styles.buttonCompact, stretch && styles.buttonStretch,
      disabled && styles.buttonDisabled, pressed && !disabled && styles.buttonPressed]}>
    <AppText style={[styles.buttonText, variant === 'primary' && styles.buttonTextPrimary, compact && styles.buttonTextCompact]}>{title}</AppText>
  </Pressable>;
}
function Chip({ title, selected, onPress }: { title: string; selected: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress}
    style={[styles.chip, selected && styles.chipSelected]}>
    <AppText style={[styles.chipText, selected && styles.chipTextSelected]}>{title}</AppText>
  </Pressable>;
}
function Field({ label, value, onChangeText, placeholder, keyboardType = 'default', multiline = false }: {
  label: string; value: string; onChangeText: (v: string) => void; placeholder?: string; keyboardType?: 'default' | 'numeric' | 'decimal-pad'; multiline?: boolean;
}) {
  return <View style={styles.field}><Label>{label}</Label><TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText}
    placeholder={placeholder || label} placeholderTextColor={palette.muted} keyboardType={keyboardType}
    multiline={multiline} autoCapitalize={multiline ? 'sentences' : keyboardType === 'default' ? 'words' : 'none'}
    style={[styles.input, multiline && styles.multilineInput]} /></View>;
}
function SectionTitle({ title, trailing }: { title: string; trailing?: string }) {
  return <View style={styles.sectionHeader}><AppText style={styles.sectionTitle}>{title}</AppText>
    {trailing ? <AppText style={styles.micro}>{trailing}</AppText> : <View style={styles.rule} />}</View>;
}
function Stat({ value, label }: { value: string; label: string }) {
  return <View style={styles.stat}><AppText style={styles.statValue}>{value}</AppText><Label>{label}</Label></View>;
}
function DemoNotice({ children }: { children: React.ReactNode }) {
  return <View style={styles.notice}><AppText style={styles.noticeText}>{children}</AppText></View>;
}

export default function App() {
  const [screen, setScreen] = useState<Screen>('Garage');
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState('');
  const [tunes, setTunes] = useState<Tune[]>([]);
  const [values, setValues] = useState<Record<string, (number | null)[]>>(cloneValues);
  const [manualInputs, setManualInputs] = useState<Record<string, string[]>>({});
  const [tuneTab, setTuneTab] = useState('Tires');
  const [discipline, setDiscipline] = useState(HORIZON_DISCIPLINES[0]);
  const [preferences, setPreferences] = useState<Preferences>({ units: 'Metric', precision: 1, haptics: true, preferredGame: 'Forza Horizon 5', onboardingComplete: false, reducedMotion: false });
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [lapMode, setLapMode] = useState('Circuit');
  const [addOpen, setAddOpen] = useState(false);
  const [editingVehicleId, setEditingVehicleId] = useState<string | null>(null);
  const [garageQuery, setGarageQuery] = useState('');
  const [draftUnits, setDraftUnits] = useState<'Metric' | 'Imperial'>('Metric');
  const [draftUnitsConfirmed, setDraftUnitsConfirmed] = useState(true);
  const [setupQuery, setSetupQuery] = useState('');
  const [exportOpen, setExportOpen] = useState(false);
  const [exportText, setExportText] = useState('');
  const [importText, setImportText] = useState('');
  const [lapChannel, setLapChannel] = useState('Speed');
  const [lapSessionOpen, setLapSessionOpen] = useState(false);
  const [draft, setDraft] = useState<DraftVehicle>(EMPTY_DRAFT);
  const [loaded, setLoaded] = useState(false);
  const [persistenceWritable, setPersistenceWritable] = useState(true);
  const [engineCapabilities, setEngineCapabilities] = useState<EngineCapabilities | null>(null);
  const [engineSolution, setEngineSolution] = useState<EngineSolution | null>(null);
  const [engineBusy, setEngineBusy] = useState(false);

  const [recoveryMessage, setRecoveryMessage] = useState('');
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const restored = await restoreWorkspace(AsyncStorage);
        if (!alive) return;
        const data = restored.workspace;
        setPersistenceWritable(restored.status !== 'recovered');
        setVehicles(migrateVehicles(data.vehicles));
        setTunes(Array.isArray(data.tunes) ? data.tunes as Tune[] : []);
        const restoredPreferences = data.preferences as Partial<Preferences>;
        setPreferences(p => ({ ...p, ...restoredPreferences, onboardingComplete: restoredPreferences.onboardingComplete ?? (data.vehicles.length > 0 || restored.status !== 'empty') }));
        setSelectedVehicleId(data.selectedVehicleId || '');
        if (restored.status === 'migrated') setRecoveryMessage('Saved local records were migrated to storage version 3. Original legacy records remain available.');
        if (data.recovery.length) setRecoveryMessage(data.recovery.join(' '));
      } catch (error) {
        setRecoveryMessage(`Local workspace could not be read: ${error instanceof Error ? error.message : 'storage error'}. No demo records were inserted.`);
      } finally { if (alive) setLoaded(true); }
    })();
    return () => { alive = false; };
  }, []);
  useEffect(() => {
    if (!loaded || !persistenceWritable) return;
    saveWorkspace(AsyncStorage, { version: 3, vehicles, tunes, preferences, selectedVehicleId: selectedVehicleId || null, recovery: [] })
      .catch(error => Alert.alert('Storage warning', `The latest local changes could not be saved: ${error instanceof Error ? error.message : 'unknown storage error'}`));
  }, [loaded, persistenceWritable, vehicles, tunes, preferences, selectedVehicleId]);

  const vehicle = vehicles.find(v => v.id === selectedVehicleId) || vehicles[0] || EMPTY_VEHICLE;
  const build = vehicles.length ? activeBuild(vehicle) : EMPTY_BUILD;
  const buildCount = vehicle.builds.length;
  const selectedUpgrades = Object.values(build.upgrades).reduce((n, list) => n + list.length, 0);
  const disciplines = vehicle.game === 'Forza Motorsport (2023)' ? MOTORSPORT_DISCIPLINES : HORIZON_DISCIPLINES;
  const currentSignature = buildSignature(build);
  useEffect(() => {
    let active = true;
    setEngineCapabilities(null);
    setEngineSolution(null);
    const gameId = ENGINE_GAME[vehicle.game];
    if (gameId === undefined) { setEngineCapabilities({ available: false, error: 'No engine mapping exists for this game.' }); return () => { active = false; }; }
    getEngineCapabilities(gameId).then(result => { if (active) setEngineCapabilities(result); });
    return () => { active = false; };
  }, [vehicle.id, vehicle.game]);
  const stylesByScreen = useMemo(() => ({
    Garage: 'Your vehicle profiles and saved configurations.',
    Build: 'Select the exact parts installed on this vehicle.',
    Tune: 'Choose a discipline, then edit the nine Forza tuning categories.',
    Compare: 'Review vehicle and build specifications side by side.',
    Setups: 'Your saved tune profiles, linked to their original build.',
    Laps: 'Explore the future telemetry and lap analysis workspace.',
    Settings: 'Configure the local preview experience.',
    More: 'Additional application workspaces.'
  }), []);

  const updateVehicle = (patch: Partial<Vehicle>) => setVehicles(list => list.map(v => v.id === vehicle.id ? { ...v, ...patch } : v));
  const updateBuild = (patch: Partial<BuildProfile>) => updateVehicle({
    builds: vehicle.builds.map(b => b.id === build.id ? { ...b, ...patch, updatedAt: Date.now() } : b)
  });
  const selectBuild = (id: string) => updateVehicle({ activeBuildId: id });
  const toggleUpgrade = (group: string, item: string) => {
    const existing = build.upgrades[group] || [];
    const next = existing.includes(item) ? existing.filter(x => x !== item) : [...existing, item];
    updateBuild({ upgrades: { ...build.upgrades, [group]: next } });
  };
  const showPending = (feature: string) => Alert.alert(feature, 'This is an interactive preview control. The required product data or feature is not implemented in this prototype.');
  const runEngineComposition = async () => {
    if (!vehicles.some(v => v.id === vehicle.id) || vehicle.physicalInputSource !== 'user-entered') {
      Alert.alert('Physical inputs required', 'The illustrative sample and imported profiles are blocked. Add a vehicle profile and enter its physical values yourself.');
      return;
    }
    if (!vehicle.physicalInputUnits) {
      Alert.alert('Measurement units missing', 'This legacy profile does not record source units. Edit it and explicitly confirm Metric or Imperial before engine input is considered.');
      return;
    }
    if (vehicle.drivetrain === 'Unknown') {
      Alert.alert('Drivetrain required', 'Select a verified or user-entered drivetrain before submitting a tuning request.');
      return;
    }
    if (vehicle.adjustableAero === null || vehicle.adjustableAero === undefined) {
      Alert.alert('Aero status required', 'Choose whether this exact build has adjustable aero. The app will not infer it from the part checklist.');
      return;
    }
    const gameId = ENGINE_GAME[vehicle.game];
    const validation = validateTuningRequest({
      game: { id: vehicle.game, name: vehicle.game, status: 'user_entered', ...(gameId === undefined ? {} : { engineGameId: gameId }) },
      vehicle: {
        id: vehicle.id, gameId: { value: vehicle.game, status: 'user_entered' },
        year: { value: Number(vehicle.year) || null, status: vehicle.year ? 'user_entered' : 'missing' },
        make: { value: vehicle.make || null, status: vehicle.make ? 'user_entered' : 'missing' },
        model: { value: vehicle.model || null, status: vehicle.model ? 'user_entered' : 'missing' },
        pi: { value: vehicle.pi || null, status: vehicle.pi ? 'user_entered' : 'missing' },
        mass: { value: Number(vehicle.weight) || null, status: vehicle.weight ? 'user_entered' : 'missing' },
        frontWeightPercent: { value: Number(vehicle.front) || null, status: vehicle.front ? 'user_entered' : 'missing' },
        drivetrain: { value: vehicle.drivetrain, status: 'user_entered' },
        power: { value: Number(vehicle.power) || null, status: vehicle.power ? 'user_entered' : 'missing' },
        torque: { value: Number(vehicle.torque) || null, status: vehicle.torque ? 'user_entered' : 'missing' },
        wheelbase: { value: Number(vehicle.wheelbase) || null, status: vehicle.wheelbase ? 'user_entered' : 'missing' },
        track: { value: Number(vehicle.track) || null, status: vehicle.track ? 'user_entered' : 'missing' },
        tireDiameter: { value: Number(vehicle.tireDiameter) || null, status: vehicle.tireDiameter ? 'user_entered' : 'missing' },
        adjustableAero: { value: vehicle.adjustableAero, status: 'user_entered' }
      },
      build: { id: build.id, vehicleId: vehicle.id, name: build.name, upgrades: [], updatedAt: build.updatedAt },
      discipline: { id: discipline, gameId: vehicle.game, name: discipline, status: 'unconfirmed_fixture', engineSupported: false },
      physicalUnits: vehicle.physicalInputUnits
    });
    if (!validation.valid) {
      Alert.alert('Tuning request blocked', validation.errors.join('\n'));
      return;
    }
    if (!engineCapabilities?.available || !engineCapabilities.features?.grip_street_tune || !engineCapabilities.rangesVerified || engineCapabilities.catalogEvidence !== 2) {
      Alert.alert('Engine unavailable', engineCapabilities?.error || 'Production catalog and tuning-range evidence are not verified. Fixture-only engine output is blocked.');
      return;
    }
    try {
      const input = toEngineVehicleInput({
        mass: parsePhysicalNumber(vehicle.weight, 'Weight'),
        frontWeightPercent: parsePhysicalNumber(vehicle.front, 'Front weight distribution'),
        wheelbase: parsePhysicalNumber(vehicle.wheelbase, 'Wheelbase'),
        track: parsePhysicalNumber(vehicle.track, 'Track width'),
        tireDiameter: parsePhysicalNumber(vehicle.tireDiameter, 'Tire diameter'),
        drivetrain: vehicle.drivetrain,
        adjustableAero: vehicle.adjustableAero,
        power: parsePhysicalNumber(vehicle.power, 'Power'),
        torque: parsePhysicalNumber(vehicle.torque, 'Torque')
      }, vehicle.physicalInputUnits);
      setEngineBusy(true);
      setEngineSolution(null);
      if (gameId === undefined) throw new Error('Unsupported game; no native engine mapping exists.');
      const result = await composeGripStreet(gameId, { ...input });
      setEngineSolution(result);
      if (!result.success) Alert.alert('Engine calculation failed', result.error || 'The engine rejected this input.');
    } catch (error) {
      Alert.alert('Physical input validation failed', error instanceof Error ? error.message : 'Check all nine physical inputs and the selected unit system.');
    } finally {
      setEngineBusy(false);
    }
  };
  const saveTune = () => {
    const parsed: Record<string, (number | null)[]> = {};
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
    } catch (error) { Alert.alert('Check manual values', error instanceof Error ? error.message : 'Enter finite numeric values.'); return; }
    const item: Tune = {
      id: uid(), vehicleId: vehicle.id, buildId: build.id, buildSignature: currentSignature,
      name: vehicle.make + ' ' + vehicle.model + ' · ' + discipline,
      game: vehicle.game, discipline, values: parsed, notes: '',
      updatedAt: Date.now()
    };
    setValues(parsed);
    setTunes(old => [item, ...old]);
    Alert.alert('Tune profile saved', 'Saved locally as a manually entered preview profile. No game ranges, solver outputs, or performance claims are implied.');
  };
  const addBuild = () => {
    const next: BuildProfile = {
      id: uid(), name: 'New build ' + (vehicle.builds.length + 1),
      upgrades: Object.fromEntries(Object.entries(build.upgrades).map(([k, v]) => [k, [...v]])),
      updatedAt: Date.now()
    };
    updateVehicle({ builds: [...vehicle.builds, next], activeBuildId: next.id });
  };
  const openVehicleEditor = (item: Vehicle) => {
    setEditingVehicleId(item.id);
    setDraft({ game: item.game === 'Unknown' ? (preferences.preferredGame || 'Forza Horizon 5') : item.game,
      year: item.year, make: item.make, model: item.model, pi: item.pi, weight: item.weight, front: item.front,
      power: item.power, torque: item.torque, wheelbase: item.wheelbase, track: item.track,
      tireDiameter: item.tireDiameter, drivetrain: item.drivetrain, adjustableAero: item.adjustableAero ?? null, notes: item.notes || '' });
    setDraftUnits(item.physicalInputUnits || preferences.units);
    setDraftUnitsConfirmed(Boolean(item.physicalInputUnits));
    setAddOpen(true);
  };
  const openVehicleCreator = () => {
    setEditingVehicleId(null);
    setDraft({ ...EMPTY_DRAFT, game: preferences.preferredGame || 'Forza Horizon 5' });
    setDraftUnits(preferences.units);
    setDraftUnitsConfirmed(true);
    setAddOpen(true);
  };
  const addVehicle = () => {
    if (!draft.make.trim() || !draft.model.trim()) {
      Alert.alert('Vehicle identity required', 'Enter a manufacturer and model. Specifications you do not know can remain blank and are never filled from an invented catalog.');
      return;
    }
    if (!draftUnitsConfirmed) {
      Alert.alert('Confirm measurement units', 'This older profile has no saved unit provenance. Select Metric or Imperial in the editor before saving.');
      return;
    }
    try {
      for (const [field, value] of [['Weight', draft.weight], ['Front weight', draft.front], ['Power', draft.power], ['Torque', draft.torque], ['Wheelbase', draft.wheelbase], ['Track width', draft.track], ['Tire diameter', draft.tireDiameter]] as const) {
        if (value.trim()) parsePhysicalNumber(value, field);
      }
    } catch (error) {
      Alert.alert('Check vehicle data', error instanceof Error ? error.message : 'Enter numeric values only.');
      return;
    }
    const existing = editingVehicleId ? vehicles.find(v => v.id === editingVehicleId) : undefined;
    const firstBuild: BuildProfile = { id: uid(), name: 'Stock / unconfigured', upgrades: {}, updatedAt: Date.now() };
    const next: Vehicle = {
      ...(existing || {} as Vehicle), id: existing?.id || uid(), game: draft.game, year: draft.year.trim(), make: draft.make.trim(), model: draft.model.trim(),
      pi: draft.pi.trim(), className: (draft.pi.trim() || '—').split(' ')[0],
      weight: draft.weight.trim(), front: draft.front.trim(), drivetrain: draft.drivetrain,
      power: draft.power.trim(), torque: draft.torque.trim(), wheelbase: draft.wheelbase.trim(), track: draft.track.trim(),
      tireDiameter: draft.tireDiameter.trim(), notes: draft.notes.trim(), builds: existing?.builds || [firstBuild], activeBuildId: existing?.activeBuildId || firstBuild.id,
      physicalInputSource: 'user-entered', physicalInputUnits: draftUnits, adjustableAero: draft.adjustableAero
    };
    setVehicles(old => existing ? old.map(v => v.id === existing.id ? next : v) : [...old, next]);
    setSelectedVehicleId(next.id);
    setDraft({ ...EMPTY_DRAFT, game: preferences.preferredGame || 'Forza Horizon 5' });
    setEditingVehicleId(null);
    setDraftUnitsConfirmed(true);
    setAddOpen(false);
    setScreen(existing ? 'Garage' : 'Build');
  };
  const duplicateVehicle = () => {
    const id = uid();
    const activeIndex = Math.max(0, vehicle.builds.findIndex(b => b.id === vehicle.activeBuildId));
    const builds = vehicle.builds.map(b => ({ ...b, id: uid(), upgrades: Object.fromEntries(Object.entries(b.upgrades).map(([k, values]) => [k, [...values]])) }));
    const copy = { ...vehicle, id, builds, activeBuildId: builds[activeIndex]?.id || builds[0].id };
    setVehicles(old => [...old, copy]);
    setSelectedVehicleId(id);
    setScreen('Garage');
  };
  const deleteVehicle = () => {
    Alert.alert('Delete vehicle profile?', 'This also removes its local tune profiles.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => {
        const remaining = vehicles.filter(v => v.id !== vehicle.id);
        setVehicles(remaining);
        setSelectedVehicleId(remaining[0]?.id || '');
        setTunes(old => old.filter(t => t.vehicleId !== vehicle.id));
        setScreen('Garage');
      }}
    ]);
  };
  const loadTune = (tune: Tune) => {
    const target = vehicles.find(v => v.id === tune.vehicleId);
    if (!target) { Alert.alert('Vehicle unavailable', 'The vehicle linked to this tune no longer exists.'); return; }
    const targetBuild = target.builds.find(b => b.id === tune.buildId);
    setSelectedVehicleId(target.id);
    if (targetBuild) setVehicles(old => old.map(v => v.id === target.id ? { ...v, activeBuildId: targetBuild.id } : v));
    setValues(Object.fromEntries(Object.entries(tune.values).map(([k, v]) => [k, [...v]])));
    setManualInputs(Object.fromEntries(Object.entries(tune.values).map(([k, v]) => [k, v.map(value => value === null ? '' : String(value))])));
    setDiscipline(tune.discipline);
    setScreen('Tune');
    if (!targetBuild || buildSignature(targetBuild) !== tune.buildSignature) {
      Alert.alert('Build configuration changed', 'This saved tune may no longer match the current installed upgrades.');
    }
  };
  const openWorkspaceExport = () => {
    setExportText(JSON.stringify({ version: 3, vehicles, tunes, preferences, selectedVehicleId: selectedVehicleId || null, recovery: [] }, null, 2));
    setExportOpen(true);
  };
  const importWorkspaceFromText = () => {
    try {
      const parsed = JSON.parse(importText);
      if (!parsed || parsed.version !== 3 || !Array.isArray(parsed.vehicles) || !Array.isArray(parsed.tunes)) throw new Error('Expected an ATLAS local workspace JSON export (version 3) with vehicles and tunes arrays.');
      if (!parsed.vehicles.every((v: any) => v && typeof v === 'object' && typeof v.id === 'string') || !parsed.tunes.every((t: any) => t && typeof t === 'object' && typeof t.id === 'string' && typeof t.vehicleId === 'string' && t.values && typeof t.values === 'object')) throw new Error('The file contains malformed vehicle or tune records.');
      const importedVehicles = migrateVehicles(parsed.vehicles);
      Alert.alert('Replace local workspace?', `Import ${importedVehicles.length} vehicle profile(s) and ${parsed.tunes.length} setup(s), replacing the current on-device workspace?`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Replace local data', style: 'destructive', onPress: () => {
          const importedPrefs = parsed.preferences && typeof parsed.preferences === 'object' ? parsed.preferences : {};
          setVehicles(importedVehicles);
          setTunes(parsed.tunes as Tune[]);
          setSelectedVehicleId(importedVehicles.some(v => v.id === parsed.selectedVehicleId) ? parsed.selectedVehicleId : importedVehicles[0]?.id || '');
          setPreferences(p => ({ ...p, ...importedPrefs, onboardingComplete: true }));
          setManualInputs({}); setValues(cloneValues()); setRecoveryMessage('Imported a local ATLAS workspace JSON file.');
          setExportOpen(false); setImportText(''); setScreen('Garage');
        }}
      ]);
    } catch (error) { Alert.alert('Import failed', error instanceof Error ? error.message : 'The local workspace JSON could not be read.'); }
  };

  const header = (eyebrow: string, heading: string, subtitle: string) => (
    <View style={styles.pageHeader}><Label>{eyebrow}</Label><AppText style={styles.pageTitle}>{heading}</AppText>
      <AppText style={styles.pageSubtitle}>{subtitle}</AppText></View>
  );
  const vehiclePicker = <View style={styles.chipWrap}>{vehicles.map(v =>
    <Chip key={v.id} title={v.make + ' ' + v.model} selected={v.id === vehicle.id} onPress={() => setSelectedVehicleId(v.id)} />)}</View>;
  const gamePicker = <View style={styles.chipWrap}>{GAMES.map(g =>
    <Chip key={g} title={g.replace('Forza ', '').replace(' (2023)', '')} selected={vehicle.game === g}
      onPress={() => { updateVehicle({ game: g }); setDiscipline(g === 'Forza Motorsport (2023)' ? MOTORSPORT_DISCIPLINES[0] : HORIZON_DISCIPLINES[0]); }} />)}</View>;
  const metricRows = [
    ['GAME', vehicle.game], ['PERFORMANCE INDEX', vehicle.pi], ['CLASS', vehicle.className],
    [`WEIGHT (${unitLabels(preferences.units).mass})`, displayPhysical(vehicle.weight, 'mass', vehicle.physicalInputUnits, preferences.units, preferences.precision)],
    ['FRONT WEIGHT (%)', vehicle.front], ['DRIVETRAIN', vehicle.drivetrain],
    [`POWER (${unitLabels(preferences.units).power})`, displayPhysical(vehicle.power, 'power', vehicle.physicalInputUnits, preferences.units, preferences.precision)],
    [`TORQUE (${unitLabels(preferences.units).torque})`, displayPhysical(vehicle.torque, 'torque', vehicle.physicalInputUnits, preferences.units, preferences.precision)],
    [`WHEELBASE (${unitLabels(preferences.units).length})`, displayPhysical(vehicle.wheelbase, 'length', vehicle.physicalInputUnits, preferences.units, preferences.precision)],
    [`TRACK WIDTH (${unitLabels(preferences.units).length})`, displayPhysical(vehicle.track, 'length', vehicle.physicalInputUnits, preferences.units, preferences.precision)],
    [`TIRE DIAMETER (${unitLabels(preferences.units).length})`, displayPhysical(vehicle.tireDiameter, 'length', vehicle.physicalInputUnits, preferences.units, preferences.precision)]
  ];

  const visibleVehicles = vehicles.filter(v => `${v.make} ${v.model} ${v.year} ${v.game} ${v.pi} ${v.drivetrain}`.toLowerCase().includes(garageQuery.trim().toLowerCase()));
  const visibleTunes = tunes.filter(t => `${t.name} ${t.discipline} ${t.game} ${vehicles.find(v => v.id === t.vehicleId)?.make || ''} ${vehicles.find(v => v.id === t.vehicleId)?.model || ''}`.toLowerCase().includes(setupQuery.trim().toLowerCase()));
  let body: React.ReactNode = null;
  if (!preferences.onboardingComplete) {
    body = <>
      {header('ATLAS-D.B.P · LOCAL WORKSPACE', 'Set your baseline', 'Choose the Forza title you work with most. You can change this any time in Garage or Settings.')}
      <Card><Label>YOUR FORZA TITLE</Label><View style={styles.disciplineGrid}>{GAMES.map(g => <Chip key={g} title={g} selected={(preferences.preferredGame || 'Forza Horizon 5') === g} onPress={() => setPreferences(p => ({ ...p, preferredGame: g }))} />)}</View>
        <View style={styles.divider} /><AppText style={styles.cardHeading}>Local by design</AppText>
        <AppText style={styles.pageSubtitle}>Vehicle profiles, builds, and setups stay on this device. No account, network connection, cloud sync, or analytics are required.</AppText>
        <DemoNotice>Catalog entries are not assumed. You choose which specifications to enter; unknown values stay blank. Engine calculations remain gated by verified support and evidence.</DemoNotice>
        <Button title="OPEN YOUR GARAGE" variant="primary" onPress={() => setPreferences(p => ({ ...p, onboardingComplete: true }))} />
      </Card>
    </>;
  } else if (screen === 'Garage') {
    body = <>
      {header('VEHICLE WORKSPACE', 'Garage', 'Your vehicles, build configurations, and tune readiness.')}
      <Card style={styles.heroCard}>
        {vehicles.length === 0 ? <><AppText style={styles.heroName}>No vehicle selected</AppText><AppText style={styles.pageSubtitle}>Create a profile from known, user-entered facts to begin the local workflow.</AppText><Button title="+ ADD VEHICLE PROFILE" variant="primary" onPress={openVehicleCreator} /></> : <><View style={styles.heroTop}><View style={styles.heroMonogram}><AppText style={styles.heroMonogramText}>{(vehicle.make || '?').slice(0, 1).toUpperCase()}</AppText></View>
          <View style={styles.heroIdentity}><Label>ACTIVE VEHICLE</Label><AppText style={styles.heroName}>{vehicle.make || 'Vehicle identity missing'} {vehicle.model}</AppText>
            <AppText style={styles.pageSubtitle}>{vehicle.year || 'Year unknown'}  ·  {vehicle.game}</AppText></View>
          <View style={styles.classBadge}><AppText style={styles.classBadgeText}>{vehicle.pi}</AppText></View></View>
        <View style={styles.heroMetrics}><Stat value={vehicle.drivetrain} label="DRIVE" /><Stat value={vehicle.weight} label="WEIGHT" /><Stat value={vehicle.front} label="FRONT" /></View>
        <View style={styles.buttonRow}><Button title="OPEN BUILD" onPress={() => setScreen('Build')} /><Button title="CREATE TUNE" variant="primary" onPress={() => setScreen('Tune')} /></View></>}
      </Card>
      <View style={styles.statsRow}><Stat value={String(vehicles.length).padStart(2, '0')} label="VEHICLES" /><Stat value={String(tunes.length).padStart(2, '0')} label="TUNE PROFILES" /><Stat value={String(vehicles.reduce((n, v) => n + v.builds.length, 0)).padStart(2, '0')} label="BUILDS" /></View>
      <SectionTitle title="VEHICLE PROFILES" trailing={vehicles.length + ' SAVED'} />
      <TextInput accessibilityLabel="Search vehicle profiles" value={garageQuery} onChangeText={setGarageQuery} placeholder="Search make, model, game, year, class…" placeholderTextColor={palette.muted} style={styles.input} />
      {visibleVehicles.map(v => <Pressable key={v.id} onPress={() => setSelectedVehicleId(v.id)}
        style={[styles.vehicleCard, v.id === vehicle.id && styles.vehicleCardActive]}>
        <View style={styles.vehicleMark}><AppText style={styles.vehicleMarkText}>{(v.make || '?').slice(0, 1).toUpperCase()}</AppText></View>
        <View style={styles.vehicleInfo}><AppText style={styles.vehicleName}>{v.make} {v.model}</AppText>
          <AppText style={styles.smallMuted}>{v.game} · {v.year} · {v.pi}</AppText></View>
          <AppText style={styles.vehicleState}>{v.id === vehicle.id ? 'ACTIVE' : 'SELECT'}</AppText>
      </Pressable>)}
      {visibleVehicles.length === 0 && vehicles.length > 0 ? <DemoNotice>No profiles match “{garageQuery}”. Clear the search to see all vehicles.</DemoNotice> : null}
      {vehicles.length ? <View style={styles.buttonRow}><Button title="EDIT PROFILE" onPress={() => openVehicleEditor(vehicle)} /><Button title="DUPLICATE" onPress={duplicateVehicle} /></View> : null}
      {vehicles.length ? <Button title="DELETE ACTIVE VEHICLE" variant="danger" onPress={deleteVehicle} /> : null}
      <Button title="+ ADD VEHICLE PROFILE" variant="primary" onPress={openVehicleCreator} />
      {vehicles.length === 0 ? <DemoNotice>NO VEHICLES SAVED · Add a vehicle using values you know. ATLAS does not insert a demo vehicle or infer specifications.</DemoNotice> : null}{recoveryMessage ? <DemoNotice>{recoveryMessage}</DemoNotice> : null}
    </>;
  } else if (screen === 'Build') {
    body = <>
      {header('CONFIGURATION WORKSPACE', 'Vehicle build', 'The installed parts define the vehicle that will be tuned.')}
      <Card><Label>SELECT VEHICLE</Label>{vehiclePicker}
        <View style={styles.divider} /><View style={styles.rowBetween}><AppText style={styles.cardHeading}>{vehicle.make || 'Vehicle identity missing'} {vehicle.model}</AppText>
          <AppText style={styles.pillTag}>{vehicle.pi}</AppText></View>
        <View style={styles.dataGrid}>{metricRows.map(([k, v]) => <View key={k} style={styles.dataCell}><Label>{k}</Label><AppText style={styles.dataValue}>{v}</AppText></View>)}</View>
      </Card>
      <Card><View style={styles.rowBetween}><View><Label>BUILD CONFIGURATIONS</Label><AppText style={styles.cardHeading}>{buildCount} saved {buildCount === 1 ? 'build' : 'builds'}</AppText></View>
        <Button title="+ NEW BUILD" compact onPress={addBuild} /></View>
        <View style={styles.chipWrap}>{vehicle.builds.map(b => <Chip key={b.id} title={b.name} selected={b.id === build.id} onPress={() => selectBuild(b.id)} />)}</View>
        <Field label="BUILD NAME" value={build.name} onChangeText={name => updateBuild({ name })} placeholder="Name this installed configuration" />
        <AppText style={styles.smallMuted}>{selectedUpgrades} upgrade selections · {vehicle.drivetrain} · updated locally</AppText>
      </Card>
      <View style={styles.rowBetween}><AppText style={styles.sectionTitle}>INSTALLED UPGRADES</AppText><AppText style={styles.micro}>{selectedUpgrades} SELECTED</AppText></View>
      {Object.entries(UPGRADE_GROUPS).map(([group, items]) => <Card key={group}>
        <View style={styles.rowBetween}><AppText style={styles.cardHeading}>{group}</AppText>
          <AppText style={styles.micro}>{(build.upgrades[group] || []).length} SELECTED</AppText></View>
        <View style={styles.upgradeGrid}>{items.map(item => {
          const selected = (build.upgrades[group] || []).includes(item);
          return <Pressable key={item} accessibilityRole="checkbox" accessibilityState={{ checked: selected }}
            onPress={() => toggleUpgrade(group, item)} style={[styles.upgradeOption, selected && styles.upgradeOptionSelected]}>
            <AppText style={[styles.upgradeCheck, selected && styles.upgradeCheckSelected]}>{selected ? '✓' : '+'}</AppText>
            <AppText style={styles.upgradeLabel}>{item}</AppText>
          </Pressable>;
        })}</View>
      </Card>)}
      <Button title="CONTINUE TO TUNE  →" variant="primary" onPress={() => setScreen('Tune')} />
      <Button title="DELETE VEHICLE PROFILE" variant="quiet" onPress={deleteVehicle} />
      <DemoNotice>USER-REPORTED BUILD · Selections are your notes about installed parts, not verified catalog compatibility. Unknown parts are not sent to the engine.</DemoNotice>
    </>;
  } else if (screen === 'Tune') {
    const savedForBuild = tunes.filter(t => t.vehicleId === vehicle.id && t.buildId === build.id);
    const stale = savedForBuild.some(t => t.buildSignature !== currentSignature);
    body = <>
      {header('TUNING WORKSPACE', 'Tune', 'Tune the selected build for a specific driving discipline.')}
      <Card><Label>ACTIVE VEHICLE & BUILD</Label><View style={styles.rowBetween}><AppText style={styles.cardHeading}>{vehicle.make || 'Vehicle identity missing'} {vehicle.model}</AppText><AppText style={styles.pillTag}>{vehicle.pi}</AppText></View>
        <AppText style={styles.smallMuted}>{build.name} · {selectedUpgrades} upgrades selected</AppText>
        <Button title="EDIT INSTALLED UPGRADES" compact onPress={() => setScreen('Build')} />
        <View style={styles.divider} /><Label>GAME</Label>{gamePicker}
        <Label>TUNE DISCIPLINE</Label><View style={styles.disciplineGrid}>{disciplines.map(d =>
          <Chip key={d} title={d} selected={discipline === d} onPress={() => setDiscipline(d)} />)}</View>
        <AppText style={styles.smallMuted}>Discipline labels are unverified prototype options. No selected option is treated as engine-supported; tuning requests remain blocked until evidence is available.</AppText>
      </Card>
      <Card><View style={styles.rowBetween}><AppText style={styles.cardHeading}>ENGINE STATUS</AppText><AppText style={styles.pillTag}>{engineCapabilities?.available ? 'NATIVE MODULE' : 'UNAVAILABLE'}</AppText></View>
        <AppText style={styles.smallMuted}>{engineCapabilities?.available
          ? `ABI ${engineCapabilities.abiVersion ?? '—'} · ${engineCapabilities.engineVersion ?? 'engine version unavailable'} · ${vehicle.game}`
          : engineCapabilities?.error || 'Checking local native engine…'}</AppText>
        {engineCapabilities?.available ? <>
          <AppText style={styles.smallMuted}>Grip-Street support: {engineCapabilities.features?.grip_street_tune ? 'yes' : 'no'} · Verified ranges: {engineCapabilities.rangesVerified ? 'yes' : 'no'} · Catalog evidence: {engineCapabilities.catalogEvidence === 2 ? 'verified' : engineCapabilities.catalogEvidence === 1 ? 'unconfirmed fixture' : 'missing'} · Embedded catalog count: {engineCapabilities.catalogCount ?? '—'}</AppText>
          {!engineCapabilities.rangesVerified || engineCapabilities.catalogEvidence !== 2 ? <DemoNotice>FIXTURE / UNVERIFIED ENGINE DATA · Production tuning is disabled until verified catalog evidence and slider ranges are available. Raw fixture output is not shown as a solution.</DemoNotice> : null}
          {!engineCapabilities.features?.lap_analytics ? <AppText style={styles.smallMuted}>Lap Analytics is a separate component and is not exposed by this engine ABI.</AppText> : null}
        </> : null}
        <Button title={engineBusy ? 'CALCULATING…' : 'RUN VERIFIED ENGINE TUNING'} variant="primary" disabled={engineBusy || !engineCapabilities?.available || !engineCapabilities.features?.grip_street_tune || !engineCapabilities.rangesVerified || engineCapabilities.catalogEvidence !== 2} onPress={runEngineComposition} />
        {engineCapabilities?.rangesVerified && engineCapabilities.catalogEvidence === 2 && engineSolution?.success && engineSolution.values ? <View style={styles.engineResults}>
          <AppText style={styles.parameterName}>Native ABI output · {engineSolution.rangeEvidenceStatus || 'evidence unknown'}</AppText>
          {Object.entries(engineSolution.values).map(([key, value]) => <View key={key} style={styles.dataRow}><AppText style={styles.smallMuted}>{key}</AppText><AppText style={styles.dataValue}>{String(value)}</AppText></View>)}
          {engineSolution.notes ? <AppText style={styles.smallMuted}>Engine notes: {engineSolution.notes}</AppText> : null}
          <AppText style={styles.smallMuted}>Raw engine units are shown as returned. They are intentionally not copied into the manual preview sliders because game-specific slider mappings remain unverified.</AppText>
        </View> : null}
      </Card>
      <View style={styles.rowBetween}><AppText style={styles.sectionTitle}>TUNING ADJUSTMENTS</AppText><AppText style={styles.micro}>09 CATEGORIES</AppText></View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRail}>
        {TABS.map(tab => <Pressable key={tab} onPress={() => setTuneTab(tab)} style={[styles.tuneTab, tuneTab === tab && styles.tuneTabActive]}>
          <AppText style={[styles.tuneTabText, tuneTab === tab && styles.tuneTabTextActive]}>{tab.toUpperCase()}</AppText></Pressable>)}
      </ScrollView>
      <Card><View style={styles.rowBetween}><View><AppText style={styles.cardHeading}>{tuneTab}</AppText><AppText style={styles.smallMuted}>Manual preview · raw value only</AppText></View>
        <Button title="RESET CATEGORY" compact onPress={() => {
          setManualInputs(old => ({ ...old, [tuneTab]: [] }));
          setValues(old => { const next = { ...old }; delete next[tuneTab]; return next; });
        }} /></View>
        {(PARAMS[tuneTab] || []).map((parameter, index) => <View key={parameter} style={styles.parameterRow}>
          <View style={styles.parameterInfo}><AppText style={styles.parameterName}>{parameter}</AppText><AppText style={styles.micro}>Range / unit not verified</AppText></View>
          <TextInput accessibilityLabel={`Manual raw value for ${parameter}`} value={manualInputs[tuneTab]?.[index] || ''} onChangeText={text => setManualInputs(old => {
            const next = [...(old[tuneTab] || [])]; next[index] = text; return { ...old, [tuneTab]: next };
          })} placeholder="—" placeholderTextColor={palette.muted} keyboardType="decimal-pad" style={styles.manualValueInput} />
        </View>)}
        <DemoNotice>MANUAL / UNVERIFIED · Values are your editable notes only. Slider ranges, units, and mappings are not validated; nothing here is sent to the native solver or shown as a recommendation.</DemoNotice>
      </Card>
      <Card><Label>PROFILE ACTIONS</Label><Button title="SAVE TUNE PROFILE" variant="primary" onPress={saveTune} />
        <Button title={'VIEW SAVED PROFILES (' + savedForBuild.length + ')'} onPress={() => setScreen('Setups')} />
        {stale ? <DemoNotice>BUILD CHANGED · At least one saved tune was created against a different upgrade configuration.</DemoNotice> : null}
      </Card>
    </>;
  } else if (screen === 'Compare') {
    const compare = compareIds.map(id => vehicles.find(v => v.id === id)).filter(Boolean) as Vehicle[];
    const comparisonPair = compare.length === 2 ? compare : null;
    const deltaRow = (title: string, field: 'weight' | 'power' | 'torque' | 'wheelbase' | 'track' | 'tireDiameter', kind: 'mass' | 'power' | 'torque' | 'length') => {
      if (!comparisonPair) return null;
      const [a, b] = comparisonPair;
      const left = physicalValueInUnits(a[field], kind, a.physicalInputUnits, preferences.units);
      const right = physicalValueInUnits(b[field], kind, b.physicalInputUnits, preferences.units);
      const labels = unitLabels(preferences.units);
      const unit = kind === 'mass' ? labels.mass : kind === 'power' ? labels.power : kind === 'torque' ? labels.torque : labels.length;
      const delta = left === null || right === null ? '— · missing value or source units' : `${(right - left > 0 ? '+' : '')}${(right - left).toFixed(preferences.precision)} ${unit}`;
      return <View key={title} style={styles.dataRow}><AppText style={styles.smallMuted}>{title} · B − A</AppText><AppText style={styles.dataValue}>{delta}</AppText></View>;
    };
    body = <>
      {header('VEHICLE ANALYSIS', 'Compare', 'Select up to two vehicles to review their configurations.')}
      <Card><Label>SELECT VEHICLES</Label>{vehicles.map(v => <Pressable key={v.id}
        onPress={() => setCompareIds(old => old.includes(v.id) ? old.filter(x => x !== v.id) : old.length < 2 ? [...old, v.id] : [old[1], v.id])}
        style={[styles.compareSelect, compareIds.includes(v.id) && styles.vehicleCardActive]}>
        <AppText style={styles.upgradeCheck}>{compareIds.includes(v.id) ? '✓' : '○'}</AppText>
        <View style={styles.vehicleInfo}><AppText style={styles.vehicleName}>{v.make} {v.model}</AppText>
          <AppText style={styles.smallMuted}>{v.game} · {v.pi} · {v.drivetrain}</AppText></View></Pressable>)}
        <AppText style={styles.smallMuted}>Choose one or two profiles. Selecting a third replaces the oldest selection.</AppText>
      </Card>
      {(compare.length ? compare : [vehicle]).map(v => {
        const b = activeBuild(v);
        return <Card key={v.id}><View style={styles.rowBetween}><AppText style={styles.cardHeading}>{v.make} {v.model}</AppText><AppText style={styles.pillTag}>{v.pi}</AppText></View>
          {[
            ['Game', v.game], ['Class', v.className], ['Weight', displayPhysical(v.weight, 'mass', v.physicalInputUnits, preferences.units, preferences.precision)], ['Front weight', v.front ? `${v.front}%` : '—'],
            ['Drivetrain', v.drivetrain], ['Power', displayPhysical(v.power, 'power', v.physicalInputUnits, preferences.units, preferences.precision)], ['Torque', displayPhysical(v.torque, 'torque', v.physicalInputUnits, preferences.units, preferences.precision)],
            ['Active build', b.name], ['Installed upgrades', String(Object.values(b.upgrades).reduce((n, a) => n + a.length, 0))]
          ].map(([k, val]) => <View key={k} style={styles.dataRow}><AppText style={styles.smallMuted}>{k}</AppText><AppText style={styles.dataValue}>{val}</AppText></View>)}
        </Card>;
      })}
      {comparisonPair ? <Card><Label>PHYSICAL SPECIFICATION DIFFERENCES · B − A</Label>{deltaRow('Weight', 'weight', 'mass')}{deltaRow('Power', 'power', 'power')}{deltaRow('Torque', 'torque', 'torque')}{deltaRow('Wheelbase', 'wheelbase', 'length')}{deltaRow('Track width', 'track', 'length')}{deltaRow('Tire diameter', 'tireDiameter', 'length')}</Card> : null}
      <DemoNotice>SPECIFICATION COMPARISON ONLY · Deltas use each profile's saved source units and the selected display units. Missing values or unknown units remain explicit. No performance prediction is calculated.</DemoNotice>
    </>;
  } else if (screen === 'Setups') {
    body = <>
      {header('TUNE LIBRARY', 'Saved setups', 'Tune profiles stay linked to the vehicle build used when saved.')}
      <View style={styles.statsRow}><Stat value={String(tunes.length).padStart(2, '0')} label="PROFILES" /><Stat value={String(vehicles.length).padStart(2, '0')} label="VEHICLES" /><Stat value={String(new Set(tunes.map(t => t.discipline)).size).padStart(2, '0')} label="DISCIPLINES" /></View>
      {tunes.length > 0 ? <TextInput accessibilityLabel="Search saved setups" value={setupQuery} onChangeText={setSetupQuery} placeholder="Search setup, vehicle, game, discipline…" placeholderTextColor={palette.muted} style={styles.input} /> : null}
      {tunes.length === 0 ? <Card><AppText style={styles.cardHeading}>No saved tune profiles</AppText><AppText style={styles.smallMuted}>Save a manual tune profile from the Tune workspace to populate this library. No demo vehicle or tune data is inserted.</AppText><Button title="OPEN TUNE WORKSPACE" variant="primary" onPress={() => setScreen('Tune')} /></Card> :
        visibleTunes.map(t => {
          const owner = vehicles.find(v => v.id === t.vehicleId);
          const savedBuild = owner?.builds.find(b => b.id === t.buildId);
          const isStale = !savedBuild || buildSignature(savedBuild) !== t.buildSignature;
          return <Card key={t.id}><View style={styles.rowBetween}><AppText style={styles.cardHeading}>{t.discipline}</AppText><AppText style={styles.pillTag}>MANUAL / LOCAL</AppText></View>
            <Field label="SETUP NAME" value={t.name} onChangeText={name => setTunes(old => old.map(x => x.id === t.id ? { ...x, name } : x))} />
            <AppText style={styles.vehicleName}>{owner ? owner.make + ' ' + owner.model : 'Vehicle unavailable'}</AppText>
            <AppText style={styles.smallMuted}>{t.game} · {savedBuild?.name || 'Original build unavailable'}</AppText>
            <AppText style={styles.micro}>{new Date(t.updatedAt).toLocaleDateString()} · {Object.keys(t.values).length} adjustment categories</AppText>
            <TextInput accessibilityLabel={'Notes for ' + t.name} value={t.notes || ''} onChangeText={notes => setTunes(old => old.map(x => x.id === t.id ? { ...x, notes } : x))} placeholder="Local notes: conditions, priorities, or reminders" placeholderTextColor={palette.muted} multiline style={[styles.input, { minHeight: 65, textAlignVertical: 'top' }]} />
            {isStale ? <DemoNotice>BUILD MISMATCH · Review this tune before reuse.</DemoNotice> : null}
            <View style={styles.buttonRow}><Button title="LOAD / RESTORE" compact stretch onPress={() => loadTune(t)} /><Button title="DUPLICATE" compact stretch onPress={() => setTunes(old => [{ ...t, id: uid(), name: t.name + ' copy', values: Object.fromEntries(Object.entries(t.values).map(([k, v]) => [k, [...v]])), updatedAt: Date.now() }, ...old])} /></View>
            <Button title="DELETE SETUP" compact variant="danger" onPress={() => Alert.alert('Delete tune profile?', 'This only removes the local setup record.', [
              { text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => setTunes(old => old.filter(x => x.id !== t.id)) }
            ])} />
          </Card>;
        })}
    </>;
  } else if (screen === 'Laps') {
    const sessionTypes = vehicle.game === 'Forza Motorsport (2023)'
      ? ['Circuit', 'Oval / Speedway', 'Drift']
      : ['Circuit', 'Street', 'Drift', 'Rally', 'Drag', 'Cross-Country'];
    body = <>
      {header('TELEMETRY WORKSPACE', 'Lap analysis', 'Review session structure and clearly labeled sample analysis.')}
      <Card><Label>ACTIVE VEHICLE</Label><AppText style={styles.cardHeading}>{vehicle.make || 'No vehicle selected'} {vehicle.model}</AppText>
        <AppText style={styles.smallMuted}>{vehicle.game} · {build.name}</AppText>
        <Label>SESSION TYPE</Label><View style={styles.chipWrap}>{sessionTypes.map(m => <Chip key={m} title={m} selected={lapMode === m} onPress={() => setLapMode(m)} />)}</View>
      </Card>
      <Card><View style={styles.rowBetween}><View><AppText style={styles.cardHeading}>SAMPLE SESSION · UI DEMO</AppText><AppText style={styles.smallMuted}>Synthetic values · not imported telemetry</AppText></View><AppText style={styles.pillTag}>DEMO DATA</AppText></View>
        <AppText style={styles.vehicleName}>Reference run 01 · {lapMode}</AppText>
        <AppText style={styles.smallMuted}>Deterministic local sample · no source file, game session, or vehicle telemetry is claimed.</AppText>
        <Button title={lapSessionOpen ? 'CLOSE SAMPLE DETAIL' : 'OPEN SAMPLE DETAIL'} variant="primary" onPress={() => setLapSessionOpen(open => !open)} />
      </Card>
      {lapSessionOpen ? <>
        <Card><View style={styles.rowBetween}><AppText style={styles.cardHeading}>SESSION SUMMARY</AppText><AppText style={styles.pillTag}>SYNTHETIC</AppText></View>
          <View style={styles.statsRow}><Stat value="04" label="LAPS" /><Stat value="1:42.550" label="BEST LAP" /><Stat value="0.660 s" label="DEMO SPREAD" /></View>
          <AppText style={styles.smallMuted}>Consistency is shown only as a fixed sample illustration; no real driver/session statistic is calculated.</AppText>
        </Card>
        <Card><View style={styles.rowBetween}><AppText style={styles.cardHeading}>LAP & SECTOR SPLITS</AppText><AppText style={styles.micro}>SAMPLE ONLY</AppText></View>
          <View style={styles.dataRow}><AppText style={styles.micro}>LAP</AppText><AppText style={styles.micro}>TIME</AppText><AppText style={styles.micro}>DELTA</AppText></View>
          {SAMPLE_LAPS.map(lap => <View key={lap.lap} style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: palette.line, gap: 6 }}>
            <View style={styles.rowBetween}><AppText style={styles.dataValue}>LAP {lap.lap}</AppText><AppText style={styles.dataValue}>{lap.time}</AppText><AppText style={styles.dataValue}>{lap.delta}</AppText></View>
            <AppText style={styles.micro}>S1 {lap.sectors[0]}  ·  S2 {lap.sectors[1]}  ·  S3 {lap.sectors[2]}</AppText>
          </View>)}
        </Card>
        <Card><View style={styles.rowBetween}><AppText style={styles.cardHeading}>TELEMETRY CHANNEL</AppText><AppText style={styles.pillTag}>SYNTHETIC</AppText></View>
          <View style={styles.chipWrap}>{Object.keys(SAMPLE_CHANNELS).map(channel => <Chip key={channel} title={channel} selected={lapChannel === channel} onPress={() => setLapChannel(channel)} />)}</View>
          <AppText style={styles.smallMuted}>{lapChannel} · illustrative normalized trace, no recorded units</AppText>
          <View accessibilityLabel={`Synthetic ${lapChannel} chart`} style={{ height: 96, flexDirection: 'row', alignItems: 'flex-end', gap: 3, borderBottomWidth: 1, borderBottomColor: palette.line, paddingBottom: 5 }}>
            {SAMPLE_CHANNELS[lapChannel].map((value, index) => <View key={index} style={{ flex: 1, height: `${Math.max(8, value)}%`, backgroundColor: index === 11 ? palette.silver : palette.raised, borderTopWidth: 1, borderColor: palette.silver }} />)}
          </View>
          <DemoNotice>CHART PREVIEW · Synthetic bars illustrate channel selection only. No speed, brake, throttle, or lateral-force data has been imported.</DemoNotice>
        </Card>
      </> : null}
      <Card><View style={styles.rowBetween}><AppText style={styles.cardHeading}>IMPORT STATUS</AppText><AppText style={styles.pillTag}>PARSER UNAVAILABLE</AppText></View>
        <Button title="IMPORT FILE · PARSER NOT AVAILABLE" disabled onPress={() => undefined} />
        <AppText style={styles.smallMuted}>Telemetry file selection is disabled until the separate parser is integrated. No placeholder import or session recording is performed.</AppText>
      </Card>
    </>;
  } else if (screen === 'Settings') {
    body = <>
      {header('APPLICATION PREFERENCES', 'Settings', 'Configure the local ATLAS-D.B.P preview.')}
      <Card><Label>MEASUREMENT SYSTEM</Label><View style={styles.chipWrap}>
        <Chip title="Metric" selected={preferences.units === 'Metric'} onPress={() => setPreferences(p => ({ ...p, units: 'Metric' }))} />
        <Chip title="Imperial" selected={preferences.units === 'Imperial'} onPress={() => setPreferences(p => ({ ...p, units: 'Imperial' }))} />
      </View><AppText style={styles.smallMuted}>Saved physical values retain their source units. Garage, Build, and Compare convert to this display system through the SI boundary; slider units remain evidence-gated.</AppText></Card>
      <Card><Label>PREFERRED FORZA TITLE</Label><View style={styles.disciplineGrid}>{GAMES.map(g => <Chip key={g} title={g} selected={(preferences.preferredGame || 'Forza Horizon 5') === g} onPress={() => setPreferences(p => ({ ...p, preferredGame: g }))} />)}</View></Card>
      <Card><Label>APPEARANCE</Label><View style={styles.rowBetween}><AppText style={styles.cardHeading}>Titanium dark</AppText><AppText style={styles.pillTag}>ACTIVE</AppText></View><AppText style={styles.smallMuted}>The high-contrast dark instrument palette is the currently supported appearance.</AppText></Card>
      <Card><Label>NUMERICAL PRECISION</Label><View style={styles.chipWrap}>{([0, 1, 2] as const).map(n =>
        <Chip key={n} title={n + ' decimal' + (n === 1 ? '' : 's')} selected={preferences.precision === n}
          onPress={() => setPreferences(p => ({ ...p, precision: n }))} />)}</View>
      </Card>
      <Card><View style={styles.rowBetween}><View><AppText style={styles.cardHeading}>Haptic feedback</AppText><AppText style={styles.smallMuted}>Preview preference toggle</AppText></View>
        <Button title={preferences.haptics ? 'ON' : 'OFF'} compact variant={preferences.haptics ? 'primary' : 'secondary'}
          onPress={() => setPreferences(p => ({ ...p, haptics: !p.haptics }))} /></View>
        <AppText style={styles.smallMuted}>Preference is stored locally. Device haptic feedback is not wired in this preview.</AppText>
      </Card>
      <Card><View style={styles.rowBetween}><View><AppText style={styles.cardHeading}>Reduced motion</AppText><AppText style={styles.smallMuted}>Avoid optional modal transitions</AppText></View>
        <Button title={preferences.reducedMotion ? 'ON' : 'OFF'} compact variant={preferences.reducedMotion ? 'primary' : 'secondary'} onPress={() => setPreferences(p => ({ ...p, reducedMotion: !p.reducedMotion }))} /></View>
      </Card>
      <Card><Label>LOCAL PREVIEW DATA</Label><AppText style={styles.smallMuted}>Vehicle profiles, builds, tune profiles, and preferences are stored on this device.</AppText>
        <Button title="EXPORT LOCAL WORKSPACE JSON" onPress={openWorkspaceExport} />
        <Button title="IMPORT LOCAL WORKSPACE JSON" onPress={() => { setExportText(''); setExportOpen(true); }} />
        <Button title="CLEAR LOCAL WORKSPACE" variant="danger" onPress={() => Alert.alert('Reset preview data?', 'This removes locally saved vehicles, builds, and tune profiles.', [
          { text: 'Cancel', style: 'cancel' }, { text: 'Reset', style: 'destructive', onPress: async () => {
            await AsyncStorage.removeItem(STORE_KEY);
            await AsyncStorage.removeItem(LEGACY_KEY);
            setPersistenceWritable(true);
            setVehicles([]); setSelectedVehicleId('');
            setTunes([]); setValues(cloneValues()); setManualInputs({}); setPreferences({ units: 'Metric', precision: 1, haptics: true, preferredGame: 'Forza Horizon 5', onboardingComplete: false, reducedMotion: false });
            setScreen('Garage');
          }}
        ])} />
      </Card>
      <Card><Label>ENGINE DIAGNOSTICS</Label><AppText style={styles.cardHeading}>{engineCapabilities?.available ? 'Native engine module detected' : 'Native engine unavailable'}</AppText>
        <AppText style={styles.smallMuted}>{engineCapabilities?.available ? `Engine ${engineCapabilities.engineVersion || 'version unknown'} · ABI ${engineCapabilities.abiVersion ?? 'unknown'} · ${vehicle.game}` : engineCapabilities?.error || 'Capability query not available.'}</AppText>
        <AppText style={styles.smallMuted}>Grip-Street: {engineCapabilities?.features?.grip_street_tune ? 'reported' : 'unsupported / unavailable'} · Verified ranges: {engineCapabilities?.rangesVerified ? 'yes' : 'no'} · Catalog: {engineCapabilities?.catalogEvidence === 2 ? 'verified' : engineCapabilities?.catalogEvidence === 1 ? 'fixture only' : 'missing'} · Lap Analytics: {engineCapabilities?.features?.lap_analytics ? 'reported' : 'unsupported by current ABI'}</AppText>
        <AppText style={styles.smallMuted}>Native engine answers depend on a custom development build. Expo Go does not include the C++ module. No ABI or engine code is changed by this UI work.</AppText>
      </Card>
      <Card><Label>ABOUT</Label><AppText style={styles.cardHeading}>ATLAS-D.B.P</AppText><AppText style={styles.smallMuted}>Advanced Tuning & Lap Analytics System</AppText>
        <AppText style={styles.micro}>LOCAL-FIRST EXPO APP · ACCOUNT NOT REQUIRED</AppText><AppText style={styles.smallMuted}>Privacy: no analytics, account, cloud sync, or app-level network calls. Workspace records remain in local device storage unless you explicitly export them.</AppText>
        <AppText style={styles.micro}>Native iOS/Android build and runtime validation are separate from this browser preview.</AppText></Card>
    </>;
  } else {
    body = <>
      {header('WORKSPACE NAVIGATION', 'More', 'Open the supporting application workspaces.')}
      {[
        ['Saved setups', 'Tune profile library', 'Setups'],
        ['Lap analysis', 'Telemetry and driving analytics', 'Laps'],
        ['Settings', 'Units, preferences, and local data', 'Settings']
      ].map(([name, detail, destination]) => <Pressable key={destination} onPress={() => setScreen(destination as Screen)} style={styles.moreCard}>
        <View style={styles.moreIcon}><AppText style={styles.moreIconText}>{name.slice(0, 1)}</AppText></View>
        <View style={styles.vehicleInfo}><AppText style={styles.vehicleName}>{name}</AppText><AppText style={styles.smallMuted}>{detail}</AppText></View>
        <AppText style={styles.chevron}>›</AppText>
      </Pressable>)}
      <DemoNotice>ATLAS-D.B.P PREVIEW · All data remains local to this device. No remote services are configured.</DemoNotice>
    </>;
  }

  const navItems: { key: Screen; label: string; glyph: string }[] = [
    { key: 'Garage', label: 'GARAGE', glyph: 'G' }, { key: 'Tune', label: 'TUNE', glyph: 'T' },
    { key: 'Compare', label: 'COMPARE', glyph: 'C' }, { key: 'Setups', label: 'SETUPS', glyph: 'S' },
    { key: 'Laps', label: 'LAPS', glyph: 'L' }, { key: 'Settings', label: 'SETTINGS', glyph: '⚙' }
  ];
  return <SafeAreaView style={styles.safe}>
    <StatusBar barStyle="light-content" />
    <View style={styles.topBar}><View style={styles.brandBlock}><AppText style={styles.brand}>ATLAS <AppText style={styles.brandAccent}>-D.B.P</AppText></AppText>
      <AppText style={styles.brandSub}>DIVISION OF BESPOKE PERFORMANCE</AppText></View>
      <View style={styles.statusPill}><View style={styles.statusDot} /><AppText style={styles.statusText}>OFFLINE</AppText></View>
    </View>
    <ScrollView key={screen} style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {!loaded ? <AppText style={styles.smallMuted}>Loading local workspace…</AppText> : body}
      <AppText style={styles.footer}>ATLAS-D.B.P  /  INTERACTIVE PRODUCT PREVIEW</AppText>
    </ScrollView>
    {preferences.onboardingComplete ? <View style={styles.bottomNav}>{navItems.map(item => <Pressable key={item.key} onPress={() => setScreen(item.key)}
      accessibilityRole="tab" accessibilityState={{ selected: screen === item.key }}
      style={styles.navItem}><View style={[styles.navGlyph, screen === item.key && styles.navGlyphActive]}>
        <AppText style={styles.navGlyphText}>{item.glyph}</AppText></View>
      <AppText style={[styles.navLabel, screen === item.key && styles.navLabelActive]}>{item.label}</AppText>
    </Pressable>)}</View> : null}

    <Modal visible={addOpen} transparent animationType={preferences.reducedMotion ? 'none' : 'slide'} onRequestClose={() => { setAddOpen(false); setEditingVehicleId(null); }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalBackdrop}>
        <View style={styles.modalSheet}><View style={styles.modalHeader}><View><Label>GARAGE</Label><AppText style={styles.cardHeading}>{editingVehicleId ? 'Edit vehicle profile' : 'Add vehicle profile'}</AppText></View>
          <Button title="CLOSE" compact variant="quiet" onPress={() => { setAddOpen(false); setEditingVehicleId(null); }} /></View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.modalContent}>
            <Label>FORZA GAME</Label><View style={styles.chipWrap}>{GAMES.map(g =>
              <Chip key={g} title={g.replace('Forza ', '').replace(' (2023)', '')} selected={draft.game === g} onPress={() => setDraft(d => ({ ...d, game: g }))} />)}</View>
            <Label>UNITS USED BY THESE PROFILE VALUES</Label><View style={styles.chipWrap}>{(['Metric', 'Imperial'] as const).map(system =>
              <Chip key={system} title={system} selected={draftUnits === system} onPress={() => {
                const source = draftUnits;
                const canConvert = draftUnitsConfirmed;
                setDraft(d => canConvert ? ({ ...d,
                  weight: convertPhysicalRaw(d.weight, 'mass', source, system),
                  power: convertPhysicalRaw(d.power, 'power', source, system),
                  torque: convertPhysicalRaw(d.torque, 'torque', source, system),
                  wheelbase: convertPhysicalRaw(d.wheelbase, 'length', source, system),
                  track: convertPhysicalRaw(d.track, 'length', source, system),
                  tireDiameter: convertPhysicalRaw(d.tireDiameter, 'length', source, system)
                }) : d);
                setDraftUnits(system);
                setDraftUnitsConfirmed(true);
              }} />)}</View>
            {!draftUnitsConfirmed ? <DemoNotice>UNIT PROVENANCE MISSING · Select the units already represented by the existing numbers. No conversion will be assumed.</DemoNotice> : null}
            <View style={styles.formGrid}>
              <Field label="YEAR" value={draft.year} onChangeText={year => setDraft(d => ({ ...d, year }))} />
              <Field label="MANUFACTURER" value={draft.make} onChangeText={make => setDraft(d => ({ ...d, make }))} />
              <Field label="MODEL / VARIANT" value={draft.model} onChangeText={model => setDraft(d => ({ ...d, model }))} />
              <Field label="PERFORMANCE INDEX" value={draft.pi} onChangeText={pi => setDraft(d => ({ ...d, pi }))} />
              <Field label={`WEIGHT (${unitLabels(draftUnits).mass})`} value={draft.weight} onChangeText={weight => setDraft(d => ({ ...d, weight }))} keyboardType="decimal-pad" />
              <Field label="FRONT WEIGHT (%)" value={draft.front} onChangeText={front => setDraft(d => ({ ...d, front }))} keyboardType="decimal-pad" />
              <Field label={`POWER (${unitLabels(draftUnits).power})`} value={draft.power} onChangeText={power => setDraft(d => ({ ...d, power }))} keyboardType="decimal-pad" />
              <Field label={`TORQUE (${unitLabels(draftUnits).torque})`} value={draft.torque} onChangeText={torque => setDraft(d => ({ ...d, torque }))} keyboardType="decimal-pad" />
              <Field label={`WHEELBASE (${unitLabels(draftUnits).length})`} value={draft.wheelbase} onChangeText={wheelbase => setDraft(d => ({ ...d, wheelbase }))} keyboardType="decimal-pad" />
              <Field label={`TRACK WIDTH (${unitLabels(draftUnits).length})`} value={draft.track} onChangeText={track => setDraft(d => ({ ...d, track }))} keyboardType="decimal-pad" />
              <Field label={`TIRE DIAMETER (${unitLabels(draftUnits).length})`} value={draft.tireDiameter} onChangeText={tireDiameter => setDraft(d => ({ ...d, tireDiameter }))} keyboardType="decimal-pad" />
            </View>
            <Field label="VEHICLE NOTES · USER-REPORTED" value={draft.notes} onChangeText={notes => setDraft(d => ({ ...d, notes }))} placeholder="Condition, provenance, or other reminders" multiline />
            <Label>DRIVETRAIN</Label><View style={styles.chipWrap}>{(['AWD', 'RWD', 'FWD'] as Drivetrain[]).map(d =>
              <Chip key={d} title={d} selected={draft.drivetrain === d} onPress={() => setDraft(old => ({ ...old, drivetrain: d }))} />)}</View>
            <Label>ADJUSTABLE AERO ON THIS EXACT BUILD</Label><View style={styles.chipWrap}>
              <Chip title="Unknown" selected={draft.adjustableAero === null} onPress={() => setDraft(old => ({ ...old, adjustableAero: null }))} />
              <Chip title="No" selected={draft.adjustableAero === false} onPress={() => setDraft(old => ({ ...old, adjustableAero: false }))} />
              <Chip title="Yes" selected={draft.adjustableAero === true} onPress={() => setDraft(old => ({ ...old, adjustableAero: true }))} />
            </View>
            <AppText style={styles.smallMuted}>Enter only physical values you know for this exact vehicle/build. Solver input remains disabled until every required value is present and aero status is chosen.</AppText>
            <Button title={editingVehicleId ? 'SAVE PROFILE' : 'CREATE VEHICLE & CONFIGURE BUILD'} variant="primary" onPress={addVehicle} />
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
    <Modal visible={exportOpen} transparent animationType={preferences.reducedMotion ? 'none' : 'slide'} onRequestClose={() => setExportOpen(false)}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalBackdrop}>
        <View style={styles.modalSheet}><View style={styles.modalHeader}><View><Label>LOCAL DATA</Label><AppText style={styles.cardHeading}>Workspace transfer</AppText></View>
          <Button title="CLOSE" compact variant="quiet" onPress={() => setExportOpen(false)} /></View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.modalContent}>
            <Label>EXPORT JSON</Label><AppText style={styles.smallMuted}>Generate a versioned local snapshot. Long-press the text to select and copy it, then store it wherever you choose.</AppText>
            <Button title="GENERATE CURRENT WORKSPACE EXPORT" onPress={openWorkspaceExport} />
            {exportText ? <TextInput accessibilityLabel="Local workspace JSON export" value={exportText} editable={false} multiline selectTextOnFocus style={[styles.input, { minHeight: 145, textAlignVertical: 'top', fontSize: 9 }]} /> : null}
            <View style={styles.divider} /><Label>IMPORT JSON</Label>
            <TextInput accessibilityLabel="Paste ATLAS workspace JSON" value={importText} onChangeText={setImportText} multiline placeholder="Paste a version 3 ATLAS workspace export" placeholderTextColor={palette.muted} style={[styles.input, { minHeight: 110, textAlignVertical: 'top' }]} />
            <Button title="VALIDATE & REPLACE LOCAL WORKSPACE" variant="danger" disabled={!importText.trim()} onPress={importWorkspaceFromText} />
            <AppText style={styles.smallMuted}>Import validates the JSON shape, then asks before replacing on-device records. No file or network upload is performed.</AppText>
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
    topBar: { minHeight: 66, paddingHorizontal: 18, paddingTop: 8, paddingBottom: 11, borderBottomWidth: 1, borderBottomColor: palette.line, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    brandBlock: { gap: 2 }, brand: { fontSize: 21, fontWeight: '900', letterSpacing: 1.5, color: palette.white },
    brandAccent: { color: palette.silver, fontSize: 21, fontWeight: '900' },
    brandSub: { color: palette.muted, fontSize: 8, fontWeight: '800', letterSpacing: 1.25 },
    statusPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 7, borderWidth: 1, borderColor: palette.line, borderRadius: 20 },
    statusDot: { width: 6, height: 6, borderRadius: 4, backgroundColor: palette.green },
    statusText: { color: palette.muted, fontSize: 8, fontWeight: '900', letterSpacing: 1 },
    scroll: { flex: 1 }, content: { padding: 16, paddingBottom: 24, gap: 13 },
    pageHeader: { gap: 5, marginBottom: 3 }, label: { color: palette.muted, fontSize: 9, fontWeight: '900', letterSpacing: 1.35 },
    pageTitle: { color: palette.white, fontSize: 30, fontWeight: '900', letterSpacing: -0.8 },
    pageSubtitle: { color: palette.muted, fontSize: 11, lineHeight: 17 },
    card: { backgroundColor: palette.panel, borderWidth: 1, borderColor: palette.line, borderRadius: 13, padding: 14, gap: 11 },
    heroCard: { backgroundColor: palette.panel2, padding: 15, gap: 14 },
    heroTop: { flexDirection: 'row', alignItems: 'center', gap: 11 },
    heroMonogram: { width: 47, height: 47, borderRadius: 10, borderWidth: 1, borderColor: '#596775', backgroundColor: palette.raised, alignItems: 'center', justifyContent: 'center' },
    heroMonogramText: { color: palette.silver, fontSize: 22, fontWeight: '900' },
    heroIdentity: { flex: 1, gap: 3 }, heroName: { color: palette.white, fontSize: 20, fontWeight: '900', letterSpacing: -0.5 },
    classBadge: { paddingHorizontal: 9, paddingVertical: 7, borderWidth: 1, borderColor: '#536271', borderRadius: 7 },
    classBadgeText: { color: palette.silver, fontSize: 10, fontWeight: '900' },
    heroMetrics: { flexDirection: 'row', gap: 7 },
    statsRow: { flexDirection: 'row', gap: 8 },
    stat: { flex: 1, minWidth: 0, backgroundColor: palette.bg, borderWidth: 1, borderColor: palette.line, borderRadius: 9, padding: 10, gap: 5 },
    statValue: { color: palette.white, fontSize: 17, fontWeight: '900' },
    buttonRow: { flexDirection: 'row', gap: 8 }, button: { minHeight: 44, paddingHorizontal: 13, borderRadius: 8, alignItems: 'center', justifyContent: 'center', flex: 1 },
    button_primary: { backgroundColor: palette.silver }, button_secondary: { backgroundColor: palette.panel2, borderWidth: 1, borderColor: palette.line },
    button_quiet: { backgroundColor: 'transparent' }, button_danger: { backgroundColor: '#2B1B1D', borderWidth: 1, borderColor: '#6B393D' },
    buttonCompact: { minHeight: 44, paddingHorizontal: 10, flex: 0 }, buttonStretch: { flex: 1 }, buttonDisabled: { opacity: 0.4 },
    buttonPressed: { opacity: 0.78 }, buttonText: { color: palette.white, fontSize: 10, fontWeight: '900', letterSpacing: 0.7 },
    buttonTextPrimary: { color: palette.bg }, buttonTextCompact: { fontSize: 9 },
    sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 3 },
    sectionTitle: { color: palette.white, fontSize: 11, fontWeight: '900', letterSpacing: 1 },
    micro: { color: palette.muted, fontSize: 8, fontWeight: '800', letterSpacing: 0.7 },
    rule: { height: 1, flex: 1, backgroundColor: palette.line },
    vehicleCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 11, backgroundColor: palette.panel, borderWidth: 1, borderColor: palette.line, borderRadius: 10 },
    vehicleCardActive: { borderColor: '#8292A1', backgroundColor: '#18212A' },
    vehicleMark: { width: 35, height: 35, borderRadius: 8, backgroundColor: palette.raised, alignItems: 'center', justifyContent: 'center' },
    vehicleMarkText: { color: palette.silver, fontSize: 17, fontWeight: '900' }, vehicleInfo: { flex: 1, gap: 3 },
    vehicleName: { color: palette.white, fontSize: 12, fontWeight: '800' }, smallMuted: { color: palette.muted, fontSize: 10, lineHeight: 15 },
    vehicleState: { color: palette.silver, fontSize: 8, fontWeight: '900', letterSpacing: 0.7 },
    chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
    chip: { minHeight: 44, justifyContent: 'center', borderWidth: 1, borderColor: palette.line, borderRadius: 7, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: palette.bg },
    chipSelected: { borderColor: '#8393A2', backgroundColor: '#27333F' },
    chipText: { color: palette.muted, fontSize: 10, fontWeight: '800' }, chipTextSelected: { color: palette.white },
    rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    cardHeading: { color: palette.white, fontSize: 14, fontWeight: '900' },
    pillTag: { color: palette.orange, fontSize: 8, fontWeight: '900', letterSpacing: 0.6, borderWidth: 1, borderColor: '#9A5127', borderRadius: 5, paddingHorizontal: 7, paddingVertical: 5 },
    divider: { height: 1, backgroundColor: palette.line },
    dataGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
    dataCell: { width: '48%', minHeight: 48, backgroundColor: palette.bg, borderRadius: 8, padding: 9, gap: 5 },
    dataValue: { color: palette.white, fontSize: 11, fontWeight: '800', textAlign: 'right' },
    dataRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: palette.line },
    field: { flex: 1, minWidth: '46%', gap: 5 },
    input: { minHeight: 44, color: palette.white, backgroundColor: palette.bg, borderWidth: 1, borderColor: palette.line, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 9, fontSize: 12 },
    multilineInput: { minHeight: 74, textAlignVertical: 'top' },
    upgradeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
    upgradeOption: { width: '48%', minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 7, padding: 9, backgroundColor: palette.bg, borderWidth: 1, borderColor: palette.line, borderRadius: 8 },
    upgradeOptionSelected: { backgroundColor: '#14241D', borderColor: '#4B8066' },
    upgradeCheck: { color: palette.muted, fontSize: 13, fontWeight: '900' }, upgradeCheckSelected: { color: palette.green },
    upgradeLabel: { color: palette.white, fontSize: 10, fontWeight: '700', flex: 1 },
    disciplineGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
    tabRail: { gap: 7, paddingVertical: 2 },
    tuneTab: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 10, backgroundColor: palette.panel, borderWidth: 1, borderColor: palette.line, borderRadius: 7 },
    tuneTabActive: { backgroundColor: '#27333F', borderColor: '#8393A2' },
    tuneTabText: { color: palette.muted, fontSize: 9, fontWeight: '900', letterSpacing: 0.5 },
    tuneTabTextActive: { color: palette.white },
    parameterRow: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: palette.line },
    manualValueInput: { width: 82, minHeight: 44, borderWidth: 1, borderColor: palette.line, borderRadius: 7, backgroundColor: palette.bg, color: palette.white, paddingHorizontal: 8, textAlign: 'right', fontSize: 13, fontWeight: '800' },
    parameterInfo: { flex: 1, gap: 3 }, parameterName: { color: palette.white, fontSize: 11, fontWeight: '800' },
    stepper: { width: 32, height: 32, borderRadius: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.panel2, borderWidth: 1, borderColor: palette.line },
    stepperText: { color: palette.silver, fontSize: 18, fontWeight: '800' },
    parameterValue: { color: palette.white, fontSize: 12, fontWeight: '900', minWidth: 45, textAlign: 'center' },
    notice: { backgroundColor: '#1D2125', borderWidth: 1, borderColor: '#9A5127', borderRadius: 8, padding: 10 },
    noticeText: { color: palette.orange, fontSize: 9, lineHeight: 15, fontWeight: '700' },
    engineResults: { backgroundColor: palette.bg, borderWidth: 1, borderColor: palette.line, borderRadius: 8, padding: 10, gap: 5 },
    compareSelect: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: palette.line, borderRadius: 8, padding: 10 },
    moduleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14, borderRadius: 9, backgroundColor: palette.panel, borderWidth: 1, borderColor: palette.line },
    moduleName: { color: palette.white, fontSize: 11, fontWeight: '800' }, moduleStatus: { color: palette.muted, fontSize: 8, fontWeight: '900' },
    moreCard: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 14, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.panel, borderRadius: 11 },
    moreIcon: { width: 38, height: 38, borderRadius: 8, backgroundColor: palette.raised, alignItems: 'center', justifyContent: 'center' },
    moreIconText: { color: palette.silver, fontSize: 17, fontWeight: '900' }, chevron: { color: palette.silver, fontSize: 22 },
    bottomNav: { flexDirection: 'row', paddingTop: 8, paddingBottom: Platform.OS === 'ios' ? 3 : 7, borderTopWidth: 1, borderTopColor: palette.line, backgroundColor: palette.panel },
    navItem: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 2 },
    navGlyph: { width: 29, height: 25, alignItems: 'center', justifyContent: 'center', borderRadius: 7 },
    navGlyphActive: { backgroundColor: palette.raised }, navGlyphText: { color: palette.silver, fontSize: 11, fontWeight: '900' },
    navLabel: { color: palette.muted, fontSize: 8, fontWeight: '900', letterSpacing: 0.6 },
    navLabelActive: { color: palette.white }, footer: { textAlign: 'center', color: '#53606C', fontSize: 8, letterSpacing: 0.9, paddingVertical: 8 },
    modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#000000C9' },
    modalSheet: { maxHeight: '94%', backgroundColor: palette.panel, borderTopLeftRadius: 18, borderTopRightRadius: 18, borderWidth: 1, borderColor: palette.line, paddingHorizontal: 16, paddingTop: 15, paddingBottom: 18 },
    modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: palette.line },
    modalContent: { gap: 12, paddingTop: 13, paddingBottom: 20 },
    formGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 }
  });
}
