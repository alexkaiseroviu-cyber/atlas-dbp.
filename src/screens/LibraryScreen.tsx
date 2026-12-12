import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { AssetRecord } from '../domain/types';
import { searchAssets } from '../library/store';
import { useTheme } from '../theme/ThemeProvider';
import { Banner, Chip, Metric, Muted, Panel, SectionTitle } from '../components/ui';

type Props = {
  assets: AssetRecord[];
  selectedId?: string;
  onSelect: (asset: AssetRecord) => void;
  onToggleFavorite: (assetId: string) => void;
  onDelete: (assetId: string) => void;
  onCreateSample: () => void;
};

export function LibraryScreen({
  assets,
  selectedId,
  onSelect,
  onToggleFavorite,
  onDelete,
  onCreateSample,
}: Props) {
  const { colors } = useTheme();
  const [query, setQuery] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const filtered = useMemo(
    () => searchAssets(assets, query, { favoritesOnly }),
    [assets, query, favoritesOnly],
  );

  return (
    <View style={styles.root}>
      <Panel>
        <SectionTitle>Asset library</SectionTitle>
        <Muted>Personal library stored on-device. Cloud backup is planned and not enabled.</Muted>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search name, tags, notes"
          placeholderTextColor={colors.textDim}
          style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.bgElevated }]}
        />
        <View style={styles.row}>
          <Chip label="All" active={!favoritesOnly} onPress={() => setFavoritesOnly(false)} />
          <Chip label="Favorites" active={favoritesOnly} onPress={() => setFavoritesOnly(true)} />
          <Chip label="Add sample mesh" onPress={onCreateSample} />
        </View>
      </Panel>

      {assets.length === 0 ? (
        <Banner
          tone="info"
          title="Library empty"
          body="Capture an object in Scan, or add a sample mesh to exercise the editor and exporters."
        />
      ) : null}

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ gap: 10, paddingBottom: 24 }}
        ListEmptyComponent={
          assets.length > 0 ? <Muted>No assets match this filter.</Muted> : undefined
        }
        renderItem={({ item }) => {
          const active = item.id === selectedId;
          return (
            <Pressable
              onPress={() => onSelect(item)}
              style={[
                styles.card,
                {
                  backgroundColor: colors.panel,
                  borderColor: active ? colors.accent : colors.line,
                },
              ]}
            >
              <View style={[styles.swatch, { backgroundColor: item.thumbnailColor }]} />
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>{item.name}</Text>
                <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                  {item.category} · {item.polygonCount.toLocaleString()} tris · v{item.version}
                </Text>
                <View style={styles.metrics}>
                  <Metric label="Verts" value={String(item.vertexCount)} />
                  <Metric label="Tex" value={`${item.textureResolution}`} />
                  <Metric label="Source" value={item.mesh.source === 'development_fixture' ? 'Fixture' : 'Real'} />
                </View>
                {item.mesh.source === 'development_fixture' ? (
                  <Text style={{ color: colors.warning, fontSize: 11 }}>{item.mesh.sourceNote}</Text>
                ) : null}
                <View style={styles.row}>
                  <Chip
                    label={item.favorite ? 'Favorited' : 'Favorite'}
                    active={item.favorite}
                    onPress={() => onToggleFavorite(item.id)}
                  />
                  <Chip label="Delete" onPress={() => onDelete(item.id)} />
                </View>
              </View>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, gap: 12 },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    gap: 12,
  },
  swatch: {
    width: 54,
    height: 54,
    borderRadius: 10,
  },
  metrics: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 4,
  },
});
