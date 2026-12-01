import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { Bell, Building2, LogOut, Monitor, Moon, Sun, UserRound, Users, QrCode, CreditCard } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { NavigationRow } from '../components/NavigationRow';
import { Copy, LoadingScreen, Panel, Screen } from '../components/ui';
import { useAuth } from '../lib/auth';
import { fonts, spacing, useTheme } from '../theme/theme';
import type { ThemePreference } from '../theme/preferences';
import { useAction } from './forms';
import { moreModules } from './navigation';

const choices = [
  { value: 'light', title: 'Light', Icon: Sun },
  { value: 'dark', title: 'Dark', Icon: Moon },
  { value: 'system', title: 'System', Icon: Monitor },
] as const satisfies readonly { value: ThemePreference; title: string; Icon: typeof Sun }[];

export function SettingsScreen() {
  const router = useRouter();
  const { workspace, signOut } = useAuth();
  const { colors, preference, setMode } = useTheme();
  const account = useAction();
  const appearance = useAction();
  const data = workspace?.data;
  if (!data?.membership) return <LoadingScreen />;

  const { restaurant, role } = data.membership;

  return <Screen tabbed>
    <Pressable accessibilityRole="button" accessibilityLabel="Notifications" onPress={() => router.push('/notifications')}>
      <Bell size={22} color={colors.text} />
    </Pressable>
    <View style={styles.section}>
      <Copy kind="heading">Account</Copy>
      <Panel>
        <View style={styles.identity}>
          <View style={[styles.avatar, { backgroundColor: colors.surface }]}><UserRound size={22} color={colors.accent} /></View>
          <View style={styles.details}>
            <Copy kind="label">{data.profile.full_name}</Copy>
            <Copy kind="muted">{data.profile.email}</Copy>
            <Copy kind="muted">{role === 'owner' ? 'Owner' : 'Server'}</Copy>
          </View>
        </View>
      </Panel>
    </View>
    <View style={styles.section}>
      <Copy kind="heading">Appearance</Copy>
      <View accessibilityRole="radiogroup" style={[styles.segments, { backgroundColor: colors.surface }]}>
        {choices.map(({ value, title, Icon }) => {
          const selected = preference === value;
          const color = selected ? colors.accent : colors.muted;
          return <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: selected, disabled: appearance.busy }}
            disabled={appearance.busy} onPress={() => void appearance.run(() => setMode(value))}
            style={[styles.segment, selected && { backgroundColor: colors.surface }]}>
            <Icon size={17} color={color} />
            <Text style={[styles.choice, { color }]}>{title}</Text>
          </Pressable>;
        })}
      </View>
      {appearance.error && <Copy kind="error">{appearance.error}</Copy>}
    </View>
    <View style={styles.section}>
      <Copy kind="heading">Restaurant</Copy>
      <Panel>
        <View style={styles.identity}>
          <View style={[styles.avatar, { backgroundColor: colors.surface }]}><Building2 size={22} color={colors.accent} /></View>
          <View style={styles.details}>
            <Copy kind="label">{restaurant.name}</Copy>
            <Copy kind="muted">{restaurant.restaurant_type}</Copy>
            {!!restaurant.phone && <Copy kind="muted">{restaurant.phone}</Copy>}
            {!!restaurant.address && <Copy kind="muted">{restaurant.address}</Copy>}
          </View>
        </View>
        {role === 'owner' && <Copy kind="muted">Edit contact details, logo, and timezone from Restaurant Settings.</Copy>}
      </Panel>
    </View>
    {role === 'owner' && <View style={styles.section}>
      <Copy kind="heading">More tools</Copy>
      <Panel>
        <NavigationRow title="Employees" icon={Users} onPress={() => router.push('/employees')} />
        <NavigationRow title="Restaurant Settings" icon={Building2} onPress={() => router.push('/restaurant-settings')} />
        <NavigationRow title="QR Menu" icon={QrCode} onPress={() => router.navigate('/qr-menu')} />
        <NavigationRow title="Subscriptions" icon={CreditCard} detail="Coming in Part 5" disabled />
        {moreModules.filter((entry) => entry.id !== 'qr-menu').map(({ id, label, icon, part }) => <NavigationRow key={id} title={label}
          detail={id === 'reports' ? 'Service performance' : 'Coming in Part ' + part} icon={icon} last
          onPress={() => id === 'reports' ? router.navigate('/reports') : router.push({ pathname: '/modules/[module]', params: { module: id } })} />)}
      </Panel>
    </View>}
    <Panel>
      <NavigationRow title={account.busy ? 'Working...' : 'Sign out'} icon={LogOut} disabled={account.busy}
        onPress={() => void account.run(signOut)} last />
    </Panel>
    {account.error && <Copy kind="error">{account.error}</Copy>}
    <Copy kind="muted">{'RestoApp ' + (Constants.expoConfig?.version ?? '0.1.0')}</Copy>
  </Screen>;
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  identity: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  avatar: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  details: { flex: 1, gap: 2 },
  segments: { flexDirection: 'row', padding: 4, borderRadius: 14, gap: 4 },
  segment: { flex: 1, minHeight: 48, paddingVertical: spacing.xs, justifyContent: 'center', alignItems: 'center', gap: 2, borderRadius: 11 },
  choice: { fontFamily: fonts.label, fontSize: 13 },
});

