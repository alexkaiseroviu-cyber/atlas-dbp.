import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LEGAL_DOCUMENTS, OWNER_PLACEHOLDER } from './legal.ts';
import {
  PRIMARY_DESTINATIONS, buildRecordSignature, commitSetup, diffRevisionViews, navSelection,
  parseWorkspaceDocument, revisionViews, workspaceExport,
} from './workspace.ts';

assert.deepEqual([...PRIMARY_DESTINATIONS], ['Garage', 'Tune', 'Compare', 'Setups', 'Laps', 'Settings']);
for (const destination of PRIMARY_DESTINATIONS) assert.equal(navSelection(destination), destination);
assert.equal(navSelection('Build'), 'Garage');

const stock = buildRecordSignature({ Engine: ['Exhaust'], Brakes: [] });
const track = buildRecordSignature({ Engine: ['Exhaust', 'Camshaft'], Brakes: ['Brakes'] });
assert.notEqual(stock, track);
const saved = commitSetup(null, {
  vehicleId: 'v1', buildId: 'build-track', buildSignature: track, name: 'Street', game: 'Forza Horizon 5',
  discipline: 'Street / Road Sport', values: { Tires: [2.1, 2.0] }, notes: '', evidence: 'user_entered',
}, 10, 'setup-1');
assert.equal(saved.buildId, 'build-track');
assert.equal(saved.buildSignature, track);
const edited = commitSetup(saved, { ...saved, values: { Tires: [2.4, 2.2] }, buildSignature: track }, 20, 'edit');
const views = revisionViews(edited);
assert.equal(views[0].marker, 'current');
assert.ok(views.length >= 2);
const compared = diffRevisionViews(edited, views[0].id, views[1].id, { Tires: ['Front pressure', 'Rear pressure'] });
assert.ok(compared);
assert.equal(compared?.rows.some(row => row.relation === 'different'), true);
assert.equal(diffRevisionViews(edited, views[0].id, views[0].id, {}), null);

const valid = JSON.parse(workspaceExport({ vehicles: [{ id: 'v1' }], tunes: [saved], sessions: [], preferences: {}, selectedVehicleId: 'v1' }));
assert.equal(parseWorkspaceDocument(valid).ok, true);
const cases: [unknown, RegExp][] = [
  [null, /JSON object/],
  [{ version: 2, vehicles: [], tunes: [] }, /version 3/],
  [{ format: 'other', version: 3, vehicles: [], tunes: [] }, /Unsupported format/],
  [{ version: 3, vehicles: [{ id: ' ' }], tunes: [] }, /missing its id/],
  [{ version: 3, vehicles: [], tunes: [{ id: 't', vehicleId: 'v', values: { Tires: ['high'] } }] }, /finite numbers|revision/],
  [{ version: 3, vehicles: [], tunes: [{ id: 't', vehicleId: 'v', values: {}, revisions: [{ id: '', reason: 'created', name: 'n', values: {} }] }] }, /revision/],
  [{ version: 3, vehicles: [], tunes: [], preferences: [] }, /Preferences/],
  [{ version: 3, vehicles: [], tunes: [], sessions: [{ id: 's', source: 'recorded' }] }, /user_entered/],
];
for (const [input, pattern] of cases) {
  const result = parseWorkspaceDocument(input);
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.error, pattern);
}

const appSource = readFileSync('App.tsx', 'utf8');
const config = JSON.parse(readFileSync('app.json', 'utf8'));
assert.equal(config.expo.ios.infoPlist.ITSAppUsesNonExemptEncryption, false);
assert.equal(config.expo.ios.privacyManifests.NSPrivacyTracking, false);
const apiTypes = config.expo.ios.privacyManifests.NSPrivacyAccessedAPITypes as { NSPrivacyAccessedAPIType: string; NSPrivacyAccessedAPITypeReasons: string[] }[];
assert.ok(apiTypes.some(item => item.NSPrivacyAccessedAPIType === 'NSPrivacyAccessedAPICategoryFileTimestamp' && item.NSPrivacyAccessedAPITypeReasons.includes('C617.1')));
assert.ok(apiTypes.some(item => item.NSPrivacyAccessedAPIType === 'NSPrivacyAccessedAPICategoryUserDefaults' && item.NSPrivacyAccessedAPITypeReasons.includes('CA92.1')));
const legalFiles = { privacy: 'docs/legal/PRIVACY_POLICY.md', terms: 'docs/legal/TERMS_OF_USE.md', trademark: 'docs/legal/TRADEMARK_NOTICE.md', notices: 'docs/legal/THIRD_PARTY_NOTICES.md' } as const;
assert.match(readFileSync('docs/legal/STORE_COMPLIANCE_CHECKLIST.md', 'utf8'), /no root `LICENSE` file/);
assert.match(appSource, /LEGAL_DOCUMENTS/);
assert.match(appSource, /BACK TO SETTINGS/);
for (const document of LEGAL_DOCUMENTS) {
  const markdown = readFileSync(legalFiles[document.id], 'utf8');
  assert.ok(markdown.includes(OWNER_PLACEHOLDER), document.id);
  assert.ok(markdown.includes(document.title) || markdown.toLowerCase().includes(document.title), document.title);
  for (const section of document.sections) {
    assert.ok(markdown.includes(section.heading), section.heading);
    for (const paragraph of section.paragraphs) assert.ok(markdown.includes(paragraph), paragraph.slice(0, 48));
  }
}
const terms = LEGAL_DOCUMENTS.find(item => item.id === 'terms');
assert.ok(terms?.sections.some(section => section.heading === 'Sim-racing and video-game use only'));
assert.match(terms?.sections.flatMap(section => section.paragraphs).join(' ') || '', /real-world vehicle tuning, suspension, braking/);

console.log('interaction tests passed');
