import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type {
  AssetRecord,
  CameraProjection,
  MeshShadingMode,
  OrthoView,
} from '../domain/types';
import { MeshViewport } from '../components/MeshViewport';
import { Banner, Button, Chip, Metric, Muted, Panel, SectionTitle } from '../components/ui';
import { computeBoundingBox, meshStats } from '../geometry/mesh';
import { recalculateNormals, flipNormals } from '../geometry/normals';
import { decimateMesh } from '../geometry/decimate';
import { validateMesh, detectDuplicateVertices } from '../geometry/validate';
import { centerMeshAtOrigin, scaleMesh } from '../geometry/mesh';
import { useTheme } from '../theme/ThemeProvider';

type Props = {
  asset: AssetRecord | null;
  gridVisible: boolean;
  axisVisible: boolean;
  onUpdateAsset: (asset: AssetRecord) => void;
};

export function EditorScreen({ asset, gridVisible, axisVisible, onUpdateAsset }: Props) {
  const { colors } = useTheme();
  const [shading, setShading] = useState<MeshShadingMode>('material');
  const [projection, setProjection] = useState<CameraProjection>('perspective');
  const [orthoView, setOrthoView] = useState<OrthoView>('free');
  const [message, setMessage] = useState<string>('');
  const [messageTone, setMessageTone] = useState<'success' | 'danger'>('success');

  const stats = useMemo(() => (asset ? meshStats(asset.mesh) : null), [asset]);
  const validation = useMemo(() => (asset ? validateMesh(asset.mesh) : null), [asset]);
  const duplicates = useMemo(
    () => (asset ? detectDuplicateVertices(asset.mesh) : 0),
    [asset],
  );

  function applyMesh(mutator: (mesh: AssetRecord['mesh']) => AssetRecord['mesh'], note: string) {
    if (!asset) return;
    try {
      const mesh = mutator(asset.mesh);
      const nextStats = meshStats(mesh);
      onUpdateAsset({
        ...asset,
        mesh,
        thumbnailColor: mesh.material.baseColorHex,
        updatedAt: Date.now(),
        polygonCount: nextStats.polygons,
        vertexCount: nextStats.vertices,
        fileSizeBytes: nextStats.byteEstimate,
        version: asset.version + 1,
        notes: asset.notes,
      });
      setMessageTone('success');
      setMessage(note);
    } catch (error) {
      setMessageTone('danger');
      setMessage(error instanceof Error ? error.message : String(error));
    }
  }

  if (!asset) {
    return (
      <Banner
        tone="info"
        title="No asset selected"
        body="Select an asset in Library or complete a scan reconstruction to open the editor."
      />
    );
  }

  const box = computeBoundingBox(asset.mesh);

  return (
    <View style={styles.root}>
      <Panel>
        <SectionTitle>{asset.name}</SectionTitle>
        <Muted>
          Source: {asset.mesh.source}
          {asset.mesh.source === 'development_fixture' ? ' (labeled fixture geometry)' : ''}
        </Muted>
        <View style={styles.metrics}>
          <Metric label="Tris" value={String(stats?.triangles ?? 0)} />
          <Metric label="Verts" value={String(stats?.vertices ?? 0)} />
          <Metric label="Size X" value={`${box.size.x.toFixed(3)} m`} />
          <Metric label="Size Y" value={`${box.size.y.toFixed(3)} m`} />
          <Metric label="Size Z" value={`${box.size.z.toFixed(3)} m`} />
        </View>
      </Panel>

      <View style={{ height: 280 }}>
        <MeshViewport
          mesh={asset.mesh}
          shading={shading}
          projection={projection}
          orthoView={orthoView}
          gridVisible={gridVisible}
          axisVisible={axisVisible}
        />
      </View>

      <Panel>
        <SectionTitle>Viewport</SectionTitle>
        <View style={styles.row}>
          {(['solid', 'wireframe', 'material'] as MeshShadingMode[]).map((mode) => (
            <Chip key={mode} label={mode} active={shading === mode} onPress={() => setShading(mode)} />
          ))}
        </View>
        <View style={styles.row}>
          <Chip label="Perspective" active={projection === 'perspective'} onPress={() => setProjection('perspective')} />
          <Chip label="Orthographic" active={projection === 'orthographic'} onPress={() => setProjection('orthographic')} />
        </View>
        <View style={styles.row}>
          {(['free', 'front', 'back', 'left', 'right', 'top', 'bottom'] as OrthoView[]).map((view) => (
            <Chip key={view} label={view} active={orthoView === view} onPress={() => setOrthoView(view)} />
          ))}
        </View>
      </Panel>

      <Panel>
        <SectionTitle>Geometry tools</SectionTitle>
        <Muted>Every control below mutates the selected asset mesh.</Muted>
        <View style={styles.row}>
          <Button label="Recalculate normals" onPress={() => applyMesh(recalculateNormals, 'Normals recalculated')} />
          <Button label="Flip normals" variant="secondary" onPress={() => applyMesh(flipNormals, 'Normals flipped')} />
          <Button label="Center pivot" variant="secondary" onPress={() => applyMesh(centerMeshAtOrigin, 'Centered at origin')} />
          <Button label="Scale ×0.5" variant="secondary" onPress={() => applyMesh((mesh) => scaleMesh(mesh, 0.5), 'Scaled ×0.5')} />
          <Button label="Scale ×2" variant="secondary" onPress={() => applyMesh((mesh) => scaleMesh(mesh, 2), 'Scaled ×2')} />
          <Button
            label="Decimate 50%"
            onPress={() => applyMesh((mesh) => decimateMesh(mesh, 0.5), 'Decimated to ~50%')}
          />
          <Button
            label="Decimate 25%"
            variant="secondary"
            onPress={() => applyMesh((mesh) => decimateMesh(mesh, 0.25), 'Decimated to ~25%')}
          />
        </View>
        {message ? <Text style={{ color: messageTone === 'danger' ? colors.danger : colors.success }}>{message}</Text> : null}
      </Panel>

      <Panel>
        <SectionTitle>Materials</SectionTitle>
        <View style={styles.row}>
          <Button
            label="Matte"
            variant="secondary"
            onPress={() =>
              applyMesh(
                (mesh) => ({
                  ...mesh,
                  material: { ...mesh.material, roughness: 0.85, metallic: 0.02, name: 'Matte' },
                }),
                'Applied matte material',
              )
            }
          />
          <Button
            label="Metal"
            variant="secondary"
            onPress={() =>
              applyMesh(
                (mesh) => ({
                  ...mesh,
                  material: {
                    ...mesh.material,
                    roughness: 0.25,
                    metallic: 0.9,
                    name: 'Metal',
                    baseColorHex: '#A8B0B8',
                    baseColor: [0.66, 0.69, 0.72, 1],
                  },
                }),
                'Applied metal material',
              )
            }
          />
          <Button
            label="Clay preview"
            variant="secondary"
            onPress={() =>
              applyMesh(
                (mesh) => ({
                  ...mesh,
                  material: {
                    ...mesh.material,
                    roughness: 0.7,
                    metallic: 0,
                    baseColor: [0.78, 0.62, 0.5, 1],
                    baseColorHex: '#C79E80',
                    name: 'Clay',
                  },
                }),
                'Applied clay preview material',
              )
            }
          />
        </View>
        <Muted>
          Base color {asset.mesh.material.baseColorHex} · metallic {asset.mesh.material.metallic.toFixed(2)} · roughness{' '}
          {asset.mesh.material.roughness.toFixed(2)} · tex {asset.mesh.material.textureResolution}
        </Muted>
      </Panel>

      <Panel>
        <SectionTitle>Inspection</SectionTitle>
        <Text style={{ color: validation?.ok ? colors.success : colors.danger }}>
          Validation: {validation?.ok ? 'OK' : 'Issues found'}
        </Text>
        {validation?.issues.map((issue) => (
          <Text key={issue.code} style={{ color: issue.severity === 'error' ? colors.danger : colors.warning, fontSize: 12 }}>
            {issue.severity.toUpperCase()}: {issue.message}
          </Text>
        ))}
        <Muted>Approximate duplicate vertices: {duplicates}</Muted>
      </Panel>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 12, paddingBottom: 28 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
