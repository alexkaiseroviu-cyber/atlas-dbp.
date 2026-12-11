import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert, KeyboardAvoidingView, Modal, Platform, Pressable, SafeAreaView,
  ScrollView, StatusBar, StyleSheet, Text, TextInput, View
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { composeGripStreet, getEngineCapabilities, type EngineCapabilities, type EngineGameId, type EngineSolution } from 'expo-atlas-engine';
import { toEngineVehicleInput, unitLabels } from './src/units';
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
  physicalInputSource?: 'user-entered'; physicalInputUnits?: 'Metric' | 'Imperial'; adjustableAero?: boolean | null;
};
type Tune = {
  id: string; vehicleId: string; buildId: string; buildSignature: string; name: string;
  game: Game; discipline: string; values: Record<string, number[]>; updatedAt: number;
};
type Preferences = { units: 'Metric' | 'Imperial'; precision: 0 | 1 | 2; haptics: boolean };
type DraftVehicle = {
  game: Game; year: string; make: string; model: string; pi: string; weight: string; front: string;
  power: string; torque: string; wheelbase: string; track: string; tireDiameter: string; drivetrain: Drivetrain;
  adjustableAero: boolean | null;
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
const INITIAL_VALUES: Record<string, number[]> = {};
const DEMO_UPGRADES: Record<string, string[]> = {};
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const cloneValues = () => ({} as Record<string, number[]>);
function parsePhysicalNumber(value: string, field: string): number {
  const normalized = value.trim().replace(/,/g, '');
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized)) throw new Error(`${field} must be a number without a unit suffix; use the displayed unit.`);
  const numeric = Number(normalized);
  if (!Number.isFinite(numeric)) throw new Error(`${field} must be finite.`);
  return numeric;
}
const ENGINE_GAME: Partial<Record<Game, EngineGameId>> = {
  'Forza Horizon 5': 0, 'Forza Horizon 6': 1, 'Forza Motorsport (2023)': 2
};
const EMPTY_BUILD: BuildProfile = { id: 'unconfigured', name: 'Unconfigured', upgrades: {}, updatedAt: 0 };
const EMPTY_VEHICLE: Vehicle = { id: 'empty', game: 'Forza Horizon 5', year: '', make: '', model: '', pi: '', className: '—', weight: '', front: '', drivetrain: 'Unknown', power: '', torque: '', wheelbase: '', track: '', tireDiameter: '', builds: [EMPTY_BUILD], activeBuildId: EMPTY_BUILD.id };

