import type { AppStatusSnapshot, SubscriptionTier } from './types';
import { product } from '../theme/tokens';

export function getAppStatus(): AppStatusSnapshot {
  return {
    product: product.name,
    version: product.version,
    phase: product.phase,
    verified: [
      'Design system tokens',
      'Tab navigation shell',
      'Capture quality assessment logic',
      'Pixel-derived blur / exposure metrics + histogram similarity advisory',
      'Device capability detection (honest)',
      'Mesh validation / normals / decimation',
      'GLB / OBJ / STL / PLY / USDA / USDZ exporters',
      'Destination export presets (transfer-honest)',
      'Export package manifests + README sidecars',
      'Local asset library persistence schema',
      'Library collections / tags / version snapshots',
      'Local preview reconstruction job queue',
    ],
    implemented: [
      'Guided scan capture UI',
      'Interactive editor tool actions',
      'Asset library search / favorites / collections / tags / versions',
      'Web 3D viewport (Three.js)',
      'Export package generation',
      'Browser download + native share sheet transfer',
      'EAS device install documentation',
    ],
    fixtures: [
      'Local preview reconstruction geometry (procedural icosphere — not SfM/MVS)',
      'Browser camera frames may be development fixtures when native camera unavailable',
    ],
    planned: [
      'Licensed cloud photogrammetry engine (approval required before paid infra)',
      'ARKit / LiDAR native module',
      'ARCore Depth API native module',
      'FBX via licensed toolchain only',
      'USDZ embedded texture maps',
      'Blender add-on / UE plugin',
      'Accounts, IAP subscriptions, cloud storage',
    ],
    blockers: [
      'Owner smartphone-only workflow: native iOS/Android verification requires EAS cloud builds + physical devices',
      'Commercial photogrammetry engine license not yet selected/approved',
      'No paid cloud reconstruction without explicit owner approval',
    ],
  };
}

export const SUBSCRIPTION_TIERS: SubscriptionTier[] = [
  {
    id: 'free',
    name: 'Free',
    monthlyReconstructionAllowance: 5,
    maxTextureResolution: 1024,
    cloudStorageMb: 512,
    advancedOptimization: false,
    expandedFormats: false,
    state: 'planned',
  },
  {
    id: 'pro',
    name: 'Pro',
    monthlyReconstructionAllowance: 50,
    maxTextureResolution: 4096,
    cloudStorageMb: 10240,
    advancedOptimization: true,
    expandedFormats: true,
    state: 'planned',
  },
  {
    id: 'studio',
    name: 'Studio',
    monthlyReconstructionAllowance: 250,
    maxTextureResolution: 4096,
    cloudStorageMb: 102400,
    advancedOptimization: true,
    expandedFormats: true,
    state: 'planned',
  },
];
