import React from 'react';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing } from '../theme/tokens';

export function Panel({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  const { colors } = useTheme();
  return <View style={[styles.panel, { backgroundColor: colors.panel, borderColor: colors.line }, style]}>{children}</View>;
}

export function SectionTitle({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  return <Text style={[styles.sectionTitle, { color: colors.text }]}>{children}</Text>;
}

export function Muted({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  return <Text style={[styles.muted, { color: colors.textMuted }]}>{children}</Text>;
}

export function Banner({
  tone = 'info',
  title,
  body,
}: {
  tone?: 'info' | 'warning' | 'success' | 'danger';
  title: string;
  body: string;
}) {
  const { colors } = useTheme();
  const border =
    tone === 'warning' ? colors.warning :
    tone === 'success' ? colors.success :
    tone === 'danger' ? colors.danger :
    colors.accent;
  return (
    <View style={[styles.banner, { backgroundColor: colors.panel2, borderColor: border }]}>
      <Text style={[styles.bannerTitle, { color: colors.text }]}>{title}</Text>
      <Text style={[styles.bannerBody, { color: colors.textMuted }]}>{body}</Text>
    </View>
  );
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  const backgroundColor =
    variant === 'primary' ? colors.accent :
    variant === 'danger' ? colors.danger :
    colors.raised;
  const textColor = variant === 'secondary' ? colors.text : '#FFFFFF';
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor,
          opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
        },
      ]}
    >
      <Text style={[styles.buttonLabel, { color: textColor }]}>{label}</Text>
    </Pressable>
  );
}

export function Chip({
  label,
  active,
  onPress,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      onPress={onPress}
      style={[
        styles.chip,
        {
          backgroundColor: active ? colors.accentSoft : colors.raised,
          borderColor: active ? colors.accent : colors.line,
        },
      ]}
    >
      <Text style={{ color: active ? colors.text : colors.textMuted, fontSize: 12, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

export function Metric({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.metric}>
      <Text style={[styles.metricLabel, { color: colors.textMuted }]}>{label}</Text>
      <Text style={[styles.metricValue, { color: colors.text }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
  },
  muted: {
    fontSize: 13,
    lineHeight: 18,
  },
  banner: {
    borderWidth: 1,
    borderLeftWidth: 3,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: 4,
  },
  bannerTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  bannerBody: {
    fontSize: 12,
    lineHeight: 17,
  },
  button: {
    borderRadius: radii.md,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  buttonLabel: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  chip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  metric: {
    minWidth: 88,
  },
  metricLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.7,
    textTransform: 'uppercase',
  },
  metricValue: {
    fontSize: 14,
    fontWeight: '600',
    marginTop: 2,
  },
});
