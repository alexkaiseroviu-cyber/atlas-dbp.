import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { AssetRecord, DestinationPreset, ExportFormat } from '../domain/types';
import { buildExportArtifacts, EXPORT_PRESETS } from '../export/presets';
import { byteLengthOf, shareOrDownloadArtifacts } from '../export/transfer';
import { Banner, Button, Chip, Metric, Muted, Panel, SectionTitle } from '../components/ui';
import { useTheme } from '../theme/ThemeProvider';

const EXTRA_FORMATS: ExportFormat[] = ['stl', 'ply', 'usdz', 'usd'];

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
  const formatOptions = useMemo(() => {
    const seen = new Set<ExportFormat>();
    const ordered: ExportFormat[] = [];
    for (const item of [...definition.recommendedFormats, ...EXTRA_FORMATS]) {
      if (seen.has(item)) continue;
      seen.add(item);
      ordered.push(item);
    }
    return ordered;
  }, [definition]);

  async function runExport() {
    if (!asset || busy) return;
    setBusy(true);
    setStatus('');
    try {
      const artifacts = buildExportArtifacts(asset.mesh, format, preset);
      const total = artifacts.reduce((sum, item) => sum + byteLengthOf(item.data), 0);
      const transfer = await shareOrDownloadArtifacts(
        artifacts.map((item) => ({
          fileName: item.fileName,
          mimeType: item.mimeType,
          data: item.data,
        })),
      );
      setLastBytes(total);
      const entry = {
        id: `exp-${Date.now().toString(36)}`,
        format,
        preset,
        createdAt: Date.now(),
        byteLength: total,
        fileName: transfer.fileName,
      };
      onExported({
        ...asset,
        exportHistory: [entry, ...asset.exportHistory].slice(0, 25),
        updatedAt: Date.now(),
      });
      const transferLabel = transfer.method === 'share' ? 'share sheet' : 'download';
      setStatus(
        `Exported ${transfer.fileName} via ${definition.name} preset (${transferLabel}, ${total} bytes).`,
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
        body="Assets are not injected directly into desktop apps from the phone. Use share/download packages, then import in Blender/UE/Unity/Godot. Plugins are planned, not shipping. Multi-file packages (e.g. OBJ+MTL) zip together on native share."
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
          {formatOptions.map((item) => (
            <Chip key={item} label={item.toUpperCase()} active={format === item} onPress={() => setFormat(item)} />
          ))}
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
