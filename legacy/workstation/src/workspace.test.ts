import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { telemetryParserStatus, parseLapTime, userTimeDelta } from './lapAnalysis.ts';
import {
  PRIMARY_DESTINATIONS, commitSetup, diffLists, diffParameterMaps, engineDiscipline, migrateUpgrades,
  navSelection, parseWorkspaceDocument, profileErrors, restoreSetupRevision, setupMatches, toggleSelection,
  vehicleMatches, verifiedSolutionAllowed, workspaceExport, type StoredTune,
} from './workspace.ts';

const legacy = migrateUpgrades({
  'ENGINE & POWER': ['Exhaust', 'Exhaust'],
  'PLATFORM & HANDLING': ['Brakes', 'Springs and dampers', 'Weight reduction', 'Custom cage'],
  'TIRES & RIMS': ['Tire compound'],
});
assert.deepEqual(legacy.Engine, ['Exhaust']);
assert.deepEqual(legacy.Brakes, ['Brakes']);
assert.deepEqual(legacy.Suspension, ['Springs and dampers']);
assert.deepEqual(legacy['Platform and handling'], ['Weight reduction', 'Custom cage']);
assert.deepEqual(legacy.Tires, ['Tire compound']);

const created = commitSetup(null, {
  vehicleId: 'v', buildId: 'b', buildSignature: 'sig', name: 'Street', game: 'Forza Horizon 5',
  discipline: 'Street / Road Sport', values: { Tires: [2.2, null] }, notes: 'cold', evidence: 'user_entered',
}, 100, 't1');
assert.equal(created.revisions?.length, 1);
assert.equal(created.revisions?.[0].reason, 'created');
const edited = commitSetup(created, { ...created, name: 'Street wet', values: { Tires: [2.4, 2.3] }, notes: 'wet' }, 200, 'rev');
assert.equal(edited.id, 't1');
assert.equal(edited.revisions?.at(-1)?.name, 'Street');
assert.deepEqual(edited.values.Tires, [2.4, 2.3]);
const restored = restoreSetupRevision(edited, edited.revisions![0].id, 300, 'back');
assert.equal(restored?.name, 'Street');
assert.equal(restored?.revisions?.at(-1)?.reason, 'restored');
assert.equal(restoreSetupRevision(edited, 'missing', 300, 'x'), null);

assert.equal(vehicleMatches({ make: 'A', model: 'B', year: '2022', game: 'Forza Horizon 6', pi: 'S1', drivetrain: 'AWD' }, 'horizon 6', 'All'), true);
assert.equal(vehicleMatches({ make: 'A', model: 'B', year: '2022', game: 'Forza Horizon 6', pi: 'S1', drivetrain: 'AWD' }, '', 'Forza Horizon 5'), false);
assert.equal(setupMatches({ name: 'Wet', discipline: 'Circuit', game: 'Forza Motorsport (2023)', vehicleId: 'v' }, 'A B', 'wet', 'All', 'All', 'All'), true);
assert.equal(setupMatches({ name: 'Wet', discipline: 'Circuit', game: 'Forza Motorsport (2023)', vehicleId: 'v' }, 'A B', '', 'Forza Horizon 5', 'All', 'All'), false);
assert.deepEqual(toggleSelection(['a', 'b'], 'c', 2), ['b', 'c']);
assert.deepEqual(toggleSelection(['a'], 'a', 4), []);

const parts = diffLists(['Exhaust', 'Brakes'], ['Brakes', 'Wing']);
assert.deepEqual(parts.shared, ['Brakes']);
assert.deepEqual(parts.onlyLeft, ['Exhaust']);
assert.deepEqual(parts.onlyRight, ['Wing']);
const rows = diffParameterMaps({ Tires: [1, null] }, { Tires: [1, 2] }, { Tires: ['Front pressure', 'Rear pressure'] });
assert.equal(rows[0].relation, 'same');
assert.equal(rows[1].relation, 'only-right');

assert.equal(verifiedSolutionAllowed({ available: true, rangesVerified: false, gripStreet: true, catalogEvidence: 0 }), false);
assert.equal(verifiedSolutionAllowed({ available: true, rangesVerified: true, gripStreet: true, catalogEvidence: 0 }), true);
assert.equal(engineDiscipline('Forza Horizon 5', true, false).status, 'unconfirmed_fixture');
assert.equal(engineDiscipline('Forza Horizon 5', true, false).engineSupported, true);
assert.ok(profileErrors({ game: 'Forza Horizon 5', make: '', model: 'M', drivetrain: 'Unknown', unitsKnown: false, adjustableAero: null, numbers: { Weight: '' } }).length >= 4);

const exported = workspaceExport({ vehicles: [{ id: 'v' }], tunes: [], sessions: [], preferences: { units: 'Metric' }, selectedVehicleId: 'v' });
const parsed = parseWorkspaceDocument(JSON.parse(exported));
assert.equal(parsed.ok, true);
assert.equal(parseWorkspaceDocument({ version: 3, vehicles: [], tunes: 'no' }).ok, false);
assert.equal(parseWorkspaceDocument({ version: 3, vehicles: [{ id: 'v' }], tunes: [], sessions: [{ id: 's', source: 'telemetry' }] }).ok, false);

assert.deepEqual(PRIMARY_DESTINATIONS.length, 6);
assert.equal(navSelection('Build'), 'Garage');
assert.equal(navSelection('Tune'), 'Tune');
assert.equal(telemetryParserStatus().available, false);
assert.equal(parseLapTime('1:42.550'), 102.55);
assert.equal(parseLapTime('nope'), null);
assert.equal(userTimeDelta('1:42.000', '1:42.500')?.seconds, 0.5);

const app = readFileSync('App.tsx', 'utf8');
for (const banned of ['SAMPLE_LAPS', '1:42.550', 'gold', 'champagne', 'bronze', 'copper', 'rose-gold', '#FFD700']) {
  assert.equal(app.toLowerCase().includes(banned.toLowerCase()), false, `App.tsx contains prohibited token ${banned}`);
}
assert.match(app, /telemetryParserStatus/);
assert.doesNotMatch(app, /demo data/i);

const tune: StoredTune = created;
assert.equal(tune.evidence, 'user_entered');
console.log('workspace, lap-analysis seam, and interface regression tests passed');
