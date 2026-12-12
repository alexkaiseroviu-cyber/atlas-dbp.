import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { AssetRecord, DestinationPreset, ExportFormat } from '../domain/types';
import { buildExportArtifacts, EXPORT_PRESETS } from '../export/presets';
import { byteLengthOf, shareOrDownload } from '../export/transfer';
import { Banner, Button, Chip, Metric, Muted, Panel, SectionTitle } from '../components/ui';
import { useTheme } from '../theme/ThemeProvider';

type Props = {
  asset: AssetRecord | null;
  onExported: (asset: AssetRecord) => void;
};

export function ExportScreen({ asset, onExported }: Props) {
  const { colors } = useTheme();
  const [preset, setPreset] = useState<DestinationPreset>('blender');
  const [format, setFormat] = useState<ExportFormat>('glb');
  const [status, setStatus] = useState('');
  const [lastBytes, setLastBytes] = useState(0);
  const [busy, setBusy] = useState(false);
  const definition = useMemo(
    () => EXPORT_PRESETS.find((item) => item.id === preset)!,
    [preset],
  );

  async function runExport() {
    if (!asset || busy) return;
    setBusy(true);
    setStatus('');
    try {
      const artifacts = buildExportArtifacts(asset.mesh, format, preset);
      let total = 0;
      const methods: string[] = [];
      for (const artifact of artifacts) {
        total += byteLengthOf(artifact.data);
        const result = await shareOrDownload(artifact.fileName, artifact.mimeType, artifact.data);
        methods.push(result.method);
      }
      setLastBytes(total);
      const entry = {
        id: `exp-${Date.now().toString(36)}`,
        format,
        preset,
        createdAt: Date.now(),
        byteLength: total,
        fileName: artifacts.map((item) => item.fileName).join(', '),
      };
      onExported({
        ...asset,
        exportHistory: [entry, ...asset.exportHistory].slice(0, 25),
        updatedAt: Date.now(),
      });
      const transferLabel = methods.includes('share') ? 'share sheet' : 'download';
      setStatus(
        `Exported ${artifacts.map((item) => item.fileName).join(', ')} via ${definition.name} preset (${transferLabel}, ${total} bytes).`,
      );
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  if (!asset) {
    return (
      <Banner
        tone="info"
        title="No asset selected"
        body="Choose an asset from the library before exporting."
      />
    );
  }

  return (
    <View style={styles.root}>
      <Banner
        tone="warning"
        title="Transfer honesty"
        body="Assets are not injected directly into desktop apps from the phone. Use share/download packages, then import in Blender/UE/Unity/Godot. Plugins are planned, not shipping."
      />

      <Panel>
        <SectionTitle>Export {asset.name}</SectionTitle>
        <View style={styles.metrics}>
          <Metric label="Tris" value={String(asset.polygonCount)} />
          <Metric label="History" value={String(asset.exportHistory.length)} />
          <Metric label="Last bytes" value={lastBytes ? String(lastBytes) : '—'} />
        </View>
      </Panel>

      <Panel>
        <SectionTitle>Destination preset</SectionTitle>
        <View style={styles.row}>
          {EXPORT_PRESETS.map((item) => (
            <Chip
              key={item.id}
              label={item.name}
              active={preset === item.id}
              onPress={() => {
                setPreset(item.id);
                setFormat(item.recommendedFormats[0]);
              }}
            />
          ))}
        </View>
        <Muted>{definition.description}</Muted>
        <Muted>Scale: {definition.scaleHint}</Muted>
        {definition.notes.map((note) => (
          <Text key={note} style={{ color: colors.textMuted, fontSize: 12 }}>• {note}</Text>
        ))}
        <Muted>Transfer: {definition.transferMethods.join(' · ')}</Muted>
      </Panel>

      <Panel>
        <SectionTitle>Format</SectionTitle>
        <View style={styles.row}>
          {definition.recommendedFormats.map((item) => (
            <Chip key={item} label={item.toUpperCase()} active={format === item} onPress={() => setFormat(item)} />
          ))}
          <Chip label="STL" active={format === 'stl'} onPress={() => setFormat('stl')} />
          <Chip label="PLY" active={format === 'ply'} onPress={() => setFormat('ply')} />
          <Chip label="USDZ" active={format === 'usdz'} onPress={() => setFormat('usdz')} />
          <Chip label="USD" active={format === 'usd'} onPress={() => setFormat('usd')} />
        </View>
        <Button
          label={busy ? 'Exporting…' : `Export ${format.toUpperCase()}`}
          onPress={runExport}
          disabled={busy}
        />
        {status ? <Text style={{ color: colors.text }}>{status}</Text> : null}
      </Panel>

      <Panel>
        <SectionTitle>Export history</SectionTitle>
        {asset.exportHistory.length === 0 ? <Muted>No exports yet.</Muted> : null}
        {asset.exportHistory.slice(0, 8).map((entry) => (
          <Text key={entry.id} style={{ color: colors.textMuted, fontSize: 12 }}>
            {new Date(entry.createdAt).toLocaleString()} · {entry.format.toUpperCase()} · {entry.preset} · {entry.fileName} · {entry.byteLength} B
          </Text>
        ))}
      </Panel>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 12, paddingBottom: 28 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metrics: { flexDirection: 'row', gap: 16 },
});
