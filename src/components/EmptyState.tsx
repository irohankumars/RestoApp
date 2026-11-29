import type { LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { Copy, Heading, Screen } from './ui';
import { spacing, useTheme } from '../theme/theme';

export function EmptyState({ icon: Icon, title, description }: { icon: LucideIcon; title: string; description: string }) {
  const { colors } = useTheme();
  return <View style={[styles.empty, { backgroundColor: colors.surface, borderColor: colors.border }]}>
    <View style={[styles.mark, { backgroundColor: colors.surface }]}><Icon size={21} color={colors.accent} /></View>
    <View style={styles.caption}>
      <Copy kind="heading">{title}</Copy>
      <Copy kind="muted">{description}</Copy>
    </View>
  </View>;
}

export function FeaturePreview({ icon, title, part, description }: {
  icon: LucideIcon; title: string; part: number; description: string;
}) {
  return <Screen tabbed>
    <Heading title={title} description={description} />
    <EmptyState icon={icon} title={'Coming in Part ' + part} description="This tool will become available in a later development phase." />
  </Screen>;
}

const styles = StyleSheet.create({
  empty: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, padding: spacing.md, borderRadius: 16, borderWidth: 1 },
  mark: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  caption: { flex: 1, gap: spacing.xs },
});
