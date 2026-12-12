import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { AppearanceMode, DeviceCapabilities, UserPreferences } from '../domain/types';
import { getAppStatus, SUBSCRIPTION_TIERS } from '../domain/status';
import { product } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { Banner, Chip, Muted, Panel, SectionTitle } from '../components/ui';

type Props = {
  preferences: UserPreferences;
  capabilities: DeviceCapabilities;
  onChangePreferences: (next: UserPreferences) => void;
};

export function SettingsScreen({ preferences, capabilities, onChangePreferences }: Props) {
  const { colors } = useTheme();
  const status = getAppStatus();

  function setAppearance(appearance: AppearanceMode) {
    onChangePreferences({ ...preferences, appearance });
  }

  return (
    <View style={styles.root}>
      <Panel>
        <SectionTitle>{product.name}</SectionTitle>
        <Muted>{product.tagline}</Muted>
        <Text style={{ color: colors.text }}>Version {product.version} · {product.phase}</Text>
      </Panel>

      <Panel>
        <SectionTitle>Appearance</SectionTitle>
        <View style={styles.row}>
          {(['dark', 'light', 'system'] as AppearanceMode[]).map((mode) => (
            <Chip
              key={mode}
              label={mode}
              active={preferences.appearance === mode}
              onPress={() => setAppearance(mode)}
            />
          ))}
        </View>
        <View style={styles.row}>
          <Chip
            label={preferences.gridVisible ? 'Grid on' : 'Grid off'}
            active={preferences.gridVisible}
            onPress={() => onChangePreferences({ ...preferences, gridVisible: !preferences.gridVisible })}
          />
          <Chip
            label={preferences.axisVisible ? 'Axes on' : 'Axes off'}
            active={preferences.axisVisible}
            onPress={() => onChangePreferences({ ...preferences, axisVisible: !preferences.axisVisible })}
          />
        </View>
      </Panel>

      <Panel>
        <SectionTitle>Accounts & monetization</SectionTitle>
        <Banner
          tone="info"
          title="Not activated"
          body="Authentication, IAP subscriptions, and cloud entitlements are designed but not enabled. No paid services will be activated without your approval."
        />
        {SUBSCRIPTION_TIERS.map((tier) => (
          <Text key={tier.id} style={{ color: colors.textMuted, fontSize: 12 }}>
            {tier.name}: {tier.monthlyReconstructionAllowance}/mo reconstructions · {tier.maxTextureResolution}px textures · {tier.cloudStorageMb}MB cloud · state={tier.state}
          </Text>
        ))}
      </Panel>

      <Panel>
        <SectionTitle>Implementation status</SectionTitle>
        <StatusGroup title="Verified" items={status.verified} color={colors.success} />
        <StatusGroup title="Implemented" items={status.implemented} color={colors.accent} />
        <StatusGroup title="Fixtures" items={status.fixtures} color={colors.warning} />
        <StatusGroup title="Planned" items={status.planned} color={colors.textDim} />
        <StatusGroup title="Blockers" items={status.blockers} color={colors.danger} />
      </Panel>

      <Panel>
        <SectionTitle>Device</SectionTitle>
        <Muted>Platform: {capabilities.platform}</Muted>
        {capabilities.notes.map((note) => (
          <Text key={note} style={{ color: colors.textMuted, fontSize: 12 }}>• {note}</Text>
        ))}
        <Muted>
          Physical installs: use EAS cloud builds (`development` / `preview` profiles). See docs/DEVICE.md — no local Xcode or Android Studio required.
        </Muted>
      </Panel>

      <Panel>
        <SectionTitle>Privacy</SectionTitle>
        <Muted>
          Assets remain under owner_private license in this build. Account deletion / data export endpoints arrive with authentication.
          Do not upload sensitive captures to third parties until cloud processing is explicitly enabled.
        </Muted>
      </Panel>
    </View>
  );
}

function StatusGroup({ title, items, color }: { title: string; items: string[]; color: string }) {
  return (
    <View style={{ gap: 4, marginBottom: 8 }}>
      <Text style={{ color, fontWeight: '700', fontSize: 12, letterSpacing: 0.6 }}>{title.toUpperCase()}</Text>
      {items.map((item) => (
        <Text key={item} style={{ color, fontSize: 12, opacity: 0.9 }}>• {item}</Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 12, paddingBottom: 28 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
