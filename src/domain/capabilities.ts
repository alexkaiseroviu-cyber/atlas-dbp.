import { Platform } from 'react-native';
import type { CapturePathway, DeviceCapabilities } from './types';

/**
 * Detects available capture pathways.
 * LiDAR / ARKit / ARCore require native modules and physical hardware —
 * browser previews never claim those capabilities.
 */
export function detectDeviceCapabilities(now = Date.now()): DeviceCapabilities {
  const notes: string[] = [];
  let platform: DeviceCapabilities['platform'] = 'unknown';

  if (Platform.OS === 'ios') platform = 'ios';
  else if (Platform.OS === 'android') platform = 'android';
  else if (Platform.OS === 'web') platform = 'web';

  const hasCamera = platform === 'ios' || platform === 'android' || platform === 'web';

  // Native depth bridges are not wired in this milestone. Do not advertise them.
  const hasLidar = false;
  const hasArkit = false;
  const hasArcore = false;
  const hasDepthApi = false;
  const supportsNativeScan = false;

  let cameraPathway: CapturePathway = 'camera_photogrammetry';
  if (platform === 'web') {
    notes.push('Browser preview: camera may be available via getUserMedia, but LiDAR/ARKit/ARCore are unavailable.');
    notes.push('Native depth scanning requires a development build on a physical device.');
  } else if (platform === 'ios') {
    notes.push('iOS camera photogrammetry pathway is supported. ARKit/LiDAR module is planned and not yet linked.');
    cameraPathway = 'camera_photogrammetry';
  } else if (platform === 'android') {
    notes.push('Android camera photogrammetry pathway is supported. ARCore Depth API module is planned and not yet linked.');
    cameraPathway = 'camera_photogrammetry';
  }

  if (!supportsNativeScan) {
    notes.push('Depth/LiDAR hardware is optional. Camera-only scanning remains the default pathway.');
  }

  return {
    platform,
    hasCamera,
    hasLidar,
    hasArkit,
    hasArcore,
    hasDepthApi,
    supportsNativeScan,
    cameraPathway,
    notes,
    detectedAt: now,
  };
}

export function describePathway(pathway: CapturePathway): string {
  switch (pathway) {
    case 'camera_photogrammetry':
      return 'Camera capture for preview reconstruction (overlapping stills; SfM/MVS not active yet)';
    case 'lidar_depth':
      return 'LiDAR / ARKit depth (hardware required)';
    case 'arcore_depth':
      return 'ARCore Depth API (hardware required)';
    case 'import':
      return 'Import existing 3D asset';
    default:
      return pathway;
  }
}
