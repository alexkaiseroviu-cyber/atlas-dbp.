import type { DestinationPreset, ExportFormat, MeshData } from '../domain/types';
import { polygonCount, vertexCount } from '../geometry/mesh';

export interface PackageManifest {
  generator: string;
  product: string;
  createdAt: string;
  assetName: string;
  format: ExportFormat;
  preset: DestinationPreset;
  scale: string;
  units: string;
  triangleCount: number;
  vertexCount: number;
  hasUvs: boolean;
  hasNormals: boolean;
  material: {
    name: string;
    baseColor: number[];
    metallic: number;
    roughness: number;
  };
  transferHonesty: string;
  importHints: string[];
  files: string[];
}

export function buildPackageManifest(input: {
  mesh: MeshData;
  format: ExportFormat;
  preset: DestinationPreset;
  fileNames: string[];
  scaleHint?: string;
  importHints?: string[];
  now?: number;
}): PackageManifest {
  const now = input.now ?? Date.now();
  return {
    generator: 'ATLAS Studio',
    product: 'ATLAS Studio',
    createdAt: new Date(now).toISOString(),
    assetName: input.mesh.name,
    format: input.format,
    preset: input.preset,
    scale: input.scaleHint ?? '1 unit = 1 meter',
    units: 'meters',
    triangleCount: polygonCount(input.mesh),
    vertexCount: vertexCount(input.mesh),
    hasUvs: input.mesh.uvs.length === (input.mesh.positions.length / 3) * 2,
    hasNormals: input.mesh.normals.length === input.mesh.positions.length,
    material: {
      name: input.mesh.material.name,
      baseColor: [...input.mesh.material.baseColor],
      metallic: input.mesh.material.metallic,
      roughness: input.mesh.material.roughness,
    },
    transferHonesty:
      'Package transferred via share/download only. Not injected into desktop DCC apps.',
    importHints: input.importHints ?? [],
    files: input.fileNames,
  };
}

export function buildPackageReadme(manifest: PackageManifest): string {
  return `# ATLAS Studio export package

Asset: ${manifest.assetName}
Format: ${manifest.format}
Preset: ${manifest.preset}
Created: ${manifest.createdAt}
Scale: ${manifest.scale}
Triangles: ${manifest.triangleCount}
Vertices: ${manifest.vertexCount}

## Transfer honesty

${manifest.transferHonesty}

## Import hints

${manifest.importHints.map((line) => `- ${line}`).join('\n')}

## Files

${manifest.files.map((file) => `- ${file}`).join('\n')}

## Material factors

- name: ${manifest.material.name}
- baseColor: ${manifest.material.baseColor.join(', ')}
- metallic: ${manifest.material.metallic}
- roughness: ${manifest.material.roughness}
`;
}
