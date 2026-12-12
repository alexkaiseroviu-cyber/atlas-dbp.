import assert from 'node:assert/strict';
import { createIcosphereMesh } from '../geometry/primitives';
import { buildPackageManifest, buildPackageReadme } from './manifest';

const mesh = createIcosphereMesh('ManifestSubject', 0.35, 1, 3);
const manifest = buildPackageManifest({
  mesh,
  format: 'glb',
  preset: 'unity',
  fileNames: ['ManifestSubject.glb', 'atlas-manifest.json', 'README.txt'],
  scaleHint: '1 unit = 1 meter',
  importHints: ['Import with UnityGLTF'],
  now: Date.parse('2026-03-15T12:00:00.000Z'),
});

assert.equal(manifest.generator, 'ATLAS Studio');
assert.equal(manifest.format, 'glb');
assert.equal(manifest.preset, 'unity');
assert.equal(manifest.createdAt, '2026-03-15T12:00:00.000Z');
assert.equal(manifest.units, 'meters');
assert.ok(manifest.triangleCount > 0);
assert.ok(manifest.vertexCount > 0);
assert.equal(manifest.hasNormals, true);
assert.match(manifest.transferHonesty, /share\/download only/i);
assert.deepEqual(manifest.files, [
  'ManifestSubject.glb',
  'atlas-manifest.json',
  'README.txt',
]);

const readme = buildPackageReadme(manifest);
assert.match(readme, /# ATLAS Studio export package/);
assert.match(readme, /Import with UnityGLTF/);
assert.match(readme, /ManifestSubject\.glb/);

console.log('manifest.test.ts passed');
