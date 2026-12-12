import assert from 'node:assert/strict';
import { createIcosphereMesh } from '../geometry/primitives';
import { exportGlb, exportGltfJson } from './glb';
import { exportObj, exportMtl } from './obj';
import { exportStlBinary } from './stl';
import { exportPly } from './ply';
import { buildExportArtifacts } from './presets';

const mesh = createIcosphereMesh('ExportSubject', 0.4, 1, 7);

const glb = exportGlb(mesh);
assert.ok(glb.byteLength > 100);
const glbBytes = new Uint8Array(glb);
assert.equal(String.fromCharCode(glbBytes[0], glbBytes[1], glbBytes[2], glbBytes[3]), 'glTF');

const gltf = JSON.parse(exportGltfJson(mesh));
assert.equal(gltf.asset.version, '2.0');
assert.ok(typeof gltf.buffers[0].uri === 'string' && gltf.buffers[0].uri.startsWith('data:'));

const obj = exportObj(mesh);
assert.match(obj, /^# ATLAS Studio OBJ export/m);
assert.match(obj, /^v /m);
assert.match(obj, /^f /m);
assert.match(exportMtl(mesh), /newmtl/);

const stl = exportStlBinary(mesh);
assert.ok(stl.byteLength >= 84);
const stlView = new DataView(stl);
assert.equal(stlView.getUint32(80, true), mesh.indices.length / 3);

const ply = exportPly(mesh);
assert.match(ply, /^ply/m);
assert.match(ply, /end_header/);

const blenderGlb = buildExportArtifacts(mesh, 'glb', 'blender');
assert.equal(blenderGlb.length, 1);
assert.equal(blenderGlb[0].format, 'glb');

const objPack = buildExportArtifacts(mesh, 'obj', 'autodesk');
assert.equal(objPack.length, 2);

assert.throws(() => buildExportArtifacts(mesh, 'usdz', 'unreal'));

console.log('export.test.ts passed');
