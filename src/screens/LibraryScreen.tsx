import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { AssetRecord, CollectionRecord } from '../domain/types';
import { searchAssets, type AssetSortKey } from '../library/store';
import { useTheme } from '../theme/ThemeProvider';
import { Banner, Button, Chip, Metric, Muted, Panel, SectionTitle } from '../components/ui';

type Props = {
  assets: AssetRecord[];
  collections: CollectionRecord[];
  selectedId?: string;
  onSelect: (asset: AssetRecord) => void;
  onToggleFavorite: (assetId: string) => void;
  onDelete: (assetId: string) => void;
  onCreateSample: () => void;
  onCreateCollection: (name: string) => void;
  onDeleteCollection: (collectionId: string) => void;
  onToggleCollectionMembership: (assetId: string, collectionId: string) => void;
  onSetTags: (assetId: string, tagsCsv: string) => void;
  onSnapshotVersion: (assetId: string) => void;
  onRestoreVersion: (assetId: string, version: number) => void;
};

export function LibraryScreen({
  assets,
  collections,
  selectedId,
  onSelect,
  onToggleFavorite,
  onDelete,
  onCreateSample,
  onCreateCollection,
  onDeleteCollection,
  onToggleCollectionMembership,
  onSetTags,
  onSnapshotVersion,
  onRestoreVersion,
}: Props) {
  const { colors } = useTheme();
  const [query, setQuery] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [collectionId, setCollectionId] = useState<string | undefined>();
  const [sort, setSort] = useState<AssetSortKey>('updated');
  const [newCollectionName, setNewCollectionName] = useState('');
  const [tagDrafts, setTagDrafts] = useState<Record<string, string>>({});

  const filtered = useMemo(
    () => searchAssets(assets, query, { favoritesOnly, collectionId, sort }),
    [assets, query, favoritesOnly, collectionId, sort],
  );

  return (
    <View style={styles.root}>
      <Panel>
        <SectionTitle>Asset library</SectionTitle>
        <Muted>Personal on-device library with collections, tags, and version snapshots. Cloud backup is planned.</Muted>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search name, tags, notes"
          placeholderTextColor={colors.textDim}
          style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.bgElevated }]}
        />
        <View style={styles.row}>
          <Chip label="All" active={!favoritesOnly && !collectionId} onPress={() => { setFavoritesOnly(false); setCollectionId(undefined); }} />
          <Chip label="Favorites" active={favoritesOnly} onPress={() => { setFavoritesOnly(true); setCollectionId(undefined); }} />
          <Chip label="Sort updated" active={sort === 'updated'} onPress={() => setSort('updated')} />
          <Chip label="Sort name" active={sort === 'name'} onPress={() => setSort('name')} />
          <Chip label="Sort polys" active={sort === 'polygons'} onPress={() => setSort('polygons')} />
          <Chip label="Add sample mesh" onPress={onCreateSample} />
        </View>
      </Panel>

      <Panel>
        <SectionTitle>Collections</SectionTitle>
        <View style={styles.row}>
          <Chip label="Any collection" active={!collectionId} onPress={() => setCollectionId(undefined)} />
          {collections.map((collection) => (
            <Chip
              key={collection.id}
              label={collection.name}
              active={collectionId === collection.id}
              onPress={() => setCollectionId(collection.id)}
            />
          ))}
        </View>
        <TextInput
          value={newCollectionName}
          onChangeText={setNewCollectionName}
          placeholder="New collection name"
          placeholderTextColor={colors.textDim}
          style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.bgElevated }]}
        />
        <View style={styles.row}>
          <Button
            label="Create collection"
            onPress={() => {
              onCreateCollection(newCollectionName);
              setNewCollectionName('');
            }}
          />
          {collectionId ? (
            <Button label="Delete selected collection" variant="danger" onPress={() => {
              onDeleteCollection(collectionId);
              setCollectionId(undefined);
            }} />
          ) : null}
        </View>
      </Panel>

      {assets.length === 0 ? (
        <Banner
          tone="info"
          title="Library empty"
          body="Capture an object in Scan, or add a sample mesh to exercise the editor and exporters."
        />
      ) : null}

      {filtered.length === 0 && assets.length > 0 ? <Muted>No assets match this filter.</Muted> : null}

      {filtered.map((item) => {
        const active = item.id === selectedId;
        const tagDraft = tagDrafts[item.id] ?? item.tags.join(', ');
        return (
          <Pressable
            key={item.id}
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
                {(item.versions || []).length ? ` · ${(item.versions || []).length} snapshot(s)` : ''}
              </Text>
              <View style={styles.metrics}>
                <Metric label="Verts" value={String(item.vertexCount)} />
                <Metric label="Tex" value={`${item.textureResolution}`} />
                <Metric label="Source" value={item.mesh.source === 'development_fixture' ? 'Fixture' : 'Real'} />
              </View>
              {item.mesh.source === 'development_fixture' ? (
                <Text style={{ color: colors.warning, fontSize: 11 }}>{item.mesh.sourceNote}</Text>
              ) : null}

              <TextInput
                value={tagDraft}
                onChangeText={(value) => setTagDrafts((prev) => ({ ...prev, [item.id]: value }))}
                onBlur={() => onSetTags(item.id, tagDraft)}
                placeholder="tags, comma, separated"
                placeholderTextColor={colors.textDim}
                style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.bgElevated }]}
              />

              {collections.length > 0 ? (
                <View style={styles.row}>
                  {collections.map((collection) => {
                    const inCollection = (item.collectionIds || []).includes(collection.id);
                    return (
                      <Chip
                        key={`${item.id}-${collection.id}`}
                        label={inCollection ? `✓ ${collection.name}` : collection.name}
                        active={inCollection}
                        onPress={() => onToggleCollectionMembership(item.id, collection.id)}
                      />
                    );
                  })}
                </View>
              ) : null}

              <View style={styles.row}>
                <Chip
                  label={item.favorite ? 'Favorited' : 'Favorite'}
                  active={item.favorite}
                  onPress={() => onToggleFavorite(item.id)}
                />
                <Chip label="Snapshot version" onPress={() => onSnapshotVersion(item.id)} />
                <Chip label="Delete" onPress={() => onDelete(item.id)} />
              </View>

              {(item.versions || []).length > 0 ? (
                <View style={styles.row}>
                  {(item.versions || []).slice(0, 5).map((snapshot) => (
                    <Chip
                      key={`${item.id}-v${snapshot.version}`}
                      label={`Restore v${snapshot.version}`}
                      onPress={() => onRestoreVersion(item.id, snapshot.version)}
                    />
                  ))}
                </View>
              ) : (
                <Muted>No version snapshots yet.</Muted>
              )}
            </View>
          </Pressable>
        );
      })}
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
