/** Core domain types for ATLAS Studio — 3D scanning & asset production. */

export type AppearanceMode = 'system' | 'dark' | 'light';

export type CapturePathway = 'camera_photogrammetry' | 'lidar_depth' | 'arcore_depth' | 'import';

export type ReconstructionStatus =
  | 'queued'
  | 'preprocessing'
  | 'reconstructing'
  | 'texturing'
  | 'optimizing'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type MeshShadingMode = 'solid' | 'wireframe' | 'material' | 'texture';

export type CameraProjection = 'perspective' | 'orthographic';

export type OrthoView = 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom' | 'free';

export type ExportFormat = 'glb' | 'gltf' | 'obj' | 'stl' | 'ply' | 'usdz' | 'usd';

export type DestinationPreset =
  | 'generic'
  | 'blender'
  | 'unreal'
  | 'unity'
  | 'godot'
  | 'autodesk';

export type VerificationLane =
  | 'browser_ui'
  | 'native_ios'
  | 'native_android'
  | 'backend_reconstruction'
  | 'production_build';

/** Explicit honesty marker for unfinished pathways. */
export type ImplementationState = 'verified' | 'implemented' | 'development_fixture' | 'planned';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface BoundingBox {
  min: Vec3;
  max: Vec3;
  size: Vec3;
  center: Vec3;
}

export interface MeshData {
  id: string;
  name: string;
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  indices: Uint32Array;
  /** Meters. */
  unitScale: number;
  material: MaterialDefinition;
  source: ImplementationState;
  sourceNote: string;
}

export interface MaterialDefinition {
  name: string;
  baseColor: [number, number, number, number];
  metallic: number;
  roughness: number;
  textureResolution: 512 | 1024 | 2048 | 4096;
  hasBaseColorMap: boolean;
  hasNormalMap: boolean;
  hasOcclusionMap: boolean;
  /** Optional solid atlas placeholder until photo bake lands. */
  baseColorHex: string;
}

export interface CaptureFrameQuality {
  blurScore: number;
  exposureScore: number;
  sharpnessOk: boolean;
  exposureOk: boolean;
  /**
   * Histogram similarity vs previous frame when measured; null when no comparison exists
   * (e.g. first live frame). Not spatial photogrammetry overlap.
   */
  overlapHint: number | null;
  accepted: boolean;
  issues: string[];
}

export interface CaptureFrame {
  id: string;
  uri: string;
  width: number;
  height: number;
  createdAt: number;
  quality: CaptureFrameQuality;
  /** Browser / simulator captures are fixtures until native camera is verified. */
  state: ImplementationState;
}

export interface CaptureSession {
  id: string;
  name: string;
  pathway: CapturePathway;
  frames: CaptureFrame[];
  coveragePercent: number;
  createdAt: number;
  updatedAt: number;
  targetOverlap: number;
  notes: string;
}

export interface ReconstructionJob {
  id: string;
  sessionId: string;
  assetId?: string;
  status: ReconstructionStatus;
  progress: number;
  message: string;
  createdAt: number;
  updatedAt: number;
  error?: string;
  /** True when using local preview reconstructor rather than licensed photogrammetry. */
  isPreviewPipeline: boolean;
}

export interface AssetVersionSnapshot {
  version: number;
  createdAt: number;
  note: string;
  polygonCount: number;
  vertexCount: number;
  textureResolution: number;
  fileSizeBytes: number;
  thumbnailColor: string;
  /** Full mesh snapshot so restore is real, not cosmetic. */
  mesh: MeshData;
}

export interface AssetRecord {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  category: string;
  tags: string[];
  favorite: boolean;
  collectionIds: string[];
  polygonCount: number;
  vertexCount: number;
  textureResolution: number;
  fileSizeBytes: number;
  thumbnailColor: string;
  mesh: MeshData;
  captureSessionId?: string;
  reconstructionJobId?: string;
  exportHistory: ExportHistoryEntry[];
  /** Current revision number (increments on snapshot). */
  version: number;
  /** Prior revisions, newest first, capped by library helpers. */
  versions: AssetVersionSnapshot[];
  license: 'owner_private';
  notes: string;
}

export interface ExportHistoryEntry {
  id: string;
  format: ExportFormat;
  preset: DestinationPreset;
  createdAt: number;
  byteLength: number;
  fileName: string;
}

export interface CollectionRecord {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  description: string;
}

export interface UserPreferences {
  appearance: AppearanceMode;
  gridVisible: boolean;
  axisVisible: boolean;
  defaultShading: MeshShadingMode;
  defaultProjection: CameraProjection;
  reducedMotion: boolean;
  measurementUnits: 'meters' | 'centimeters' | 'millimeters' | 'inches';
  onboardingComplete: boolean;
}

export interface DeviceCapabilities {
  platform: 'ios' | 'android' | 'web' | 'unknown';
  hasCamera: boolean;
  hasLidar: boolean;
  hasArkit: boolean;
  hasArcore: boolean;
  hasDepthApi: boolean;
  supportsNativeScan: boolean;
  cameraPathway: CapturePathway;
  notes: string[];
  detectedAt: number;
}

export interface SubscriptionTier {
  id: 'free' | 'pro' | 'studio';
  name: string;
  monthlyReconstructionAllowance: number;
  maxTextureResolution: number;
  cloudStorageMb: number;
  advancedOptimization: boolean;
  expandedFormats: boolean;
  state: ImplementationState;
}

export interface AppStatusSnapshot {
  product: string;
  version: string;
  phase: string;
  verified: string[];
  implemented: string[];
  fixtures: string[];
  planned: string[];
  blockers: string[];
}
