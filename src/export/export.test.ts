import assert from 'node:assert/strict';
import { createIcosphereMesh } from '../geometry/primitives';
import { exportGlb, exportGltfJson } from './glb';
import { exportObj, exportMtl } from './obj';
import { exportStlBinary } from './stl';
import { exportPly } from './ply';
import { exportUsda, exportUsdz } from './usd';
import { createStoreZip } from './zipStore';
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

const usda = exportUsda(mesh);
assert.match(usda, /^#usda 1\.0/m);
assert.match(usda, /def Mesh "Geometry"/);
assert.match(usda, /point3f\[\] points/);
assert.match(usda, /faceVertexIndices/);

const usdz = exportUsdz(mesh);
assert.ok(usdz.byteLength > 100);
const usdzBytes = new Uint8Array(usdz);
assert.equal(usdzBytes[0], 0x50);
assert.equal(usdzBytes[1], 0x4b);

const zip = createStoreZip([{ path: 'probe.txt', data: new TextEncoder().encode('atlas') }]);
assert.ok(zip.byteLength > 30);

// USDZ alignment extra field must use tag 0x1986 when padding is present.
const padded = createStoreZip([
  { path: 'a.usda', data: new TextEncoder().encode('#usda 1.0\n') },
  { path: 'b.usda', data: new TextEncoder().encode('#usda 1.0\n') },
]);
const paddedBytes = new Uint8Array(padded);
assert.equal(paddedBytes[0], 0x50);
assert.equal(paddedBytes[1], 0x4b);
// Scan local headers for extra tag 0x1986 when extra length > 0.
let foundPaddingTag = false;
let cursor = 0;
while (cursor + 30 < paddedBytes.length) {
  const sig = paddedBytes[cursor] | (paddedBytes[cursor + 1] << 8) | (paddedBytes[cursor + 2] << 16) | (paddedBytes[cursor + 3] << 24);
  if (sig !== 0x04034b50) break;
  const nameLen = paddedBytes[cursor + 26] | (paddedBytes[cursor + 27] << 8);
  const extraLen = paddedBytes[cursor + 28] | (paddedBytes[cursor + 29] << 8);
  const compSize = paddedBytes[cursor + 18] | (paddedBytes[cursor + 19] << 8) | (paddedBytes[cursor + 20] << 16) | (paddedBytes[cursor + 21] << 24);
  if (extraLen >= 4) {
    const tag = paddedBytes[cursor + 30 + nameLen] | (paddedBytes[cursor + 30 + nameLen + 1] << 8);
    if (tag === 0x1986) foundPaddingTag = true;
  }
  cursor += 30 + nameLen + extraLen + compSize;
}
assert.equal(foundPaddingTag, true, 'expected at least one 0x1986 alignment extra field');

const blenderGlb = buildExportArtifacts(mesh, 'glb', 'blender');
assert.equal(blenderGlb.length, 3);
assert.equal(blenderGlb[0].format, 'glb');
assert.equal(blenderGlb[1].fileName, 'atlas-manifest.json');
assert.equal(blenderGlb[2].fileName, 'README.txt');
const blenderManifest = JSON.parse(String(blenderGlb[1].data));
assert.equal(blenderManifest.preset, 'blender');
assert.ok(Array.isArray(blenderManifest.files));
assert.match(String(blenderGlb[2].data), /Transfer honesty/);

const objPack = buildExportArtifacts(mesh, 'obj', 'autodesk');
assert.equal(objPack.length, 4);
assert.equal(objPack[0].fileName.endsWith('.obj'), true);
assert.equal(objPack[1].fileName.endsWith('.mtl'), true);

const usdzPack = buildExportArtifacts(mesh, 'usdz', 'generic');
assert.equal(usdzPack.length, 3);
assert.equal(usdzPack[0].format, 'usdz');

const usdPack = buildExportArtifacts(mesh, 'usd', 'blender');
assert.equal(usdPack.length, 3);
assert.match(String(usdPack[0].data), /#usda/);

console.log('export.test.ts passed');
