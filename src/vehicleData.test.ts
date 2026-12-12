import { createUserVehicle, validateVehicleRecord, importVehicleRecords } from './vehicleData.ts';

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(msg);
}

const v = createUserVehicle({ gameId: 'FH5', manufacturer: 'Porsche', model: '911 GT3' });
assert(v.verificationStatus === 'user_entered', 'user status');
assert(v.manufacturer.value === 'Porsche', 'make');
const val = validateVehicleRecord(v);
assert(val.valid, 'valid basic');

const bad = createUserVehicle({ gameId: 'FH5', manufacturer: 'X', model: 'Y', massKg: { value: 50, status: 'user_entered' } as any });
const badVal = validateVehicleRecord(bad);
assert(!badVal.valid, 'rejects bad mass');

const imported = importVehicleRecords([
  { gameId: 'FH6', manufacturer: 'BMW', model: 'M3' },
  { gameId: 'INVALID' },
]);
assert(imported.accepted.length === 1, 'accepted one');
assert(imported.rejected.length === 1, 'rejected one');

console.log('vehicleData tests passed');
