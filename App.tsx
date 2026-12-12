import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { detectDeviceCapabilities } from './src/domain/capabilities';
import type {
  AssetRecord,
  CaptureFrame,
  CaptureSession,
  DeviceCapabilities,
  ReconstructionJob,
  UserPreferences,
} from './src/domain/types';
import { estimateCoverage } from './src/capture/quality';
import { createIcosphereMesh } from './src/geometry/primitives';
import { estimateMeshBytes, polygonCount, vertexCount } from './src/geometry/mesh';
import {
  createCollection,
  deleteCollection,
  setAssetTags,
  toggleAssetInCollection,
} from './src/library/collections';
import {
  emptyLibrary,
  loadLibrary,
  removeAsset,
  saveLibrary,
  upsertAsset,
  type LibraryState,
} from './src/library/store';
import { restoreAssetVersion, snapshotAssetVersion } from './src/library/versions';
import { canCancel, cancelJob } from './src/reconstruction/jobs';
import { runLocalPreviewReconstruction } from './src/reconstruction/localReconstructor';
import { ThemeProvider, useTheme } from './src/theme/ThemeProvider';
import { product } from './src/theme/tokens';
import { TABS, type TabId } from './src/navigation/tabs';
import { LibraryScreen } from './src/screens/LibraryScreen';
import { ScanScreen } from './src/screens/ScanScreen';
import { EditorScreen } from './src/screens/EditorScreen';
import { ExportScreen } from './src/screens/ExportScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';

function createSession(): CaptureSession {
  const now = Date.now();
  return {
    id: `session-${now.toString(36)}`,
    name: 'Untitled Object',
    pathway: 'camera_photogrammetry',
    frames: [],
    coveragePercent: 0,
    createdAt: now,
    updatedAt: now,
    targetOverlap: 0.6,
    notes: '',
  };
}

export default function App() {
  const [bootstrapped, setBootstrapped] = useState(false);
  const [library, setLibrary] = useState<LibraryState>(emptyLibrary());
  const [loadError, setLoadError] = useState<string | null>(null);
  const [persistBlocked, setPersistBlocked] = useState(false);
  const [capabilities] = useState<DeviceCapabilities>(() => detectDeviceCapabilities());

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const loaded = await loadLibrary();
        if (!alive) return;
        if (loaded.ok) {
          setLibrary(loaded.state);
          setPersistBlocked(false);
          setLoadError(null);
        } else {
          // Never overwrite a stored document we could not parse.
          setPersistBlocked(true);
          setLoadError(loaded.error);
          setLibrary(emptyLibrary());
        }
      } catch (error) {
        if (!alive) return;
        // AsyncStorage transport failures should not hang bootstrap forever.
        setPersistBlocked(true);
        setLoadError(error instanceof Error ? error.message : String(error));
        setLibrary(emptyLibrary());
      } finally {
        if (alive) setBootstrapped(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!bootstrapped || persistBlocked) return;
    saveLibrary(library).catch(() => undefined);
  }, [library, bootstrapped, persistBlocked]);

  if (!bootstrapped) {
    return (
      <SafeAreaView style={styles.boot}>
        <ActivityIndicator color="#3D9CF0" />
        <Text style={styles.bootText}>Loading ATLAS Studio…</Text>
      </SafeAreaView>
    );
  }

  return (
    <ThemeProvider appearance={library.preferences.appearance}>
      <AppShell
        library={library}
        setLibrary={setLibrary}
        capabilities={capabilities}
        loadError={loadError}
      />
    </ThemeProvider>
  );
}

