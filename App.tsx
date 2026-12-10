import React, { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, TextInput, Vibration, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { toEngineVehicleInput, unitLabels, type EngineVehicleInput, type Drivetrain } from './src/units';

type Tab = 'Garage' | 'Tune' | 'Compare' | 'Setups' | 'Lap Analysis' | 'Settings';
type Vehicle = { id: string; game: string; year: string; make: string; model: string; physical?: EngineVehicleInput };
type Setup = { id: string; vehicleId: string; name: string; notes: string; updatedAt: number };
type Prefs = { units: 'Metric' | 'Imperial'; precision: number; haptics: boolean; appearance: 'Dark' | 'Light' | 'System' };
const TABS: Tab[] = ['Garage', 'Tune', 'Compare', 'Setups', 'Lap Analysis', 'Settings'];
const KEY = { vehicles: 'atlas.vehicles.v1', setups: 'atlas.setups.v1', prefs: 'atlas.preferences.v1' };
const DEFAULT_PREFS: Prefs = { units: 'Metric', precision: 2, haptics: true, appearance: 'Dark' };

export default function App() {
  const [tab, setTab] = useState<Tab>('Garage');
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [setups, setSetups] = useState<Setup[]>([]);
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const [loaded, setLoaded] = useState(false);
  const [modal, setModal] = useState<'vehicle' | 'setup' | null>(null);
  const [game, setGame] = useState('Forza Horizon 5');
  const [year, setYear] = useState('');
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [mass, setMass] = useState('');
  const [frontWeightPercent, setFrontWeightPercent] = useState('');
  const [wheelbase, setWheelbase] = useState('');
  const [track, setTrack] = useState('');
  const [tireDiameter, setTireDiameter] = useState('');
  const [power, setPower] = useState('');
  const [torque, setTorque] = useState('');
  const [drivetrain, setDrivetrain] = useState<Drivetrain>('AWD');
  const [adjustableAero, setAdjustableAero] = useState(false);
  const [vehicleId, setVehicleId] = useState('');
  const [setupName, setSetupName] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const values = await Promise.all([AsyncStorage.getItem(KEY.vehicles), AsyncStorage.getItem(KEY.setups), AsyncStorage.getItem(KEY.prefs)]);
        if (values[0]) setVehicles(JSON.parse(values[0]));
        if (values[1]) setSetups(JSON.parse(values[1]));
        if (values[2]) setPrefs({ ...DEFAULT_PREFS, ...JSON.parse(values[2]) });
      } catch { Alert.alert('Storage warning', 'Some saved local data could not be loaded.'); }
      finally { setLoaded(true); }
    })();
  }, []);
  useEffect(() => { if (loaded) AsyncStorage.setItem(KEY.vehicles, JSON.stringify(vehicles)).catch(() => {}); }, [vehicles, loaded]);
  useEffect(() => { if (loaded) AsyncStorage.setItem(KEY.setups, JSON.stringify(setups)).catch(() => {}); }, [setups, loaded]);
  useEffect(() => { if (loaded) AsyncStorage.setItem(KEY.prefs, JSON.stringify(prefs)).catch(() => {}); }, [prefs, loaded]);

  const dark = prefs.appearance !== 'Light';
  const C = dark
    ? { bg: '#08090B', panel: '#111317', raised: '#1B1F24', line: '#2A3038', text: '#F5F6F7', muted: '#A1A8B1', accent: '#D8DDE3', green: '#48B987', orange: '#E4A45D', red: '#E16B6B' }
    : { bg: '#F3F4F5', panel: '#FFFFFF', raised: '#E8EAED', line: '#D4D8DD', text: '#15181C', muted: '#626B75', accent: '#343B44', green: '#16865A', orange: '#A96A20', red: '#C44949' };
  const feedback = () => { if (prefs.haptics) Vibration.vibrate(8); };
  const updatePref = <K extends keyof Prefs,>(key: K, value: Prefs[K]) => { feedback(); setPrefs(old => ({ ...old, [key]: value })); };
  const selectedVehicle = vehicleId || (vehicles[0] ? vehicles[0].id : '');
  const findVehicle = (id: string) => vehicles.find(v => v.id === id);
  const addVehicle = () => {
    if (!make.trim() || !model.trim()) { Alert.alert('Vehicle details required', 'Enter a manufacturer and model.'); return; }
    const physicalValues = [mass, frontWeightPercent, wheelbase, track, tireDiameter, power, torque];
    const hasPhysicalInput = physicalValues.some(value => value.trim().length > 0);
    let physical: EngineVehicleInput | undefined;
    if (hasPhysicalInput) {
      if (physicalValues.some(value => value.trim().length === 0)) {
        Alert.alert('Incomplete physical specifications', 'Enter all seven numeric physical values, or leave all of them blank.');
        return;
      }
      try {
        physical = toEngineVehicleInput({
          mass: Number(mass), frontWeightPercent: Number(frontWeightPercent),
          wheelbase: Number(wheelbase), track: Number(track), tireDiameter: Number(tireDiameter),
          drivetrain, adjustableAero, power: Number(power), torque: Number(torque),
        }, prefs.units);
      } catch (error) {
        Alert.alert('Physical specifications rejected', error instanceof Error ? error.message : 'Check the entered values.');
        return;
      }
    }
    const v: Vehicle = { id: String(Date.now()), game, year: year.trim(), make: make.trim(), model: model.trim(), physical };
    setVehicles(old => [...old, v]); setVehicleId(v.id); setMake(''); setModel(''); setYear('');
    setMass(''); setFrontWeightPercent(''); setWheelbase(''); setTrack(''); setTireDiameter(''); setPower(''); setTorque('');
    setDrivetrain('AWD'); setAdjustableAero(false); setModal(null); feedback();
  };
  const addSetup = () => {
    if (!selectedVehicle) { Alert.alert('Select a vehicle', 'Add a vehicle in Garage first.'); return; }
    if (!setupName.trim()) { Alert.alert('Setup name required', 'Enter a setup name.'); return; }
    setSetups(old => [{ id: String(Date.now()), vehicleId: selectedVehicle, name: setupName.trim(), notes: notes.trim(), updatedAt: Date.now() }, ...old]);
    setSetupName(''); setNotes(''); setModal(null); feedback();
  };
  const removeVehicle = (id: string) => Alert.alert('Remove vehicle?', 'Saved setup records will remain.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => { setVehicles(old => old.filter(v => v.id !== id)); if (vehicleId === id) setVehicleId(''); } }]);
  const removeSetup = (id: string) => Alert.alert('Delete setup?', 'This cannot be undone.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => setSetups(old => old.filter(s => s.id !== id)) }]);

  const heading = (eyebrow: string, title: string, subtitle: string) => <View style={{ marginBottom: 5 }}><Text style={[S.eyebrow, { color: C.muted }]}>{eyebrow.toUpperCase()}</Text><Text style={[S.title, { color: C.text }]}>{title}</Text><Text style={[S.subtitle, { color: C.muted }]}>{subtitle}</Text></View>;
  const card = (content: React.ReactNode, key?: string) => <View key={key} style={[S.card, { backgroundColor: C.panel, borderColor: C.line }]}>{content}</View>;
  const button = (label: string, fn: () => void, secondary = false) => <Pressable onPress={() => { feedback(); fn(); }} style={[S.button, { backgroundColor: secondary ? C.raised : C.accent }]}><Text style={{ color: secondary ? C.text : (dark ? '#08090B' : '#FFFFFF'), fontWeight: '900', letterSpacing: 0.5 }}>{label}</Text></Pressable>;
  const chip = (label: string, active: boolean, fn: () => void) => <Pressable onPress={() => { feedback(); fn(); }} style={[S.chip, { borderColor: active ? C.accent : C.line, backgroundColor: active ? C.raised : 'transparent' }]}><Text style={{ color: C.text, fontSize: 11, fontWeight: active ? '800' : '500' }}>{label}</Text></Pressable>;
  const field = (label: string, value: string, onChange: (v: string) => void, placeholder: string, numeric = false) => <View style={{ gap: 6, marginTop: 10 }}><Text style={[S.eyebrow, { color: C.muted }]}>{label}</Text><TextInput value={value} onChangeText={onChange} keyboardType={numeric ? 'decimal-pad' : 'default'} placeholder={placeholder} placeholderTextColor={C.muted} style={[S.input, { color: C.text, backgroundColor: C.raised, borderColor: C.line }]} /></View>;
  const metric = (label: string, value: string) => <View style={[S.metric, { backgroundColor: C.panel, borderColor: C.line }]}><Text style={[S.metricValue, { color: C.text }]}>{value}</Text><Text style={[S.eyebrow, { color: C.muted }]}>{label}</Text></View>;

  let body: React.ReactNode;
  if (!loaded) body = <Text style={{ color: C.muted }}>Loading local workspace…</Text>;
  else if (tab === 'Garage') body = <>
    {heading('Vehicle workspace', 'Garage', 'Locally stored vehicle profiles.')}
    <View style={{ flexDirection: 'row', gap: 8 }}>{metric('VEHICLES', String(vehicles.length))}{metric('SETUPS', String(setups.length))}{metric('GAMES', '03')}</View>
    {button('+ ADD VEHICLE', () => setModal('vehicle'))}
    {vehicles.length === 0 ? card(<><Text style={[S.cardTitle, { color: C.text }]}>No vehicles yet</Text><Text style={[S.body, { color: C.muted }]}>Add a vehicle profile to organize tuning work. Vehicle details are user-entered; no verified catalog is connected.</Text></>) : vehicles.map(v => card(<>
      <View style={S.row}><View style={{ flex: 1 }}><Text style={[S.eyebrow, { color: C.muted }]}>{v.game.toUpperCase()} {v.year ? '· ' + v.year : ''}</Text><Text style={[S.cardTitle, { color: C.text }]}>{v.make} {v.model}</Text></View><Pressable onPress={() => removeVehicle(v.id)}><Text style={{ color: C.red, fontWeight: '800' }}>REMOVE</Text></Pressable></View>
      {chip(selectedVehicle === v.id ? 'SELECTED' : 'SELECT VEHICLE', selectedVehicle === v.id, () => setVehicleId(v.id))}
      {v.physical ? <Text style={[S.body, { color: C.muted }]}>PHYSICAL INPUTS SAVED · SI ENGINE UNITS · {v.physical.drivetrain === 0 ? 'FWD' : v.physical.drivetrain === 1 ? 'RWD' : 'AWD'}</Text> : <Text style={[S.body, { color: C.muted }]}>Physical specifications not entered.</Text>}
    </>, v.id))}
  </>;
  else if (tab === 'Setups') body = <>
    {heading('Tuning library', 'Setups', 'Organize setup records and notes by vehicle.')}
    {button('+ CREATE SETUP', () => setModal('setup'))}
    {setups.length === 0 ? card(<><Text style={[S.cardTitle, { color: C.text }]}>No saved setups</Text><Text style={[S.body, { color: C.muted }]}>Create a setup record after adding a vehicle. Engine-backed tuning values are not available yet.</Text></>) : setups.map(s => {
      const v = findVehicle(s.vehicleId);
      return card(<><View style={S.row}><Text style={[S.cardTitle, { color: C.text, flex: 1 }]}>{s.name}</Text><Pressable onPress={() => removeSetup(s.id)}><Text style={{ color: C.red, fontWeight: '800' }}>DELETE</Text></Pressable></View><Text style={[S.body, { color: C.muted }]}>{v ? v.make + ' ' + v.model + ' · ' + v.game : 'Vehicle record unavailable'}</Text><Text style={[S.body, { color: C.text }]}>{s.notes || 'No notes added.'}</Text><Text style={[S.eyebrow, { color: C.muted }]}>UPDATED {new Date(s.updatedAt).toLocaleDateString()}</Text></>, s.id);
    })}
  </>;
  else if (tab === 'Compare') body = <>
    {heading('Workspace review', 'Compare', 'Comparison is limited to saved setup metadata.')}
    {setups.length < 2 ? card(<><Text style={[S.cardTitle, { color: C.text }]}>Two setups required</Text><Text style={[S.body, { color: C.muted }]}>Save at least two setup records. Parameter and performance comparisons are not connected.</Text></>) : setups.slice(0, 2).map(s => {
      const v = findVehicle(s.vehicleId);
      return card(<><Text style={[S.eyebrow, { color: C.muted }]}>SAVED SETUP</Text><Text style={[S.cardTitle, { color: C.text }]}>{s.name}</Text><Text style={[S.body, { color: C.muted }]}>{v ? v.make + ' ' + v.model : 'Vehicle unavailable'}</Text><Text style={[S.body, { color: C.text }]}>{s.notes || 'No notes'}</Text></>, s.id);
    })}
    {card(<Text style={[S.body, { color: C.orange }]}>No performance score, tuning delta, lap-time prediction, or recommendation is generated.</Text>)}
  </>;
  else if (tab === 'Tune' || tab === 'Lap Analysis') {
    const tune = tab === 'Tune';
    body = <>{heading('Engine connection required', tab, tune ? 'Tuning workspace and parameter controls.' : 'Lap ingestion and verified lap analytics.')}
      {card(<><View style={[S.dot, { backgroundColor: C.orange }]} /><Text style={[S.cardTitle, { color: C.text, marginTop: 10 }]}>ENGINE NOT INTEGRATED</Text><Text style={[S.body, { color: C.muted }]}>This feature remains unavailable until the documented ATLAS C ABI and C++17 engine are integrated and built for both platforms.</Text></>)}
      {card(<><Text style={[S.eyebrow, { color: C.muted }]}>CURRENTLY DISABLED</Text><Text style={[S.body, { color: C.text }]}>No tuning calculations, range validation, performance conclusions, lap ingestion, or analytics are performed.</Text></>)}
    </>;
  } else body = <>
    {heading('Application controls', 'Settings', 'Preferences are stored locally on this device.')}
    {card(<><Text style={[S.cardTitle, { color: C.text }]}>Appearance</Text><View style={S.chips}>{(['Dark', 'Light', 'System'] as const).map(x => chip(x, prefs.appearance === x, () => updatePref('appearance', x)))}</View></>)}
    {card(<><Text style={[S.cardTitle, { color: C.text }]}>Units</Text><View style={S.chips}>{(['Metric', 'Imperial'] as const).map(x => chip(x, prefs.units === x, () => updatePref('units', x)))}</View></>)}
    {card(<><Text style={[S.cardTitle, { color: C.text }]}>Numeric precision</Text><View style={S.chips}>{[1, 2, 3, 4].map(x => chip(x + ' decimals', prefs.precision === x, () => updatePref('precision', x)))}</View></>)}
    {card(<View style={S.row}><View style={{ flex: 1 }}><Text style={[S.cardTitle, { color: C.text }]}>Haptic feedback</Text><Text style={[S.body, { color: C.muted }]}>Short device vibration on supported actions.</Text></View>{chip(prefs.haptics ? 'ON' : 'OFF', prefs.haptics, () => updatePref('haptics', !prefs.haptics))}</View>)}
    {card(<><Text style={[S.eyebrow, { color: C.muted }]}>DATA & PRIVACY</Text><Text style={[S.body, { color: C.text }]}>Vehicle profiles, setup records, and preferences are stored on-device. No account, telemetry, cloud sync, or network dependency is configured.</Text></>)}
    {card(<><Text style={[S.eyebrow, { color: C.muted }]}>MIGRATION STATUS</Text><Text style={[S.body, { color: C.text }]}>Expo / React Native interface foundation. C++ engine integration and store release validation remain outstanding.</Text></>)}
  </>;

  return <SafeAreaView style={[S.safe, { backgroundColor: C.bg }]}>
    <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
    <View style={[S.header, { borderBottomColor: C.line }]}><View><Text style={[S.brand, { color: C.text }]}>ATLAS<Text style={{ color: C.muted }}>-D.B.P</Text></Text><Text style={[S.eyebrow, { color: C.muted, marginTop: 3 }]}>DIVISION OF BESPOKE PERFORMANCE</Text></View><View style={[S.local, { borderColor: C.line }]}><View style={[S.dot, { backgroundColor: C.green, width: 6, height: 6 }]} /><Text style={[S.eyebrow, { color: C.muted }]}>LOCAL</Text></View></View>
    <ScrollView contentContainerStyle={S.content} keyboardShouldPersistTaps="handled">{body}</ScrollView>
    <View style={[S.nav, { backgroundColor: C.panel, borderTopColor: C.line }]}>{TABS.map(t => <Pressable key={t} onPress={() => { feedback(); setTab(t); }} style={S.navItem}><View style={[S.navMark, { backgroundColor: tab === t ? C.accent : 'transparent' }]} /><Text numberOfLines={1} style={{ color: tab === t ? C.text : C.muted, fontSize: 8, fontWeight: tab === t ? '900' : '600' }}>{t === 'Lap Analysis' ? 'LAPS' : t.toUpperCase()}</Text></Pressable>)}</View>
    <Modal visible={modal !== null} transparent animationType="slide" onRequestClose={() => setModal(null)}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={S.backdrop}><View style={[S.modal, { backgroundColor: C.panel, borderColor: C.line }]}>
        <View style={S.row}><Text style={[S.cardTitle, { color: C.text }]}>{modal === 'vehicle' ? 'Add vehicle' : 'Create setup'}</Text><Pressable onPress={() => setModal(null)}><Text style={{ color: C.muted, fontWeight: '800' }}>CLOSE</Text></Pressable></View>
        {modal === 'vehicle' ? <>
          <Text style={[S.eyebrow, { color: C.muted }]}>GAME</Text><View style={S.chips}>{['Forza Horizon 5', 'Forza Horizon 6', 'Forza Motorsport (2023)'].map(g => chip(g.replace('Forza ', '').replace(' (2023)', ''), game === g, () => setGame(g)))}</View>
          {field('YEAR (OPTIONAL)', year, setYear, 'e.g. 2022')}{field('MANUFACTURER', make, setMake, 'e.g. Porsche')}{field('MODEL', model, setModel, 'e.g. 911 GT3')}
          <View style={{ gap: 5, marginTop: 12 }}><Text style={[S.eyebrow, { color: C.muted }]}>PHYSICAL SPECIFICATIONS · OPTIONAL</Text><Text style={[S.body, { color: C.muted }]}>User-entered vehicle measurements. Complete every numeric field or leave this section blank. Values are converted to SI before engine integration.</Text></View>
          {(() => { const u = unitLabels(prefs.units); return <>
            {field('MASS (' + u.mass + ')', mass, setMass, 'e.g. ' + (prefs.units === 'Metric' ? '1500' : '3307'), true)}
            {field('FRONT WEIGHT (%)', frontWeightPercent, setFrontWeightPercent, 'e.g. 55', true)}
            {field('WHEELBASE (' + u.length + ')', wheelbase, setWheelbase, 'e.g. ' + (prefs.units === 'Metric' ? '2.7' : '106.3'), true)}
            {field('TRACK WIDTH (' + u.length + ')', track, setTrack, 'e.g. ' + (prefs.units === 'Metric' ? '1.6' : '63'), true)}
            {field('TIRE DIAMETER (' + u.length + ')', tireDiameter, setTireDiameter, 'e.g. ' + (prefs.units === 'Metric' ? '0.68' : '26.8'), true)}
            {field('POWER (' + u.power + ')', power, setPower, 'e.g. ' + (prefs.units === 'Metric' ? '400' : '536'), true)}
            {field('TORQUE (' + u.torque + ')', torque, setTorque, 'e.g. ' + (prefs.units === 'Metric' ? '600' : '443'), true)}
          </>; })()}
          <Text style={[S.eyebrow, { color: C.muted, marginTop: 8 }]}>DRIVETRAIN</Text>
          <View style={S.chips}>{(['FWD', 'RWD', 'AWD'] as const).map(value => chip(value, drivetrain === value, () => setDrivetrain(value)))}</View>
          <View style={S.row}><Text style={[S.body, { color: C.text }]}>Adjustable aero</Text>{chip(adjustableAero ? 'YES' : 'NO', adjustableAero, () => setAdjustableAero(value => !value))}</View>
          {button('SAVE VEHICLE', addVehicle)}
        </> : <>
          <Text style={[S.eyebrow, { color: C.muted }]}>VEHICLE</Text><View style={S.chips}>{vehicles.map(v => chip(v.make + ' ' + v.model, selectedVehicle === v.id, () => setVehicleId(v.id)))}</View>
          {field('SETUP NAME', setupName, setSetupName, 'e.g. Road racing')}
          <View style={{ gap: 6, marginTop: 10 }}><Text style={[S.eyebrow, { color: C.muted }]}>NOTES</Text><TextInput multiline value={notes} onChangeText={setNotes} placeholder="Add setup notes…" placeholderTextColor={C.muted} style={[S.input, { minHeight: 85, textAlignVertical: 'top', color: C.text, backgroundColor: C.raised, borderColor: C.line }]} /></View>
          {button('SAVE SETUP', addSetup)}
        </>}
      </View></KeyboardAvoidingView>
    </Modal>
  </SafeAreaView>;
}

const S = StyleSheet.create({
  safe: { flex: 1 }, header: { paddingHorizontal: 18, paddingVertical: 13, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { fontSize: 21, fontWeight: '900', letterSpacing: 1.6 }, eyebrow: { fontSize: 8, letterSpacing: 1.3, fontWeight: '800' }, local: { borderWidth: 1, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', gap: 6 },
  content: { padding: 17, paddingBottom: 28, gap: 12 }, title: { fontSize: 30, fontWeight: '900', letterSpacing: -0.8, marginTop: 4 }, subtitle: { fontSize: 12, lineHeight: 18, marginTop: 5 },
  metric: { flex: 1, borderWidth: 1, borderRadius: 11, padding: 11, gap: 3 }, metricValue: { fontSize: 23, fontWeight: '900' }, card: { borderWidth: 1, borderRadius: 13, padding: 14, gap: 9 },
  cardTitle: { fontSize: 15, fontWeight: '800' }, body: { fontSize: 12, lineHeight: 18 }, row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  button: { minHeight: 45, borderRadius: 10, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 15 }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, chip: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 9, paddingVertical: 8 },
  input: { borderWidth: 1, borderRadius: 9, paddingHorizontal: 11, paddingVertical: 10, fontSize: 14 }, dot: { width: 9, height: 9, borderRadius: 6 },
  nav: { borderTopWidth: 1, flexDirection: 'row', paddingHorizontal: 3, paddingTop: 8, paddingBottom: Platform.OS === 'ios' ? 3 : 8 }, navItem: { flex: 1, alignItems: 'center', gap: 6, paddingVertical: 3 }, navMark: { width: 18, height: 3, borderRadius: 2 },
  backdrop: { flex: 1, backgroundColor: '#000000AA', justifyContent: 'flex-end' }, modal: { borderTopLeftRadius: 21, borderTopRightRadius: 21, borderWidth: 1, padding: 19, paddingBottom: 32, gap: 11, maxHeight: '90%' }
});
