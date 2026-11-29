import { useRouter } from 'expo-router';
import { UtensilsCrossed } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { Button, Copy, Screen } from '../../src/components/ui';
import { fonts, spacing, useTheme } from '../../src/theme/theme';

export default function Welcome() {
  const router = useRouter();
  const { colors } = useTheme();
  return <Screen>
    <View style={[styles.hero, { backgroundColor: colors.surface }]}>
      <View pointerEvents="none" style={[styles.ring, styles.outer, { borderColor: colors.border }]} />
      <View pointerEvents="none" style={[styles.ring, styles.inner, { borderColor: colors.border }]} />
      <View style={[styles.mark, { borderColor: colors.border }]}>
        <UtensilsCrossed size={23} color={colors.text} />
      </View>
      <Text style={[styles.brand, { color: colors.text }]} accessibilityRole="header">RestoApp</Text>
    </View>
    <View style={styles.intro}>
      <Copy kind="title">Your restaurant workspace</Copy>
      <Copy kind="muted">Set up your restaurant and give your team one place to prepare for service.</Copy>
    </View>
    <View style={styles.actions}>
      <Button title="Create owner account" onPress={() => router.push('/register')} />
      <Button title="Sign in" variant="secondary" onPress={() => router.push('/login')} />
    </View>
  </Screen>;
}

const styles = StyleSheet.create({
  hero: { minHeight: 220, justifyContent: 'space-between', borderRadius: 26, overflow: 'hidden', padding: 24 },
  ring: { position: 'absolute', borderWidth: 1, borderRadius: 150 },
  outer: { width: 268, height: 268, right: -72, top: -80 },
  inner: { width: 206, height: 206, right: -41, top: -49 },
  mark: { width: 48, height: 48, borderWidth: 1, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  brand: { fontFamily: fonts.heading, fontSize: 35, letterSpacing: -0.7 },
  intro: { gap: spacing.xs, paddingVertical: spacing.sm },
  actions: { gap: spacing.sm, marginTop: 'auto', paddingTop: spacing.sm },
});
