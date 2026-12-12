import type { DestinationPreset, ExportFormat, MeshData } from '../domain/types';
import { exportGlb, exportGltfJson } from './glb';
import { exportMtl, exportObj } from './obj';
import { exportPly } from './ply';
import { exportStlBinary } from './stl';
import { exportUsda, exportUsdz } from './usd';

export interface ExportPresetDefinition {
  id: DestinationPreset;
  name: string;
  description: string;
  recommendedFormats: ExportFormat[];
  scaleHint: string;
  notes: string[];
  /** Direct injection into desktop DCC apps is not claimed until verified. */
  transferMethods: string[];
}

export const EXPORT_PRESETS: ExportPresetDefinition[] = [
  {
    id: 'generic',
    name: 'Generic',
    description: 'Interchange package for general 3D software.',
    recommendedFormats: ['glb', 'gltf', 'obj', 'usdz'],
    scaleHint: '1 unit = 1 meter',
    notes: ['Preserves geometry, UVs, normals, and base PBR factors where format allows.'],
    transferMethods: ['Native share sheet', 'Downloadable package', 'Cloud link (planned)'],
  },
  {
    id: 'blender',
    name: 'Blender',
    description: 'Blender-oriented package (glTF preferred).',
    recommendedFormats: ['glb', 'gltf', 'obj', 'usd'],
    scaleHint: '1 unit = 1 meter (Blender Metric)',
    notes: [
      'Import via File → Import → glTF 2.0 (.glb/.gltf) or USD (.usda/.usdz).',
      'A future Blender add-on is planned; not available yet.',
    ],
    transferMethods: ['AirDrop / Files', 'Download link', 'Future Blender add-on'],
  },
  {
    id: 'unreal',
    name: 'Unreal Engine 5',
    description: 'UE5-oriented mesh package with scale guidance.',
    recommendedFormats: ['glb', 'obj', 'usd'],
    scaleHint: '1 unit = 1 meter (UE default is cm — scale ×100 on import if needed)',
    notes: [
      'Prefer Datasmith/glTF workflows. FBX requires licensed tooling — not claimed here.',
      'Collision / Nanite prep recommendations are documented; automatic Nanite settings are planned.',
      'A future UE plugin is planned; not available yet.',
    ],
    transferMethods: ['Downloadable package', 'Cloud link (planned)', 'Future UE plugin'],
  },
  {
    id: 'unity',
    name: 'Unity',
    description: 'Unity-compatible glTF/OBJ package.',
    recommendedFormats: ['glb', 'gltf', 'obj', 'usdz'],
    scaleHint: '1 unit = 1 meter',
    notes: ['Import with a glTF package (e.g. UnityGLTF) or OBJ importer. USDZ via compatible importers.'],
    transferMethods: ['Downloadable package', 'Cloud link (planned)'],
  },
  {
    id: 'godot',
    name: 'Godot',
    description: 'Godot 4 glTF-first package.',
    recommendedFormats: ['glb', 'gltf'],
    scaleHint: '1 unit = 1 meter',
    notes: ['Godot imports .glb/.gltf natively.'],
    transferMethods: ['Downloadable package', 'Cloud link (planned)'],
  },
  {
    id: 'autodesk',
    name: 'Autodesk / CAD-adjacent',
    description: 'OBJ/STL/PLY for Maya, 3ds Max, and CAD-adjacent tools.',
    recommendedFormats: ['obj', 'stl', 'ply', 'usd'],
    scaleHint: '1 unit = 1 meter — confirm scene units on import',
    notes: ['FBX is not exported until a properly licensed pipeline is approved.'],
    transferMethods: ['Downloadable package', 'Cloud link (planned)'],
  },
];

export interface ExportArtifact {
  fileName: string;
  mimeType: string;
  encoding: 'binary' | 'utf8';
  data: ArrayBuffer | string;
  format: ExportFormat;
}

export function buildExportArtifacts(
  mesh: MeshData,
  format: ExportFormat,
  preset: DestinationPreset,
): ExportArtifact[] {
  const base = sanitizeFileName(mesh.name || 'atlas-asset');
  const presetMeta = EXPORT_PRESETS.find((item) => item.id === preset);

  switch (format) {
    case 'glb':
      return [{
        fileName: `${base}.glb`,
        mimeType: 'model/gltf-binary',
        encoding: 'binary',
        data: exportGlb(mesh),
        format,
      }];
    case 'gltf':
      return [{
        fileName: `${base}.gltf`,
        mimeType: 'model/gltf+json',
        encoding: 'utf8',
        data: exportGltfJson(mesh),
        format,
      }];
    case 'obj':
      return [
        {
          fileName: `${base}.obj`,
          mimeType: 'text/plain',
          encoding: 'utf8',
          data: exportObj(mesh),
          format,
        },
        {
          fileName: `${base}.mtl`,
          mimeType: 'text/plain',
          encoding: 'utf8',
          data: exportMtl(mesh),
          format,
        },
      ];
    case 'stl':
      return [{
        fileName: `${base}.stl`,
        mimeType: 'model/stl',
        encoding: 'binary',
        data: exportStlBinary(mesh),
        format,
      }];
    case 'ply':
      return [{
        fileName: `${base}.ply`,
        mimeType: 'text/plain',
        encoding: 'utf8',
        data: exportPly(mesh),
        format,
      }];
    case 'usd':
      return [{
        fileName: `${base}.usda`,
        mimeType: 'model/vnd.usda',
        encoding: 'utf8',
        data: exportUsda(mesh),
        format,
      }];
    case 'usdz':
      return [{
        fileName: `${base}.usdz`,
        mimeType: 'model/vnd.usdz+zip',
        encoding: 'binary',
        data: exportUsdz(mesh),
        format,
      }];
    default:
      throw new Error(
        `Unsupported export format: ${format}. Destination: ${presetMeta?.name ?? preset}.`,
      );
  }
}

function sanitizeFileName(value: string): string {
  return value.trim().replace(/[^\w.-]+/g, '_').replace(/^_+|_+$/g, '') || 'atlas-asset';
}
