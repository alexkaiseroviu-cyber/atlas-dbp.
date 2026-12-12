import assert from 'node:assert/strict';
import { createBoxMesh, createIcosphereMesh } from './primitives';
import { recalculateNormals, flipNormals } from './normals';
import { decimateMesh } from './decimate';
import { validateMesh, detectDuplicateVertices } from './validate';
import { centerMeshAtOrigin, meshStats, scaleMesh } from './mesh';

const box = createBoxMesh('TestBox', 1);
assert.equal(validateMesh(box).ok, true);
assert.equal(meshStats(box).triangles, 12);

const shifted = scaleMesh(box, 1);
shifted.positions = Float32Array.from(shifted.positions.map((v, i) => (i % 3 === 0 ? v + 2 : v)));
const centered = centerMeshAtOrigin(shifted);
const stats = meshStats(centered);
assert.ok(Math.abs(stats.bounds.center.x) < 1e-6);
assert.ok(Math.abs(stats.bounds.center.y) < 1e-6);
assert.ok(Math.abs(stats.bounds.center.z) < 1e-6);

const scaled = scaleMesh(centered, 2);
assert.ok(Math.abs(meshStats(scaled).bounds.size.x - 2) < 1e-5);

const withNormals = recalculateNormals(scaled);
const flipped = flipNormals(withNormals);
assert.equal(validateMesh(flipped).ok, true);
assert.ok(Math.abs(flipped.normals[1] + withNormals.normals[1]) < 1e-6);
assert.equal(flipped.indices[1], withNormals.indices[2]);
assert.equal(flipped.indices[2], withNormals.indices[1]);

const sphere = createIcosphereMesh('Sphere', 0.5, 2, 42);
assert.equal(validateMesh(sphere).ok, true);
assert.ok(meshStats(sphere).triangles > 20);

const decimated = decimateMesh(sphere, 0.15);
assert.equal(validateMesh(decimated).ok, true);
assert.ok(meshStats(decimated).vertices < meshStats(sphere).vertices);

assert.equal(detectDuplicateVertices(box), 16);

assert.throws(() => scaleMesh(box, 0));
assert.throws(() => decimateMesh(sphere, 0));

console.log('geometry.test.ts passed');
