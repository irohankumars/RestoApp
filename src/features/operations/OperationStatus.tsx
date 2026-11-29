import { StyleSheet, Text, View } from 'react-native';

import { Copy } from '../../components/ui';
import type { Quantities } from '../../lib/operations';
import { fonts, spacing, useTheme } from '../../theme/theme';

export function Status({ label }: { label: string }) {
  const { colors } = useTheme();
  const value = label.toLowerCase();
  const tone = ['ready','ready for serving'].includes(value) ? colors.ready : ['available', 'completed', 'served', 'fully served', 'accepted'].includes(value) ? colors.accent
    : ['cancelled','rejected','unavailable'].includes(value) ? colors.danger
      : ['pending', 'preparing', 'attention required', 'partially served', 'awaiting preparation'].includes(value) ? colors.attention : colors.muted;
  return <View style={[styles.status, { backgroundColor: colors.surface }]}>
    <Text style={[styles.text, { color: tone }]}>{label}</Text>
  </View>;
}

export function Progress({ quantities: q }: { quantities: Quantities }) {
  const { colors } = useTheme();
  const done = q.ordered - q.cancelled;
  return <View style={styles.progress}>
    <Copy kind="muted">{q.served + ' served · ' + q.cancelled + ' cancelled · ' + (done - q.served) + ' outstanding'}</Copy>
    {done > 0 && <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: done, now: q.served }}
      style={[styles.track, { backgroundColor: colors.border }]}>
      <View style={[styles.track, { backgroundColor: colors.accent, width: (q.served / done * 100) + '%' }]} />
    </View>}
  </View>;
}

export function titleCase(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

const styles = StyleSheet.create({
  status: { alignSelf: 'flex-start', paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: 12 },
  text: { fontFamily: fonts.label, fontSize: 13 },
  progress: { gap: spacing.xs },
  track: { height: 5, borderRadius: 4 },
});



