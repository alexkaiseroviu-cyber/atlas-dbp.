import assert from 'node:assert/strict';
import { createBoxMesh, createIcosphereMesh } from './primitives';
import { recalculateNormals, flipNormals } from './normals';
import { decimateMesh } from './decimate';
import { validateMesh, detectDuplicateVertices } from './validate';
import { centerMeshAtOrigin, meshStats, scaleMesh } from './mesh';

const box = createBoxMesh('TestBox', 1);
assert.equal(validateMesh(box).ok, true);
assert.equal(meshStats(box).triangles, 12);

const centered = centerMeshAtOrigin(box);
const stats = meshStats(centered);
assert.ok(Math.abs(stats.bounds.center.x) < 1e-6);
assert.ok(Math.abs(stats.bounds.center.y) < 1e-6);

const scaled = scaleMesh(centered, 2);
assert.ok(Math.abs(meshStats(scaled).bounds.size.x - 2) < 1e-5);

const flipped = flipNormals(recalculateNormals(scaled));
assert.equal(validateMesh(flipped).ok, true);

const sphere = createIcosphereMesh('Sphere', 0.5, 2, 42);
assert.equal(validateMesh(sphere).ok, true);
assert.ok(meshStats(sphere).triangles > 20);

const decimated = decimateMesh(sphere, 0.4);
assert.equal(validateMesh(decimated).ok, true);
assert.ok(meshStats(decimated).triangles < meshStats(sphere).triangles);

assert.ok(detectDuplicateVertices(box) >= 0);

assert.throws(() => scaleMesh(box, 0));
assert.throws(() => decimateMesh(sphere, 0));

console.log('geometry.test.ts passed');
