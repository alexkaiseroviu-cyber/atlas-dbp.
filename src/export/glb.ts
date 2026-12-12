import type { MeshData } from '../domain/types';
import { validateMesh } from '../geometry/validate';
import { recalculateNormals } from '../geometry/normals';

/**
 * Minimal glTF 2.0 binary (GLB) writer for triangle meshes with
 * POSITION, NORMAL, TEXCOORD_0, and a PBR metallic-roughness material.
 */
export function exportGlb(mesh: MeshData): ArrayBuffer {
  const prepared = prepareMeshForGltf(mesh);
  const validation = validateMesh(prepared);
  if (!validation.ok) {
    throw new Error(`Cannot export invalid mesh: ${validation.issues.map((i) => i.message).join(' ')}`);
  }

  const positions = prepared.positions;
  const normals = prepared.normals;
  const uvs = prepared.uvs;
  const indices = prepared.indices;

  const positionBytes = positions.byteLength;
  const normalBytes = normals.byteLength;
  const uvBytes = uvs.byteLength;
  const indexBytes = indices.byteLength;

  const positionOffset = 0;
  const normalOffset = align4(positionOffset + positionBytes);
  const uvOffset = align4(normalOffset + normalBytes);
  const indexOffset = align4(uvOffset + uvBytes);
  const binSize = align4(indexOffset + indexBytes);

  const bin = new ArrayBuffer(binSize);
  const binBytes = new Uint8Array(bin);
  binBytes.set(new Uint8Array(positions.buffer, positions.byteOffset, positions.byteLength), positionOffset);
  binBytes.set(new Uint8Array(normals.buffer, normals.byteOffset, normals.byteLength), normalOffset);
  binBytes.set(new Uint8Array(uvs.buffer, uvs.byteOffset, uvs.byteLength), uvOffset);
  binBytes.set(new Uint8Array(indices.buffer, indices.byteOffset, indices.byteLength), indexOffset);

  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) {
    min[0] = Math.min(min[0], positions[i]);
    min[1] = Math.min(min[1], positions[i + 1]);
    min[2] = Math.min(min[2], positions[i + 2]);
    max[0] = Math.max(max[0], positions[i]);
    max[1] = Math.max(max[1], positions[i + 1]);
    max[2] = Math.max(max[2], positions[i + 2]);
  }

  const [r, g, b, a] = prepared.material.baseColor;
  const gltf = {
    asset: {
      version: '2.0',
      generator: 'ATLAS Studio',
    },
    scenes: [{ name: 'Scene', nodes: [0] }],
    scene: 0,
    nodes: [{ mesh: 0, name: prepared.name }],
    meshes: [
      {
        name: prepared.name,
        primitives: [
          {
            attributes: {
              POSITION: 0,
              NORMAL: 1,
              TEXCOORD_0: 2,
            },
            indices: 3,
            material: 0,
          },
        ],
      },
    ],
    materials: [
      {
        name: prepared.material.name,
        pbrMetallicRoughness: {
          baseColorFactor: [r, g, b, a],
          metallicFactor: prepared.material.metallic,
          roughnessFactor: prepared.material.roughness,
        },
        doubleSided: true,
      },
    ],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: positions.length / 3,
        type: 'VEC3',
        max,
        min,
      },
      {
        bufferView: 1,
        componentType: 5126,
        count: normals.length / 3,
        type: 'VEC3',
      },
      {
        bufferView: 2,
        componentType: 5126,
        count: uvs.length / 2,
        type: 'VEC2',
      },
      {
        bufferView: 3,
        componentType: 5125,
        count: indices.length,
        type: 'SCALAR',
      },
    ],
    bufferViews: [
      { buffer: 0, byteOffset: positionOffset, byteLength: positionBytes, target: 34962 },
      { buffer: 0, byteOffset: normalOffset, byteLength: normalBytes, target: 34962 },
      { buffer: 0, byteOffset: uvOffset, byteLength: uvBytes, target: 34962 },
      { buffer: 0, byteOffset: indexOffset, byteLength: indexBytes, target: 34963 },
    ],
    buffers: [{ byteLength: binSize }],
  };

  const jsonUtf8 = new TextEncoder().encode(JSON.stringify(gltf));
  const jsonPadding = (4 - (jsonUtf8.byteLength % 4)) % 4;
  const jsonChunkLength = jsonUtf8.byteLength + jsonPadding;
  const totalLength = 12 + 8 + jsonChunkLength + 8 + binSize;
  const out = new ArrayBuffer(totalLength);
  const view = new DataView(out);
  const bytes = new Uint8Array(out);

  view.setUint32(0, 0x46546c67, true); // glTF
  view.setUint32(4, 2, true);
  view.setUint32(8, totalLength, true);

  view.setUint32(12, jsonChunkLength, true);
  view.setUint32(16, 0x4e4f534a, true); // JSON
  bytes.set(jsonUtf8, 20);
  for (let i = 0; i < jsonPadding; i++) bytes[20 + jsonUtf8.byteLength + i] = 0x20;

  const binChunkOffset = 20 + jsonChunkLength;
  view.setUint32(binChunkOffset, binSize, true);
  view.setUint32(binChunkOffset + 4, 0x004e4942, true); // BIN
  bytes.set(binBytes, binChunkOffset + 8);

  return out;
}

