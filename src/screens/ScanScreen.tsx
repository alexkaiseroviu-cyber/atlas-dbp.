import React, { useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import type {
  CaptureFrame,
  CaptureSession,
  DeviceCapabilities,
  ReconstructionJob,
} from '../domain/types';
import { describePathway } from '../domain/capabilities';
import { assessFrameQuality, nextCaptureGuidance } from '../capture/quality';
import {
  analyzeJpegBase64,
  histogramFromMetrics,
  type LuminanceHistogram,
} from '../capture/pixelMetrics';
import { useTheme } from '../theme/ThemeProvider';
import { Banner, Button, Chip, Metric, Muted, Panel, SectionTitle } from '../components/ui';

type Props = {
  capabilities: DeviceCapabilities;
  session: CaptureSession;
  job: ReconstructionJob | null;
  onRename: (name: string) => void;
  onAddFrame: (frame: CaptureFrame) => void;
  onClearFrames: () => void;
  onStartReconstruction: () => void;
  onCancelJob: () => void;
};

export function ScanScreen({
  capabilities,
  session,
  job,
  onRename,
  onAddFrame,
  onClearFrames,
  onStartReconstruction,
  onCancelJob,
}: Props) {
  const { colors } = useTheme();
  const cameraRef = useRef<CameraView>(null);
  const previousHistogramRef = useRef<LuminanceHistogram | null>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [busy, setBusy] = useState(false);
  const [captureError, setCaptureError] = useState<string | null>(null);
  const [metricsMode, setMetricsMode] = useState<'pixels' | 'provisional' | 'fixture'>('provisional');
  const guidance = useMemo(
    () => nextCaptureGuidance(session.frames.length, session.coveragePercent),
    [session.frames.length, session.coveragePercent],
  );
  const acceptedCount = session.frames.filter((frame) => frame.quality.accepted).length;

  async function captureReal() {
    if (!permission?.granted) {
      await requestPermission();
      return;
    }
    setBusy(true);
    setCaptureError(null);
    try {
      const photo = await cameraRef.current?.takePictureAsync({
        quality: 0.7,
        skipProcessing: false,
        base64: true,
      });
      if (!photo?.uri) throw new Error('Camera returned no image.');
      const width = photo.width || 1280;
      const height = photo.height || 720;

      let quality;
      if (photo.base64) {
        try {
          const metrics = analyzeJpegBase64(photo.base64, previousHistogramRef.current);
          previousHistogramRef.current = histogramFromMetrics(metrics);
          setMetricsMode('pixels');
          quality = assessFrameQuality({
            width,
            height,
            sharpness: metrics.sharpness,
            meanLuminance: metrics.meanLuminance,
            histogramSimilarity: metrics.histogramSimilarity,
            metricsFromPixels: true,
          });
        } catch (analysisError) {
          previousHistogramRef.current = null;
          setMetricsMode('provisional');
          quality = assessFrameQuality({
            width,
            height,
            metricsFromPixels: false,
          });
          quality = {
            ...quality,
            issues: [
              ...quality.issues,
              `Pixel analysis failed (${analysisError instanceof Error ? analysisError.message : 'unknown'}) — resolution gate only.`,
            ],
          };
        }
      } else {
        previousHistogramRef.current = null;
        setMetricsMode('provisional');
        quality = assessFrameQuality({
          width,
          height,
          metricsFromPixels: false,
        });
      }

      onAddFrame({
        id: `frame-${Date.now().toString(36)}`,
        uri: photo.uri,
        width,
        height,
        createdAt: Date.now(),
        quality,
        state: 'implemented',
      });
    } catch (error) {
      setCaptureError(error instanceof Error ? error.message : 'Capture failed');
    } finally {
      setBusy(false);
    }
  }

  function addFixtureFrame(accepted = true) {
    const quality = assessFrameQuality({
      width: accepted ? 1600 : 320,
      height: accepted ? 1200 : 240,
      sharpness: accepted ? 0.78 : 0.15,
      meanLuminance: accepted ? 0.5 : 0.05,
      histogramSimilarity: accepted ? 0.62 : 0.2,
      metricsFromPixels: true,
    });
    // Fixtures do not update the live histogram chain used by real captures.
    setMetricsMode('fixture');
    onAddFrame({
      id: `fixture-${Date.now().toString(36)}`,
      uri: `fixture://guided-${session.frames.length + 1}`,
      width: accepted ? 1600 : 320,
      height: accepted ? 1200 : 240,
      createdAt: Date.now(),
      quality,
      state: 'development_fixture',
    });
  }

  function clearFrames() {
    previousHistogramRef.current = null;
    setMetricsMode('provisional');
    onClearFrames();
  }

  const cameraReady = !!permission?.granted;

  return (
    <View style={styles.root}>
      <Panel>
        <SectionTitle>Guided capture</SectionTitle>
        <Muted>{describePathway(capabilities.cameraPathway)}</Muted>
        <TextInput
          value={session.name}
          onChangeText={onRename}
          placeholder="Object name"
          placeholderTextColor={colors.textDim}
          style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.bgElevated }]}
        />
        <View style={styles.metrics}>
          <Metric label="Frames" value={String(session.frames.length)} />
          <Metric label="Accepted" value={String(acceptedCount)} />
          <Metric label="Coverage" value={`${session.coveragePercent}%`} />
        </View>
        <Muted>
          Quality gate:{' '}
          {metricsMode === 'pixels'
            ? 'pixel-derived blur / exposure + histogram similarity (advisory)'
            : metricsMode === 'fixture'
              ? 'fixture/simulated metrics (not from camera pixels)'
              : 'resolution provisional (awaiting pixel sample)'}
        </Muted>
        <Text style={{ color: colors.accent, fontSize: 13, fontWeight: '600' }}>{guidance}</Text>
      </Panel>

      <Banner
        tone="warning"
        title="Verification lanes"
        body="Browser UI preview ≠ native LiDAR/ARKit/ARCore. Camera-only scanning is the supported pathway until depth modules are linked and device-verified."
      />

      <View style={[styles.cameraWrap, { borderColor: colors.line, backgroundColor: colors.bgElevated }]}>
        {cameraReady ? (
          <CameraView ref={cameraRef} style={styles.camera} facing="back" />
        ) : (
          <View style={styles.cameraFallback}>
            <Text style={{ color: colors.text, fontWeight: '700' }}>Camera permission required</Text>
            <Muted>Grant camera access for live capture, or use labeled fixture frames to continue the workflow in preview.</Muted>
            <Button label="Request camera permission" onPress={() => requestPermission()} />
          </View>
        )}
        <View style={styles.coverageBar}>
          <View style={[styles.coverageFill, { width: `${session.coveragePercent}%`, backgroundColor: colors.accent }]} />
        </View>
      </View>

      {captureError ? (
        <Banner tone="danger" title="Capture failed" body={captureError} />
      ) : null}

      <View style={styles.row}>
        <Button label={busy ? 'Capturing…' : 'Capture frame'} onPress={captureReal} disabled={busy || !cameraReady} />
        <Button label="Add fixture frame" variant="secondary" onPress={() => addFixtureFrame(true)} />
        <Button label="Add reject fixture" variant="secondary" onPress={() => addFixtureFrame(false)} />
        <Button label="Clear frames" variant="danger" onPress={clearFrames} />
      </View>

      <Panel>
        <SectionTitle>Recent frames</SectionTitle>
        {session.frames.slice(-5).reverse().map((frame) => (
          <View key={frame.id} style={[styles.frameRow, { borderColor: colors.line }]}>
            <Chip label={frame.quality.accepted ? 'Accepted' : 'Rejected'} active={frame.quality.accepted} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontSize: 12 }}>
                {frame.width}×{frame.height} · blur {frame.quality.blurScore} · exposure {frame.quality.exposureScore}
              </Text>
              <Text style={{ color: colors.textDim, fontSize: 11 }}>
                {frame.state === 'development_fixture' ? 'Development fixture' : 'Captured'} · hist-sim{' '}
                {frame.quality.overlapHint === null ? 'n/a' : frame.quality.overlapHint}
              </Text>
              {frame.quality.issues.map((issue) => (
                <Text key={issue} style={{ color: colors.warning, fontSize: 11 }}>{issue}</Text>
              ))}
            </View>
          </View>
        ))}
        {session.frames.length === 0 ? <Muted>No frames yet.</Muted> : null}
      </Panel>

      <Panel>
        <SectionTitle>Reconstruction</SectionTitle>
        <Muted>
          Local preview pipeline generates a real exportable mesh. It is explicitly not commercial photogrammetry.
          Cloud SfM/MVS requires engine license evaluation and owner approval before paid infra.
        </Muted>
        {job ? (
          <>
            <Text style={{ color: colors.text, fontWeight: '600' }}>
              {job.status.toUpperCase()} · {job.progress}%
            </Text>
            <Text style={{ color: colors.textMuted }}>{job.message}</Text>
            {job.error ? <Text style={{ color: colors.danger }}>{job.error}</Text> : null}
            {job.status !== 'completed' && job.status !== 'failed' && job.status !== 'cancelled' ? (
              <Button label="Cancel job" variant="danger" onPress={onCancelJob} />
            ) : null}
          </>
        ) : (
          <Button
            label="Start local preview reconstruction"
            onPress={onStartReconstruction}
            disabled={acceptedCount < 3}
          />
        )}
        {acceptedCount < 3 ? (
          <Muted>Need at least 3 accepted frames. Coverage hint target uses ~24 frames for 100%.</Muted>
        ) : null}
      </Panel>

      <Panel>
        <SectionTitle>Device capabilities</SectionTitle>
        {capabilities.notes.map((note) => (
          <Text key={note} style={{ color: colors.textMuted, fontSize: 12, lineHeight: 17 }}>• {note}</Text>
        ))}
        <View style={styles.row}>
          <Chip label={`Camera ${capabilities.hasCamera ? 'yes' : 'no'}`} active={capabilities.hasCamera} />
          <Chip label={`LiDAR ${capabilities.hasLidar ? 'yes' : 'no'}`} active={capabilities.hasLidar} />
          <Chip label={`ARKit ${capabilities.hasArkit ? 'yes' : 'no'}`} active={capabilities.hasArkit} />
          <Chip label={`ARCore ${capabilities.hasArcore ? 'yes' : 'no'}`} active={capabilities.hasArcore} />
        </View>
      </Panel>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 12, paddingBottom: 28 },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  metrics: { flexDirection: 'row', gap: 16 },
  cameraWrap: {
    height: 280,
    borderWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  camera: { flex: 1 },
  cameraFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    padding: 16,
  },
  coverageBar: {
    height: 4,
    backgroundColor: '#00000055',
  },
  coverageFill: {
    height: 4,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  frameRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
  },
});
