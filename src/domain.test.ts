import assert from 'node:assert/strict';
import { classifySolution, missing, validateTuningRequest } from './domain.ts';
import { LEGACY_KEY, STORE_KEY, restoreWorkspace, saveWorkspace, type StorageLike } from './persistence.ts';

const game = { id: 'g1', name: 'Test game', status: 'verified' as const, engineGameId: 0 as const };
const vehicle = { id: 'v1', gameId: { value: 'g1', status: 'verified' as const }, year: missing<number>(), make: { value: 'User make', status: 'user_entered' as const }, model: { value: 'User model', status: 'user_entered' as const }, pi: missing<string>(), mass: { value: 1400, status: 'user_entered' as const }, frontWeightPercent: { value: 50, status: 'user_entered' as const }, drivetrain: { value: 'RWD' as const, status: 'user_entered' as const }, power: { value: 300, status: 'user_entered' as const }, torque: { value: 400, status: 'user_entered' as const }, wheelbase: { value: 2.5, status: 'user_entered' as const }, track: { value: 1.6, status: 'user_entered' as const }, tireDiameter: { value: 0.7, status: 'user_entered' as const }, adjustableAero: { value: false, status: 'user_entered' as const } };
const discipline = { id: 'd', gameId: 'g1', name: 'test', status: 'verified' as const, engineSupported: true };
const build = { id: 'b', vehicleId: 'v1', name: 'build', upgrades: [], updatedAt: 0 };
const req = { game, vehicle, build, discipline, physicalUnits: 'Metric' as const };
assert.equal(validateTuningRequest(req).valid, true);
assert.equal(validateTuningRequest({ ...req, vehicle: { ...vehicle, mass: missing<number>() } }).valid, false);
assert.equal(validateTuningRequest({ ...req, discipline: { ...discipline, engineSupported: false } }).valid, false);
assert.equal(validateTuningRequest({ ...req, build: { ...build, upgrades: [{ id: 'u', name: 'x', category: 'x', compatibility: 'unknown' as const, evidence: 'unverified' as const }] } }).valid, false);
assert.equal(classifySolution({ success: true, values: { x: 1 } }, true).status, 'fixture_blocked');
assert.equal(classifySolution({ success: false, error: 'native error' }, false).status, 'error');
class Memory implements StorageLike { data = new Map<string,string>(); async getItem(k:string){return this.data.get(k) ?? null;} async setItem(k:string,v:string){this.data.set(k,v);} async removeItem(k:string){this.data.delete(k);} }
const store = new Memory();
store.data.set(LEGACY_KEY, JSON.stringify({ vehicles: [{ id: 'kept' }], prefs: { units: 'Metric' } }));
const migrated = await restoreWorkspace(store);
assert.equal(migrated.status, 'migrated'); assert.equal(migrated.workspace.vehicles.length, 1);
await saveWorkspace(store, migrated.workspace); assert.equal(JSON.parse(store.data.get(STORE_KEY)!).version, 3);
assert.ok(store.data.has(LEGACY_KEY), 'migration retains the source record for recovery');
store.data.set(STORE_KEY, '{broken');
const corrupt = await restoreWorkspace(store); assert.equal(corrupt.status, 'recovered'); assert.match(corrupt.workspace.recovery[0], /preserved/); assert.equal(corrupt.workspace.vehicles.length, 0);
store.data.set(STORE_KEY, JSON.stringify({ version: 3, vehicles: 'partial', tunes: [] }));
assert.equal((await restoreWorkspace(store)).status, 'recovered');
const failing: StorageLike = { getItem: async () => null, setItem: async () => { throw new Error('disk full'); }, removeItem: async () => undefined };
await assert.rejects(() => saveWorkspace(failing, migrated.workspace), /disk full/);
console.log('domain and persistence tests passed');