/** Standards-compliant .gltf with embedded base64 buffer (no external .bin). */
export function exportGltfJson(mesh: MeshData): string {
  const prepared = prepareMeshForGltf(mesh);
  const validation = validateMesh(prepared);
  if (!validation.ok) {
    throw new Error(`Cannot export invalid mesh: ${validation.issues.map((i) => i.message).join(' ')}`);
  }

  const positions = prepared.positions;
  const normals = prepared.normals;
  const uvs = prepared.uvs;
  const indices = prepared.indices;

  const positionBytes = positions.byteLength;
  const normalBytes = normals.byteLength;
  const uvBytes = uvs.byteLength;
  const indexBytes = indices.byteLength;
  const positionOffset = 0;
  const normalOffset = align4(positionOffset + positionBytes);
  const uvOffset = align4(normalOffset + normalBytes);
  const indexOffset = align4(uvOffset + uvBytes);
  const binSize = align4(indexOffset + indexBytes);

  const bin = new ArrayBuffer(binSize);
  const binBytes = new Uint8Array(bin);
  binBytes.set(new Uint8Array(positions.buffer, positions.byteOffset, positions.byteLength), positionOffset);
  binBytes.set(new Uint8Array(normals.buffer, normals.byteOffset, normals.byteLength), normalOffset);
  binBytes.set(new Uint8Array(uvs.buffer, uvs.byteOffset, uvs.byteLength), uvOffset);
  binBytes.set(new Uint8Array(indices.buffer, indices.byteOffset, indices.byteLength), indexOffset);

  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) {
    min[0] = Math.min(min[0], positions[i]);
    min[1] = Math.min(min[1], positions[i + 1]);
    min[2] = Math.min(min[2], positions[i + 2]);
    max[0] = Math.max(max[0], positions[i]);
    max[1] = Math.max(max[1], positions[i + 1]);
    max[2] = Math.max(max[2], positions[i + 2]);
  }

  const [r, g, b, a] = prepared.material.baseColor;
  const uri = `data:application/octet-stream;base64,${bytesToBase64(binBytes)}`;

  const gltf = {
    asset: { version: '2.0', generator: 'ATLAS Studio' },
    scenes: [{ name: 'Scene', nodes: [0] }],
    scene: 0,
    nodes: [{ mesh: 0, name: prepared.name }],
    meshes: [
      {
        name: prepared.name,
        primitives: [
          {
            attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 },
            indices: 3,
            material: 0,
          },
        ],
      },
    ],
    materials: [
      {
        name: prepared.material.name,
        pbrMetallicRoughness: {
          baseColorFactor: [r, g, b, a],
          metallicFactor: prepared.material.metallic,
          roughnessFactor: prepared.material.roughness,
        },
        doubleSided: true,
      },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: positions.length / 3, type: 'VEC3', max, min },
      { bufferView: 1, componentType: 5126, count: normals.length / 3, type: 'VEC3' },
      { bufferView: 2, componentType: 5126, count: uvs.length / 2, type: 'VEC2' },
      { bufferView: 3, componentType: 5125, count: indices.length, type: 'SCALAR' },
    ],
    bufferViews: [
      { buffer: 0, byteOffset: positionOffset, byteLength: positionBytes, target: 34962 },
      { buffer: 0, byteOffset: normalOffset, byteLength: normalBytes, target: 34962 },
      { buffer: 0, byteOffset: uvOffset, byteLength: uvBytes, target: 34962 },
      { buffer: 0, byteOffset: indexOffset, byteLength: indexBytes, target: 34963 },
    ],
    buffers: [{ byteLength: binSize, uri }],
  };

  return `${JSON.stringify(gltf, null, 2)}\n`;
}

function prepareMeshForGltf(mesh: MeshData): MeshData {
  let prepared = mesh;
  if (prepared.normals.length !== prepared.positions.length) {
    prepared = recalculateNormals(prepared);
  }
  if (prepared.uvs.length !== (prepared.positions.length / 3) * 2) {
    prepared = {
      ...prepared,
      uvs: new Float32Array((prepared.positions.length / 3) * 2),
    };
  }
  return prepared;
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function align4(value: number): number {
  return (value + 3) & ~3;
}
