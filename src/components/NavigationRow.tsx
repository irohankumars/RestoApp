import type { LucideIcon } from 'lucide-react-native';
import { ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { Copy } from './ui';
import { spacing, useTheme } from '../theme/theme';

export function NavigationRow({ title, detail, icon: Icon, onPress, last, disabled, destructive }: {
  title: string; detail?: string; icon: LucideIcon; onPress?: () => void; last?: boolean; disabled?: boolean; destructive?: boolean;
}) {
  const { colors } = useTheme();
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.row, {
      borderBottomColor: colors.border, borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth,
      opacity: disabled ? 0.55 : pressed ? 0.65 : 1,
    }]}>
    <Icon size={20} color={destructive ? colors.danger : colors.accent} />
    <View style={styles.labels}>
      <Copy kind={destructive ? "error" : "label"}>{title}</Copy>
      {detail && <Copy kind="muted">{detail}</Copy>}
    </View>
    <ChevronRight size={18} color={colors.muted} />
  </Pressable>;
}

const styles = StyleSheet.create({
  row: { minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
  labels: { flex: 1 },
});


