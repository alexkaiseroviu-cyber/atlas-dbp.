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

const second:VehicleCatalogRecord = { ...record, id:stableVehicleId('FH5','Example Motors','Second Coupe',2021), model:ev('Second Coupe'), modelYear:ev(2021), displayName:ev('2021 Example Motors Second Coupe') };
const reusedSource=importVehicleCatalog(imported.catalog,[second],[]);
assert(reusedSource.committed&&reusedSource.catalog.records.length===2,'records may reuse source metadata already in the catalog');
const batchDuplicate=importVehicleCatalog(EMPTY_VEHICLE_CATALOG,[record,{...record}], [source]);
assert(!batchDuplicate.committed&&batchDuplicate.duplicateCandidates.length===1,'duplicates inside a batch must be detected');
assert(batchDuplicate.catalog.records.length===0,'duplicate batch must be atomic');
const conflictRecord:VehicleCatalogRecord = {
 ...record,
 recordStatus:'CONFLICTED',
 powerKilowatts:{value:null,status:'CONFLICTED',sourceIds:[source.id],confidence:null,limitations:'Two sources disagree.'},
 conflicts:[{field:'powerKilowatts',candidates:[{value:320,sourceIds:[source.id]},{value:330,sourceIds:[source.id]}],detectedAt:'2026-12-01T00:00:00.000Z'}],
};
const conflictedImport=importVehicleCatalog(EMPTY_VEHICLE_CATALOG,[conflictRecord],[source]);
assert(conflictedImport.committed&&conflictedImport.acceptedCount===1,'well-formed conflicted records must be preserved for review');
assert(conflictedImport.conflicts.length===1&&conflictedImport.catalog.records[0].recordStatus==='CONFLICTED','conflict evidence must remain visible after import');
const missingIdentity=importVehicleCatalog(EMPTY_VEHICLE_CATALOG,[{...record,manufacturer:ev<string>(null)}],[source]);
assert(!missingIdentity.committed&&missingIdentity.rejectedCount===1,'identity fields cannot be null');
const unstableId=importVehicleCatalog(EMPTY_VEHICLE_CATALOG,[{...record,id:'arbitrary-id'}],[source]);
assert(!unstableId.committed&&unstableId.issues.some(issue=>issue.code==='ID_NOT_STABLE'),'record IDs must be deterministic');
const invalidTimestamp=importVehicleCatalog(EMPTY_VEHICLE_CATALOG,[{...record,updatedAt:'yesterday'}],[source]);
assert(!invalidTimestamp.committed&&invalidTimestamp.issues.some(issue=>issue.code==='RECORD_TIMESTAMP_INVALID'),'timestamps must be ISO-8601');