const EMPTY_DRAFT: DraftVehicle = {
  game: 'Forza Horizon 5', year: '', make: '', model: '', pi: '', weight: '',
  front: '', power: '', torque: '', wheelbase: '', track: '', tireDiameter: '', drivetrain: 'Unknown', adjustableAero: null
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
      tireDiameter: String(raw.tireDiameter || ''), builds: [build], activeBuildId: build.id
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
function Button({ title, onPress, variant = 'secondary', compact = false, disabled = false }: {
  title: string; onPress: () => void; variant?: 'primary' | 'secondary' | 'quiet' | 'danger'; compact?: boolean; disabled?: boolean;
}) {
  const variantStyle = variant === 'primary' ? styles.button_primary : variant === 'danger' ? styles.button_danger : variant === 'quiet' ? styles.button_quiet : styles.button_secondary;
  return <Pressable accessibilityRole="button" accessibilityLabel={title} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.button, variantStyle, compact && styles.buttonCompact,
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
function Field({ label, value, onChangeText, placeholder, keyboardType = 'default' }: {
  label: string; value: string; onChangeText: (v: string) => void; placeholder?: string; keyboardType?: 'default' | 'numeric' | 'decimal-pad';
}) {
  return <View style={styles.field}><Label>{label}</Label><TextInput value={value} onChangeText={onChangeText}
    placeholder={placeholder || label} placeholderTextColor={palette.muted} keyboardType={keyboardType}
    autoCapitalize={keyboardType === 'default' ? 'words' : 'none'} style={styles.input} /></View>;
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
  const [values, setValues] = useState<Record<string, number[]>>(cloneValues);
  const [tuneTab, setTuneTab] = useState('Tires');
  const [discipline, setDiscipline] = useState(HORIZON_DISCIPLINES[0]);
  const [preferences, setPreferences] = useState<Preferences>({ units: 'Metric', precision: 1, haptics: true });
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [lapMode, setLapMode] = useState('Circuit');
  const [addOpen, setAddOpen] = useState(false);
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
        setPreferences(p => ({ ...p, ...(data.preferences as Partial<Preferences>) }));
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
  const changeTuneValue = (_index: number, _delta: number) => { Alert.alert('Slider units unverified', 'Forza slider ranges and units are not verified; manual numeric tuning is disabled.'); };
  const runEngineComposition = async () => {
    if (!vehicles.some(v => v.id === vehicle.id) || vehicle.physicalInputSource !== 'user-entered') {
      Alert.alert('Physical inputs required', 'The illustrative sample and imported profiles are blocked. Add a vehicle profile and enter its physical values yourself.');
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
      physicalUnits: vehicle.physicalInputUnits || preferences.units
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
      }, vehicle.physicalInputUnits || preferences.units);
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
    const item: Tune = {
      id: uid(), vehicleId: vehicle.id, buildId: build.id, buildSignature: currentSignature,
      name: vehicle.make + ' ' + vehicle.model + ' · ' + discipline,
      game: vehicle.game, discipline, values: Object.fromEntries(Object.entries(values).map(([k, v]) => [k, [...v]])),
      updatedAt: Date.now()
    };
    setTunes(old => [item, ...old]);
    Alert.alert('Tune profile saved', 'Saved locally as a manual demo profile. This action does not save or validate any separate native engine output.');
  };
  const addBuild = () => {
    const next: BuildProfile = {
      id: uid(), name: 'New build ' + (vehicle.builds.length + 1),
      upgrades: Object.fromEntries(Object.entries(build.upgrades).map(([k, v]) => [k, [...v]])),
      updatedAt: Date.now()
    };
    updateVehicle({ builds: [...vehicle.builds, next], activeBuildId: next.id });
  };
  const addVehicle = () => {
    if (!draft.make.trim() || !draft.model.trim() || !draft.weight.trim() || !draft.front.trim() || !draft.power.trim() || !draft.torque.trim() || !draft.wheelbase.trim() || !draft.track.trim() || !draft.tireDiameter.trim() || draft.drivetrain === 'Unknown' || draft.adjustableAero === null) {
      Alert.alert('Vehicle details required', 'Enter vehicle identity, every physical input, drivetrain, and known adjustable-aero status. Unknown data stays missing; no defaults are supplied.');
      return;
    }
    const firstBuild: BuildProfile = { id: uid(), name: 'Stock / unconfigured', upgrades: {}, updatedAt: Date.now() };
    const next: Vehicle = {
      id: uid(), game: draft.game, year: draft.year.trim(), make: draft.make.trim(), model: draft.model.trim(),
      pi: draft.pi.trim(), className: (draft.pi.trim() || '—').split(' ')[0],
      weight: draft.weight.trim(), front: draft.front.trim(), drivetrain: draft.drivetrain,
      power: draft.power.trim(), torque: draft.torque.trim(),
      wheelbase: draft.wheelbase.trim(), track: draft.track.trim(),
      tireDiameter: draft.tireDiameter.trim(), builds: [firstBuild], activeBuildId: firstBuild.id,
      physicalInputSource: 'user-entered', physicalInputUnits: preferences.units, adjustableAero: draft.adjustableAero
    };
    setVehicles(old => [...old, next]);
    setSelectedVehicleId(next.id);
    setDraft(EMPTY_DRAFT);
    setAddOpen(false);
    setScreen('Build');
  };
  const deleteVehicle = () => {
    if (vehicles.length <= 1) {
      Alert.alert('Keep one vehicle', 'The preview needs at least one vehicle profile.');
      return;
    }
    Alert.alert('Delete vehicle profile?', 'This also removes its local tune profiles.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => {
        const remaining = vehicles.filter(v => v.id !== vehicle.id);
        setVehicles(remaining);
        setSelectedVehicleId(remaining[0].id);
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
    setDiscipline(tune.discipline);
    setScreen('Tune');
    if (!targetBuild || buildSignature(targetBuild) !== tune.buildSignature) {
      Alert.alert('Build configuration changed', 'This saved tune may no longer match the current installed upgrades.');
    }
  };

  const header = (eyebrow: string, heading: string, subtitle: string) => (
    <View style={styles.pageHeader}><Label>{eyebrow}</Label><AppText style={styles.pageTitle}>{heading}</AppText>
      <AppText style={styles.pageSubtitle}>{subtitle}</AppText></View>
  );
  const vehiclePicker = <View style={styles.chipWrap}>{vehicles.map(v =>
    <Chip key={v.id} title={v.make + ' ' + v.model} selected={v.id === vehicle.id} onPress={() => setSelectedVehicleId(v.id)} />)}</View>;
  const gamePicker = <View style={styles.chipWrap}>{GAMES.map(g =>
    <Chip key={g} title={g.replace('Forza ', '').replace(' (2023)', '')} selected={vehicle.game === g}
      onPress={() => updateVehicle({ game: g })} />)}</View>;
  const metricRows = [
    ['GAME', vehicle.game], ['PERFORMANCE INDEX', vehicle.pi], ['CLASS', vehicle.className],
    ['WEIGHT', vehicle.weight], ['FRONT WEIGHT', vehicle.front], ['DRIVETRAIN', vehicle.drivetrain],
    ['POWER', vehicle.power], ['TORQUE', vehicle.torque], ['WHEELBASE', vehicle.wheelbase],
    ['TRACK WIDTH', vehicle.track], ['TIRE DIAMETER', vehicle.tireDiameter]
  ];

  let body: React.ReactNode = null;
  if (screen === 'Garage') {
    body = <>
      {header('VEHICLE WORKSPACE', 'Garage', 'Your vehicles, build configurations, and tune readiness.')}
      <Card style={styles.heroCard}>
        {vehicles.length === 0 ? <><AppText style={styles.heroName}>No vehicle selected</AppText><AppText style={styles.pageSubtitle}>Create a profile from known, user-entered facts to begin the local workflow.</AppText><Button title="+ ADD VEHICLE PROFILE" variant="primary" onPress={() => setAddOpen(true)} /></> : <><View style={styles.heroTop}><View style={styles.heroMonogram}><AppText style={styles.heroMonogramText}>{(vehicle.make || '?').slice(0, 1).toUpperCase()}</AppText></View>
          <View style={styles.heroIdentity}><Label>ACTIVE VEHICLE</Label><AppText style={styles.heroName}>{vehicle.make || 'Vehicle identity missing'} {vehicle.model}</AppText>
            <AppText style={styles.pageSubtitle}>{vehicle.year || 'Year unknown'}  ·  {vehicle.game}</AppText></View>
          <View style={styles.classBadge}><AppText style={styles.classBadgeText}>{vehicle.pi}</AppText></View></View>
        <View style={styles.heroMetrics}><Stat value={vehicle.drivetrain} label="DRIVE" /><Stat value={vehicle.weight} label="WEIGHT" /><Stat value={vehicle.front} label="FRONT" /></View>
        <View style={styles.buttonRow}><Button title="OPEN BUILD" onPress={() => setScreen('Build')} /><Button title="CREATE TUNE" variant="primary" onPress={() => setScreen('Tune')} /></View></>}
      </Card>
      <View style={styles.statsRow}><Stat value={String(vehicles.length).padStart(2, '0')} label="VEHICLES" /><Stat value={String(tunes.length).padStart(2, '0')} label="TUNE PROFILES" /><Stat value={String(vehicles.reduce((n, v) => n + v.builds.length, 0)).padStart(2, '0')} label="BUILDS" /></View>
      <SectionTitle title="VEHICLE PROFILES" trailing={vehicles.length + ' SAVED'} />
      {vehicles.map(v => <Pressable key={v.id} onPress={() => setSelectedVehicleId(v.id)}
        style={[styles.vehicleCard, v.id === vehicle.id && styles.vehicleCardActive]}>
        <View style={styles.vehicleMark}><AppText style={styles.vehicleMarkText}>{(v.make || '?').slice(0, 1).toUpperCase()}</AppText></View>
        <View style={styles.vehicleInfo}><AppText style={styles.vehicleName}>{v.make} {v.model}</AppText>
          <AppText style={styles.smallMuted}>{v.game} · {v.year} · {v.pi}</AppText></View>
        <AppText style={styles.vehicleState}>{v.id === vehicle.id ? 'ACTIVE' : 'SELECT'}</AppText>
      </Pressable>)}
      <Button title="+ ADD VEHICLE PROFILE" variant="primary" onPress={() => setAddOpen(true)} />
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
            onPress={() => Alert.alert('Upgrade evidence required', 'These prototype labels do not establish availability or compatibility for this vehicle.')} style={[styles.upgradeOption, selected && styles.upgradeOptionSelected]}>
            <AppText style={[styles.upgradeCheck, selected && styles.upgradeCheckSelected]}>{selected ? '✓' : '+'}</AppText>
            <AppText style={styles.upgradeLabel}>{item}</AppText>
          </Pressable>;
        })}</View>
      </Card>)}
      <Button title="CONTINUE TO TUNE  →" variant="primary" onPress={() => setScreen('Tune')} />
      <Button title="DELETE VEHICLE PROFILE" variant="quiet" onPress={deleteVehicle} />
      <DemoNotice>UPGRADE OPTIONS UNVERIFIED · Compatibility must be verified for this exact vehicle before tuning. Selecting a part does not establish compatibility.</DemoNotice>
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
      <Card><View style={styles.rowBetween}><View><AppText style={styles.cardHeading}>{tuneTab}</AppText><AppText style={styles.smallMuted}>Manual preview controls</AppText></View>
        <AppText style={styles.pillTag}>DEMO VALUES</AppText></View>
        {(PARAMS[tuneTab] || []).map((parameter, index) => <View key={parameter} style={styles.parameterRow}>
          <View style={styles.parameterInfo}><AppText style={styles.parameterName}>{parameter}</AppText><AppText style={styles.micro}>Range pending verification</AppText></View>
          <Pressable accessibilityLabel={'Decrease ' + parameter} onPress={() => changeTuneValue(index, -0.5)} disabled style={styles.stepper}><AppText style={styles.stepperText}>−</AppText></Pressable>
          <AppText style={styles.parameterValue}>Unverified</AppText>
          <Pressable accessibilityLabel={'Increase ' + parameter} onPress={() => changeTuneValue(index, 0.5)} disabled style={styles.stepper}><AppText style={styles.stepperText}>+</AppText></Pressable>
        </View>)}
        <DemoNotice>UNVERIFIED SLIDER UNITS · Forza parameter ranges and slider conversions have not been validated. Controls are intentionally read-only until evidence is available.</DemoNotice>
      </Card>
      <Card><Label>PROFILE ACTIONS</Label><Button title="SAVE TUNE PROFILE" variant="primary" onPress={saveTune} />
        <Button title={'VIEW SAVED PROFILES (' + savedForBuild.length + ')'} onPress={() => setScreen('Setups')} />
        {stale ? <DemoNotice>BUILD CHANGED · At least one saved tune was created against a different upgrade configuration.</DemoNotice> : null}
      </Card>
    </>;
  } else if (screen === 'Compare') {
    const compare = compareIds.map(id => vehicles.find(v => v.id === id)).filter(Boolean) as Vehicle[];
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
            ['Game', v.game], ['Class', v.className], ['Weight', v.weight], ['Front weight', v.front],
            ['Drivetrain', v.drivetrain], ['Power', v.power], ['Torque', v.torque],
            ['Active build', b.name], ['Installed upgrades', String(Object.values(b.upgrades).reduce((n, a) => n + a.length, 0))]
          ].map(([k, val]) => <View key={k} style={styles.dataRow}><AppText style={styles.smallMuted}>{k}</AppText><AppText style={styles.dataValue}>{val}</AppText></View>)}
        </Card>;
      })}
      <Button title="RUN PERFORMANCE COMPARISON" variant="primary" onPress={() => showPending('Performance comparison')} />
      <DemoNotice>METADATA PREVIEW · No lap-time prediction, performance score, or solver-derived advantage is calculated.</DemoNotice>
    </>;
  } else if (screen === 'Setups') {
    body = <>
      {header('TUNE LIBRARY', 'Saved setups', 'Tune profiles stay linked to the vehicle build used when saved.')}
      <View style={styles.statsRow}><Stat value={String(tunes.length).padStart(2, '0')} label="PROFILES" /><Stat value={String(vehicles.length).padStart(2, '0')} label="VEHICLES" /><Stat value={String(new Set(tunes.map(t => t.discipline)).size).padStart(2, '0')} label="DISCIPLINES" /></View>
      {tunes.length === 0 ? <Card><AppText style={styles.cardHeading}>No saved tune profiles</AppText><AppText style={styles.smallMuted}>Create a demo profile in the Tune workspace to populate this library.</AppText><Button title="OPEN TUNE WORKSPACE" variant="primary" onPress={() => setScreen('Tune')} /></Card> :
        tunes.map(t => {
          const owner = vehicles.find(v => v.id === t.vehicleId);
          const savedBuild = owner?.builds.find(b => b.id === t.buildId);
          const isStale = !savedBuild || buildSignature(savedBuild) !== t.buildSignature;
          return <Card key={t.id}><View style={styles.rowBetween}><AppText style={styles.cardHeading}>{t.discipline}</AppText><AppText style={styles.pillTag}>LOCAL DEMO</AppText></View>
            <AppText style={styles.vehicleName}>{owner ? owner.make + ' ' + owner.model : 'Vehicle unavailable'}</AppText>
            <AppText style={styles.smallMuted}>{t.game} · {savedBuild?.name || 'Original build unavailable'}</AppText>
            <AppText style={styles.micro}>{new Date(t.updatedAt).toLocaleDateString()} · {Object.keys(t.values).length} adjustment categories</AppText>
            {isStale ? <DemoNotice>BUILD MISMATCH · Review this tune before reuse.</DemoNotice> : null}
            <View style={styles.buttonRow}><Button title="LOAD PROFILE" compact onPress={() => loadTune(t)} /><Button title="DELETE" compact variant="danger" onPress={() => Alert.alert('Delete tune profile?', 'This only removes the local preview record.', [
              { text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => setTunes(old => old.filter(x => x.id !== t.id)) }
            ])} /></View>
          </Card>;
        })}
    </>;
  } else if (screen === 'Laps') {
    const sessionTypes = vehicle.game === 'Forza Motorsport (2023)'
      ? ['Circuit', 'Oval / Speedway', 'Drift']
      : ['Circuit', 'Street', 'Drift', 'Rally', 'Drag', 'Cross-Country'];
    body = <>
      {header('TELEMETRY WORKSPACE', 'Lap analysis', 'A dedicated workspace for session data and driving performance.')}
      <Card><Label>ACTIVE VEHICLE</Label><AppText style={styles.cardHeading}>{vehicle.make || 'Vehicle identity missing'} {vehicle.model}</AppText>
        <AppText style={styles.smallMuted}>{vehicle.game} · {build.name}</AppText>
        <Label>SESSION TYPE</Label><View style={styles.chipWrap}>{sessionTypes.map(m => <Chip key={m} title={m} selected={lapMode === m} onPress={() => setLapMode(m)} />)}</View>
      </Card>
      <Card><View style={styles.rowBetween}><AppText style={styles.cardHeading}>SESSION OVERVIEW</AppText><AppText style={styles.pillTag}>NOT CONNECTED</AppText></View>
        <View style={styles.statsRow}><Stat value="—" label="LAPS" /><Stat value="—" label="BEST LAP" /><Stat value="—" label="DELTA" /></View>
        <Button title="IMPORT TELEMETRY FILE" variant="primary" onPress={() => showPending('Telemetry import')} />
        <Button title="START SESSION" onPress={() => showPending('Session recording')} />
        <AppText style={styles.smallMuted}>No telemetry is recorded, generated, or transmitted in this preview.</AppText>
      </Card>
      <SectionTitle title="ANALYSIS MODULES" trailing="FUTURE INTEGRATION" />
      {['Lap time comparison', 'Sector analysis', 'Speed trace', 'Braking zones', 'Cornering performance', 'Consistency and race pace'].map(name =>
        <Pressable key={name} onPress={() => showPending(name)} style={styles.moduleRow}><AppText style={styles.moduleName}>{name}</AppText><AppText style={styles.moduleStatus}>PREVIEW  ›</AppText></Pressable>)}
    </>;
  } else if (screen === 'Settings') {
    body = <>
      {header('APPLICATION PREFERENCES', 'Settings', 'Configure the local ATLAS-D.B.P preview.')}
      <Card><Label>MEASUREMENT SYSTEM</Label><View style={styles.chipWrap}>
        <Chip title="Metric" selected={preferences.units === 'Metric'} onPress={() => setPreferences(p => ({ ...p, units: 'Metric' }))} />
        <Chip title="Imperial" selected={preferences.units === 'Imperial'} onPress={() => setPreferences(p => ({ ...p, units: 'Imperial' }))} />
      </View><AppText style={styles.smallMuted}>Display preference only in this preview. Stored vehicle values are not automatically converted.</AppText></Card>
      <Card><Label>NUMERICAL PRECISION</Label><View style={styles.chipWrap}>{([0, 1, 2] as const).map(n =>
        <Chip key={n} title={n + ' decimal' + (n === 1 ? '' : 's')} selected={preferences.precision === n}
          onPress={() => setPreferences(p => ({ ...p, precision: n }))} />)}</View>
      </Card>
      <Card><View style={styles.rowBetween}><View><AppText style={styles.cardHeading}>Haptic feedback</AppText><AppText style={styles.smallMuted}>Preview preference toggle</AppText></View>
        <Button title={preferences.haptics ? 'ON' : 'OFF'} compact variant={preferences.haptics ? 'primary' : 'secondary'}
          onPress={() => setPreferences(p => ({ ...p, haptics: !p.haptics }))} /></View>
      </Card>
      <Card><Label>LOCAL PREVIEW DATA</Label><AppText style={styles.smallMuted}>Vehicle profiles, builds, tune profiles, and preferences are stored on this device.</AppText>
        <Button title="CLEAR LOCAL WORKSPACE" variant="danger" onPress={() => Alert.alert('Reset preview data?', 'This removes locally saved vehicles, builds, and tune profiles.', [
          { text: 'Cancel', style: 'cancel' }, { text: 'Reset', style: 'destructive', onPress: async () => {
            await AsyncStorage.removeItem(STORE_KEY);
            await AsyncStorage.removeItem(LEGACY_KEY);
            setPersistenceWritable(true);
            setVehicles([]); setSelectedVehicleId('');
            setTunes([]); setValues(cloneValues()); setPreferences({ units: 'Metric', precision: 1, haptics: true });
            setScreen('Garage');
          }}
        ])} />
      </Card>
      <Card><Label>ABOUT</Label><AppText style={styles.cardHeading}>ATLAS-D.B.P</AppText><AppText style={styles.smallMuted}>Advanced Tuning & Lap Analytics System</AppText>
        <AppText style={styles.micro}>INTERACTIVE EXPO PROTOTYPE · ENGINE SOURCE INTEGRATED · PLATFORM BUILD / RUNTIME VALIDATION PENDING</AppText></Card>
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
    { key: 'Garage', label: 'GARAGE', glyph: 'G' }, { key: 'Build', label: 'BUILD', glyph: 'B' },
    { key: 'Tune', label: 'TUNE', glyph: 'T' }, { key: 'Compare', label: 'COMPARE', glyph: 'C' },
    { key: 'More', label: 'MORE', glyph: '···' }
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
    <View style={styles.bottomNav}>{navItems.map(item => <Pressable key={item.key} onPress={() => setScreen(item.key)}
      accessibilityRole="tab" accessibilityState={{ selected: screen === item.key || (item.key === 'More' && ['Setups', 'Laps', 'Settings'].includes(screen)) }}
      style={styles.navItem}><View style={[styles.navGlyph, (screen === item.key || (item.key === 'More' && ['Setups', 'Laps', 'Settings'].includes(screen))) && styles.navGlyphActive]}>
        <AppText style={styles.navGlyphText}>{item.glyph}</AppText></View>
      <AppText style={[styles.navLabel, (screen === item.key || (item.key === 'More' && ['Setups', 'Laps', 'Settings'].includes(screen))) && styles.navLabelActive]}>{item.label}</AppText>
    </Pressable>)}</View>

    <Modal visible={addOpen} transparent animationType="slide" onRequestClose={() => setAddOpen(false)}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalBackdrop}>
        <View style={styles.modalSheet}><View style={styles.modalHeader}><View><Label>GARAGE</Label><AppText style={styles.cardHeading}>Add vehicle profile</AppText></View>
          <Button title="CLOSE" compact variant="quiet" onPress={() => setAddOpen(false)} /></View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.modalContent}>
            <Label>FORZA GAME</Label><View style={styles.chipWrap}>{GAMES.map(g =>
              <Chip key={g} title={g.replace('Forza ', '').replace(' (2023)', '')} selected={draft.game === g} onPress={() => setDraft(d => ({ ...d, game: g }))} />)}</View>
            <View style={styles.formGrid}>
              <Field label="YEAR" value={draft.year} onChangeText={year => setDraft(d => ({ ...d, year }))} />
              <Field label="MANUFACTURER" value={draft.make} onChangeText={make => setDraft(d => ({ ...d, make }))} />
              <Field label="MODEL / VARIANT" value={draft.model} onChangeText={model => setDraft(d => ({ ...d, model }))} />
              <Field label="PERFORMANCE INDEX" value={draft.pi} onChangeText={pi => setDraft(d => ({ ...d, pi }))} />
              <Field label={`WEIGHT (${unitLabels(preferences.units).mass})`} value={draft.weight} onChangeText={weight => setDraft(d => ({ ...d, weight }))} keyboardType="decimal-pad" />
              <Field label="FRONT WEIGHT (%)" value={draft.front} onChangeText={front => setDraft(d => ({ ...d, front }))} keyboardType="decimal-pad" />
              <Field label={`POWER (${unitLabels(preferences.units).power})`} value={draft.power} onChangeText={power => setDraft(d => ({ ...d, power }))} keyboardType="decimal-pad" />
              <Field label={`TORQUE (${unitLabels(preferences.units).torque})`} value={draft.torque} onChangeText={torque => setDraft(d => ({ ...d, torque }))} keyboardType="decimal-pad" />
              <Field label={`WHEELBASE (${unitLabels(preferences.units).length})`} value={draft.wheelbase} onChangeText={wheelbase => setDraft(d => ({ ...d, wheelbase }))} keyboardType="decimal-pad" />
              <Field label={`TRACK WIDTH (${unitLabels(preferences.units).length})`} value={draft.track} onChangeText={track => setDraft(d => ({ ...d, track }))} keyboardType="decimal-pad" />
              <Field label={`TIRE DIAMETER (${unitLabels(preferences.units).length})`} value={draft.tireDiameter} onChangeText={tireDiameter => setDraft(d => ({ ...d, tireDiameter }))} keyboardType="decimal-pad" />
            </View>
            <Label>DRIVETRAIN</Label><View style={styles.chipWrap}>{(['AWD', 'RWD', 'FWD'] as Drivetrain[]).map(d =>
              <Chip key={d} title={d} selected={draft.drivetrain === d} onPress={() => setDraft(old => ({ ...old, drivetrain: d }))} />)}</View>
            <Label>ADJUSTABLE AERO ON THIS EXACT BUILD</Label><View style={styles.chipWrap}>
              <Chip title="Unknown" selected={draft.adjustableAero === null} onPress={() => setDraft(old => ({ ...old, adjustableAero: null }))} />
              <Chip title="No" selected={draft.adjustableAero === false} onPress={() => setDraft(old => ({ ...old, adjustableAero: false }))} />
              <Chip title="Yes" selected={draft.adjustableAero === true} onPress={() => setDraft(old => ({ ...old, adjustableAero: true }))} />
            </View>
            <AppText style={styles.smallMuted}>Enter only physical values you know for this exact vehicle/build. Solver input remains disabled until every required value is present and aero status is chosen.</AppText>
            <Button title="CREATE VEHICLE & CONFIGURE BUILD" variant="primary" onPress={addVehicle} />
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
    buttonRow: { flexDirection: 'row', gap: 8 }, button: { minHeight: 42, paddingHorizontal: 13, borderRadius: 8, alignItems: 'center', justifyContent: 'center', flex: 1 },
    button_primary: { backgroundColor: palette.silver }, button_secondary: { backgroundColor: palette.panel2, borderWidth: 1, borderColor: palette.line },
    button_quiet: { backgroundColor: 'transparent' }, button_danger: { backgroundColor: '#2B1B1D', borderWidth: 1, borderColor: '#6B393D' },
    buttonCompact: { minHeight: 33, paddingHorizontal: 10, flex: 0 }, buttonDisabled: { opacity: 0.4 },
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
    chip: { borderWidth: 1, borderColor: palette.line, borderRadius: 7, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: palette.bg },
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
    input: { minHeight: 42, color: palette.white, backgroundColor: palette.bg, borderWidth: 1, borderColor: palette.line, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 9, fontSize: 12 },
    upgradeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
    upgradeOption: { width: '48%', minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 7, padding: 9, backgroundColor: palette.bg, borderWidth: 1, borderColor: palette.line, borderRadius: 8 },
    upgradeOptionSelected: { backgroundColor: '#14241D', borderColor: '#4B8066' },
    upgradeCheck: { color: palette.muted, fontSize: 13, fontWeight: '900' }, upgradeCheckSelected: { color: palette.green },
    upgradeLabel: { color: palette.white, fontSize: 10, fontWeight: '700', flex: 1 },
    disciplineGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
    tabRail: { gap: 7, paddingVertical: 2 },
    tuneTab: { paddingHorizontal: 12, paddingVertical: 10, backgroundColor: palette.panel, borderWidth: 1, borderColor: palette.line, borderRadius: 7 },
    tuneTabActive: { backgroundColor: '#27333F', borderColor: '#8393A2' },
    tuneTabText: { color: palette.muted, fontSize: 9, fontWeight: '900', letterSpacing: 0.5 },
    tuneTabTextActive: { color: palette.white },
    parameterRow: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: palette.line },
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
    navItem: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 2 },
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
