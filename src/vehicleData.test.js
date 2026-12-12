function missing() { return { value: null, status: 'missing' }; }
function createUserVehicle(partial) {
  const now = Date.now();
  return {
    id: partial.id || `user-${now}`,
    gameId: partial.gameId,
    verificationStatus: 'user_entered',
    provenance: [{ source: 'user' }],
    manufacturer: partial.manufacturer ? { value: partial.manufacturer, status: 'user_entered' } : missing(),
    model: partial.model ? { value: partial.model, status: 'user_entered' } : missing(),
    year: partial.year || missing(),
    massKg: partial.massKg || missing(),
    frontWeightFraction: partial.frontWeightFraction || missing(),
    updatedAt: now,
  };
}
function validateVehicleRecord(record) {
  const errors = [];
  if (!record.manufacturer.value) errors.push('manufacturer required');
  if (!record.model.value) errors.push('model required');
  if (record.massKg.value !== null && (record.massKg.value < 100 || record.massKg.value > 10000)) errors.push('mass out of range');
  if (record.frontWeightFraction.value !== null && (record.frontWeightFraction.value < 0.05 || record.frontWeightFraction.value > 0.95)) errors.push('front weight out of range');
  return { valid: errors.length === 0, errors };
}

const v = createUserVehicle({ gameId: 'FH5', manufacturer: 'Porsche', model: '911' });
if (!validateVehicleRecord(v).valid) throw new Error('basic should pass');
const bad = createUserVehicle({ gameId: 'FH5', manufacturer: 'X', model: 'Y', massKg: { value: 50, status: 'user_entered' } });
if (validateVehicleRecord(bad).valid) throw new Error('bad mass should fail');
console.log('vehicle validation tests passed');
