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
      'Device capability detection (honest)',
      'Mesh validation / normals / decimation',
      'GLB / OBJ / STL / PLY exporters',
      'Destination export presets (transfer-honest)',
      'Local asset library persistence schema',
      'Local preview reconstruction job queue',
    ],
    implemented: [
      'Guided scan capture UI',
      'Interactive editor tool actions',
      'Asset library search / favorites / metadata',
      'Web 3D viewport (Three.js)',
      'Export package generation',
    ],
    fixtures: [
      'Local preview reconstruction geometry (procedural icosphere — not SfM/MVS)',
      'Browser camera frames may be development fixtures when native camera unavailable',
    ],
    planned: [
      'Licensed cloud photogrammetry engine (approval required before paid infra)',
      'ARKit / LiDAR native module',
      'ARCore Depth API native module',
      'USD / USDZ export',
      'FBX via licensed toolchain only',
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
