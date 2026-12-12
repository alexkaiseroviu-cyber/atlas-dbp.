import { EMPTY_VEHICLE_CATALOG, importVehicleCatalog, stableVehicleId, searchVehicleCatalog, type FieldEvidence, type SourceReference, type VehicleCatalogRecord } from './vehicleCatalog.ts';
function assert(condition: boolean, message: string): asserts condition { if (!condition) throw new Error(message); }
const source: SourceReference = { id:'source-official-test', title:'Official vehicle specification', publisher:'Test Publisher', sourceType:'official', license:'Redistribution permitted for test fixture', retrievedAt:'2026-12-01T00:00:00.000Z' };
const ev = <T>(value:T|null,status:FieldEvidence<T>['status']=value===null?'MISSING':'VERIFIED'):FieldEvidence<T> => ({ value,status,sourceIds:value===null?[]:[source.id],confidence:value===null?null:1 });
const record:VehicleCatalogRecord = {
 id:stableVehicleId('FH5','Example Motors','Example Coupe',2020),gameId:'FH5',
 manufacturer:ev('Example Motors'),model:ev('Example Coupe'),modelYear:ev(2020),displayName:ev('2020 Example Motors Example Coupe'),
 classification:ev<string>(null),category:ev<string>(null),dlc:ev<string[]>(null),engineConfiguration:ev<string>(null),displacementLitres:ev<number>(null),aspiration:ev<string>(null),drivetrain:ev<'FWD'|'RWD'|'AWD'>(null),
 powerKilowatts:ev<number>(null),torqueNewtonMetres:ev<number>(null),massKilograms:ev<number>(null),frontWeightFraction:ev<number>(null),cylinderCount:ev<number>(null),transmission:ev<string>(null),gearCount:ev<number>(null),
 upgrades:[],conflicts:[],notes:[],recordStatus:'PARTIALLY_VERIFIED',createdAt:'2026-12-01T00:00:00.000Z',updatedAt:'2026-12-01T00:00:00.000Z'
};
assert(stableVehicleId('FH5','Example Motors','Example Coupe',2020)===record.id,'stable ID must be deterministic');
assert(stableVehicleId('FH5','Example Motors','Example Coupe',2020)!==stableVehicleId('FH6','Example Motors','Example Coupe',2020),'game IDs must differ');
const imported=importVehicleCatalog(EMPTY_VEHICLE_CATALOG,[record],[source]);
assert(imported.committed&&imported.acceptedCount===1,'valid batch must commit');
assert(imported.catalog.records.length===1,'record must be stored');
assert(searchVehicleCatalog(imported.catalog,'example').length===1,'offline search must find record');
assert(searchVehicleCatalog(imported.catalog,'example',{gameId:'FM2023'}).length===0,'game filters must be isolated');
const duplicate=importVehicleCatalog(imported.catalog,[record],[source]);
assert(!duplicate.committed&&duplicate.duplicateCandidates.length===1,'duplicate must require review');
assert(duplicate.catalog===imported.catalog,'failed import must preserve original catalog');
const invalid=importVehicleCatalog(EMPTY_VEHICLE_CATALOG,[{gameId:'FH6'}],[source]);
assert(!invalid.committed&&invalid.rejectedCount===1,'invalid batch must not commit');
assert(invalid.catalog.records.length===0,'invalid batch must leave catalog unchanged');
const badSource={...record,id:'bad-source',manufacturer:{...record.manufacturer,sourceIds:['unknown-source']}};
const rejected=importVehicleCatalog(EMPTY_VEHICLE_CATALOG,[badSource],[source]);
assert(!rejected.committed&&rejected.rejectedCount===1,'unknown provenance must be rejected');
console.log('vehicleCatalog tests passed');