function AppShell({
  library,
  setLibrary,
  capabilities,
  loadError,
}: {
  library: LibraryState;
  setLibrary: React.Dispatch<React.SetStateAction<LibraryState>>;
  capabilities: DeviceCapabilities;
  loadError: string | null;
}) {
  const { colors, resolved } = useTheme();
  const { width } = useWindowDimensions();
  const compact = width < 820;
  const [tab, setTab] = useState<TabId>('library');
  const [selectedId, setSelectedId] = useState<string | undefined>(library.assets[0]?.id);
  const [session, setSession] = useState<CaptureSession>(() => createSession());
  const [job, setJob] = useState<ReconstructionJob | null>(null);
  const cancelRequested = useRef(false);

  const selected = useMemo(
    () => library.assets.find((asset) => asset.id === selectedId) ?? null,
    [library.assets, selectedId],
  );

  const updatePreferences = useCallback((preferences: UserPreferences) => {
    setLibrary((prev) => ({ ...prev, preferences }));
  }, [setLibrary]);

  const selectAsset = useCallback((asset: AssetRecord) => {
    setSelectedId(asset.id);
    setTab('editor');
  }, []);

  const persistAsset = useCallback((asset: AssetRecord) => {
    setLibrary((prev) => upsertAsset(prev, asset));
    setSelectedId(asset.id);
  }, [setLibrary]);

  const addSample = useCallback(() => {
    const mesh = createIcosphereMesh('Sample Scan', 0.45, 2, Date.now() % 10000);
    mesh.source = 'development_fixture';
    mesh.sourceNote = 'Sample mesh for editor/export verification. Not a real scan.';
    const now = Date.now();
    const asset: AssetRecord = {
      id: `asset-sample-${now.toString(36)}`,
      name: 'Sample Scan',
      createdAt: now,
      updatedAt: now,
      category: 'Samples',
      tags: ['sample', 'fixture'],
      favorite: false,
      collectionIds: [],
      polygonCount: polygonCount(mesh),
      vertexCount: vertexCount(mesh),
      textureResolution: mesh.material.textureResolution,
      fileSizeBytes: estimateMeshBytes(mesh),
      thumbnailColor: mesh.material.baseColorHex,
      mesh,
      exportHistory: [],
      version: 1,
      versions: [],
      license: 'owner_private',
      notes: 'Development sample asset',
    };
    persistAsset(asset);
  }, [persistAsset]);

  const startReconstructionSafe = useCallback(async () => {
    cancelRequested.current = false;
    for await (const step of runLocalPreviewReconstruction(
      session,
      (next) => {
        setJob(next);
      },
      { isCancelled: () => cancelRequested.current },
    )) {
      setJob(step.job);
      if (step.job.status === 'cancelled') return;
      if (step.asset) {
        persistAsset(step.asset);
        setTab('editor');
      }
    }
  }, [session, persistAsset]);

  const content = (
    <>
      {loadError ? (
        <Text style={{ color: colors.danger, marginBottom: 8 }}>
          Library restore blocked — stored document preserved, writes disabled. {loadError}
        </Text>
      ) : null}
      {tab === 'library' ? (
        <LibraryScreen
          assets={library.assets}
          collections={library.collections}
          selectedId={selectedId}
          onSelect={selectAsset}
          onToggleFavorite={(assetId) => {
            setLibrary((prev) => ({
              ...prev,
              assets: prev.assets.map((asset) =>
                asset.id === assetId ? { ...asset, favorite: !asset.favorite, updatedAt: Date.now() } : asset,
              ),
            }));
          }}
          onDelete={(assetId) => {
            setLibrary((prev) => removeAsset(prev, assetId));
            if (selectedId === assetId) setSelectedId(undefined);
          }}
          onCreateSample={addSample}
          onCreateCollection={(name) => {
            setLibrary((prev) => ({
              ...prev,
              collections: [createCollection(name), ...prev.collections],
            }));
          }}
          onDeleteCollection={(collectionId) => {
            setLibrary((prev) => deleteCollection(prev, collectionId));
          }}
          onToggleCollectionMembership={(assetId, collectionId) => {
            setLibrary((prev) => ({
              ...prev,
              assets: prev.assets.map((asset) =>
                asset.id === assetId ? toggleAssetInCollection(asset, collectionId) : asset,
              ),
            }));
          }}
          onSetTags={(assetId, tagsCsv) => {
            const tags = tagsCsv.split(',').map((tag) => tag.trim()).filter(Boolean);
            setLibrary((prev) => ({
              ...prev,
              assets: prev.assets.map((asset) =>
                asset.id === assetId ? setAssetTags(asset, tags) : asset,
              ),
            }));
          }}
          onSnapshotVersion={(assetId) => {
            setLibrary((prev) => ({
              ...prev,
              assets: prev.assets.map((asset) =>
                asset.id === assetId ? snapshotAssetVersion(asset) : asset,
              ),
            }));
          }}
          onRestoreVersion={(assetId, version) => {
            setLibrary((prev) => ({
              ...prev,
              assets: prev.assets.map((asset) => {
                if (asset.id !== assetId) return asset;
                try {
                  return restoreAssetVersion(asset, version);
                } catch {
                  return asset;
                }
              }),
            }));
          }}
        />
      ) : null}
      {tab === 'scan' ? (
        <ScanScreen
          capabilities={capabilities}
          session={session}
          job={job}
          onRename={(name) => setSession((prev) => ({ ...prev, name, updatedAt: Date.now() }))}
          onAddFrame={(frame: CaptureFrame) => {
            setSession((prev) => {
              const frames = [...prev.frames, frame];
              return {
                ...prev,
                frames,
                coveragePercent: estimateCoverage(frames.filter((item) => item.quality.accepted).length),
                updatedAt: Date.now(),
                pathway: capabilities.cameraPathway,
              };
            });
          }}
          onClearFrames={() => setSession((prev) => ({ ...prev, frames: [], coveragePercent: 0, updatedAt: Date.now() }))}
          onStartReconstruction={startReconstructionSafe}
          onCancelJob={() => {
            cancelRequested.current = true;
            setJob((prev) => {
              if (!prev || !canCancel(prev.status)) return prev;
              try {
                return cancelJob(prev);
              } catch {
                return prev;
              }
            });
          }}
        />
      ) : null}
      {tab === 'editor' ? (
        <EditorScreen
          asset={selected}
          gridVisible={library.preferences.gridVisible}
          axisVisible={library.preferences.axisVisible}
          onUpdateAsset={persistAsset}
        />
      ) : null}
      {tab === 'export' ? (
        <ExportScreen asset={selected} onExported={persistAsset} />
      ) : null}
      {tab === 'settings' ? (
        <SettingsScreen
          preferences={library.preferences}
          capabilities={capabilities}
          onChangePreferences={updatePreferences}
        />
      ) : null}
    </>
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <StatusBar barStyle={resolved === 'dark' ? 'light-content' : 'dark-content'} />
      <View style={[styles.header, { borderBottomColor: colors.line, backgroundColor: colors.bgElevated }]}>
        <View>
          <Text style={[styles.brand, { color: colors.text }]}>{product.name}</Text>
          <Text style={{ color: colors.textMuted, fontSize: 12 }}>{product.tagline}</Text>
        </View>
        <Text style={{ color: colors.textDim, fontSize: 11 }}>{product.version}</Text>
      </View>

      <View style={[styles.body, compact ? styles.bodyCompact : styles.bodyWide]}>
        <View style={[styles.nav, compact ? styles.navCompact : styles.navWide, { borderColor: colors.line, backgroundColor: colors.panel }]}>
          {TABS.map((item) => {
            const active = tab === item.id;
            return (
              <Pressable
                key={item.id}
                onPress={() => setTab(item.id)}
                style={[
                  styles.navItem,
                  {
                    backgroundColor: active ? colors.accentSoft : 'transparent',
                    borderColor: active ? colors.accent : 'transparent',
                  },
                ]}
              >
                <Text style={{ color: active ? colors.accent : colors.textMuted, fontWeight: '700', fontSize: 13 }}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <ScrollView style={styles.content} contentContainerStyle={{ padding: 16, flexGrow: 1 }}>
          {content}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  boot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    backgroundColor: '#0B0E12',
  },
  bootText: { color: '#9AA6B2' },
  safe: { flex: 1 },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  brand: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  body: { flex: 1 },
  bodyWide: { flexDirection: 'row' },
  bodyCompact: { flexDirection: 'column' },
  nav: { gap: 6 },
  navWide: {
    width: 168,
    borderRightWidth: StyleSheet.hairlineWidth,
    padding: 10,
  },
  navCompact: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderBottomWidth: StyleSheet.hairlineWidth,
    padding: 8,
  },
  navItem: {
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  content: { flex: 1 },
});
