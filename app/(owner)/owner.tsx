import { useRouter } from 'expo-router';
import { CalendarDays, UtensilsCrossed } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { Button, Copy, Panel, Screen } from '../../src/components/ui';
import { useLocalData } from '../../src/features/management/data';
import { LoadState, Thumbnail } from '../../src/features/management/ui';
import { elapsed, localTime, serviceRoute, useServiceClock } from '../../src/features/operations/navigation';
import { outstanding } from '../../src/lib/operations';
import { todayReport } from '../../src/services/reports.service';
import { operationalOverview } from '../../src/services/operations.service';
import { useAuth } from '../../src/lib/auth';
import { tableService } from '../../src/services/floor.service';
import { foodStatus, menuService } from '../../src/services/menu.service';
import { restaurantService } from '../../src/services/restaurant.service';
import { fonts, spacing, useTheme } from '../../src/theme/theme';

async function loadOverview() {
  const [restaurant, floor, menu, operations, today] = await Promise.all([restaurantService.profile(), tableService.floor(), menuService.list(), operationalOverview(), todayReport()]);
  return { restaurant, floor, menu, operations, today };
}

export default function OwnerOverview() {
  const { data, error, reload } = useLocalData(loadOverview);
  const profile = useAuth().workspace?.data?.profile;
  const router = useRouter();
  const { colors } = useTheme();
  const now = useServiceClock();
  if (!data) return <LoadState error={error} retry={reload} />;

  const { restaurant, floor, menu, operations, today } = data;
  const firstName = profile?.full_name.trim().split(/\s+/)[0];
  const date = new Intl.DateTimeFormat(undefined, {
    weekday: 'long', month: 'long', day: 'numeric', timeZone: restaurant.timezone,
  }).format(new Date());
  const available = menu.foods.filter((food) => foodStatus(food) === 'available').length;
  const unavailable = menu.foods.filter((food) => foodStatus(food) === 'unavailable').length;
  const employees = floor.employees.filter((employee) => employee.is_active && employee.email !== profile?.email).length;
  const steps = [
    { label: 'Restaurant profile', done: !!restaurant.name },
    { label: 'Sections', done: !!floor.sections.length },
    { label: 'Tables', done: !!floor.tables.length },
    { label: 'Employees', done: !!employees },
    { label: 'Menu', done: !!menu.foods.length },
  ];
  const completed = steps.filter((step) => step.done).length;
  const visits = operations.tables.filter((entry) => entry.session);
  const availableTables = operations.tables.filter((entry) => entry.state === 'Available').length;
  const activeTables = operations.tables.filter(({ table }) => table.is_active && table.section_active).length;
  const attention = visits.filter((entry) => entry.state === 'Attention required');
  const activeOrders = visits.reduce((sum, entry) => sum + entry.orders, 0);

  return <Screen tabbed>
    <View style={styles.intro}>
      <View style={styles.row}>
        <CalendarDays size={16} color={colors.accent} />
        <Copy kind="muted">{date}</Copy>
      </View>
      <Copy kind="title">{firstName ? 'Welcome, ' + firstName : 'Your workspace'}</Copy>
    </View>
    <View style={[styles.identity, { backgroundColor: colors.surface }]}>
      {restaurant.logo ? <Thumbnail name={restaurant.logo} /> : <View style={[styles.mark, { borderColor: colors.border }]}>
        <UtensilsCrossed size={23} color={colors.text} />
      </View>}
      <View style={styles.details}>
        <Text accessibilityRole="header" style={[styles.name, { color: colors.text }]}>{restaurant.name}</Text>
        <Text style={[styles.type, { color: colors.muted }]}>{restaurant.restaurant_type}</Text>
      </View>
    </View>
    {!!error && <Copy kind="error">{error}</Copy>}
    <Panel>
      <Copy kind="heading">Restaurant Pulse</Copy>
      <Copy>{(activeTables ? Math.round(visits.filter(({ table }) => table.is_active && table.section_active).length * 100 / activeTables) : 0) + '% occupancy'}</Copy>
      <Copy>{visits.reduce((sum, entry) => sum + (entry.session?.guests ?? 0), 0) + ' guests · ' +
        new Set(visits.map((entry) => entry.session?.server_id).filter(Boolean)).size + ' staff handling tables'}</Copy>
      <Copy kind="muted">{today.completed + ' visits completed today · ' + today.orderCount + ' orders today'}</Copy>
      <Button title="View reports" variant="secondary" onPress={() => router.navigate('/reports')} />
      <Copy>{activeTables + ' active tables · ' + availableTables + ' available · ' + visits.length + ' occupied'}</Copy>
      <Copy>{visits.length + ' active sessions · ' + activeOrders + ' active orders'}</Copy>
      <Copy kind="muted">{operations.current.pending + ' pending · ' + operations.current.preparing + ' preparing · '
        + operations.current.ready + ' ready · ' + operations.current.served + ' served in active visits'}</Copy>
      <Copy kind="muted">{outstanding(operations.current) + ' outstanding portions'}</Copy>
      <Button title="View service orders" variant="secondary" onPress={() => router.navigate('/orders')} />
    </Panel>
    {attention.length > 0 && <Panel>
      <Copy kind="heading">Needs attention</Copy>
      {attention.map((entry) => <Button key={entry.table.id}
        title={entry.table.name + ' · ' + (entry.quantities.ready ? entry.quantities.ready + ' ready' : 'Check table') + ' · '
          + elapsed(entry.session!.started_at, now)} variant="secondary"
        onPress={() => router.navigate(serviceRoute('owner', entry.table.id))} />)}
    </Panel>}
    {operations.recent.length > 0 && <Panel>
      <Copy kind="heading">Recently completed visits</Copy>
      {operations.recent.map((visit) => <Copy key={visit.id} kind="muted">
        {visit.table_name + ' · ' + visit.guests + ' guests · ' + localTime(visit.ended_at ?? visit.started_at)}
      </Copy>)}
    </Panel>}
    <Panel>
      <Copy kind="heading">Workspace setup</Copy>
      <Copy kind="muted">{completed + ' of ' + steps.length + ' complete'}</Copy>
      <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: steps.length, now: completed }}
        style={[styles.progress, { backgroundColor: colors.border }]}>
        <View style={[styles.progress, { width: (completed / steps.length * 100) + '%', backgroundColor: colors.accent }]} />
      </View>
      {steps.map(({ label, done }) => <View key={label} style={styles.between}>
        <Copy kind="label">{label}</Copy><Copy kind="muted">{done ? 'Complete' : 'To do'}</Copy>
      </View>)}
    </Panel>
    <Panel>
      <Copy kind="heading">Restaurant at a glance</Copy>
      <Copy>{floor.tables.length + ' tables across ' + floor.sections.length + ' sections'}</Copy>
      <Copy kind="muted">{employees + ' active employees'}</Copy>
      <Copy>{menu.foods.length + ' menu items'}</Copy>
      <Copy kind="muted">{available + ' available · ' + unavailable + ' unavailable · ' + (menu.foods.length - available - unavailable) + ' inactive'}</Copy>
    </Panel>
    <Copy kind="heading">Quick actions</Copy>
    <Button title="Add table" variant="secondary"
      onPress={() => router.navigate({ pathname: '/floor-plan', params: { add: 'table' } })} />
    <Button title="Add employee" variant="secondary"
      onPress={() => router.navigate({ pathname: '/employees', params: { add: 'employee' } })} />
    <Button title="Add food item" variant="secondary"
      onPress={() => router.navigate({ pathname: '/menu', params: { add: 'food', view: '' } })} />
    <Button title="Manage availability" variant="secondary"
      onPress={() => router.navigate({ pathname: '/menu', params: { add: '', view: 'availability' } })} />
  </Screen>;
}

const styles = StyleSheet.create({
  intro: { gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  between: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  identity: { flexDirection: 'row', alignItems: 'center', padding: spacing.lg, gap: spacing.md, borderRadius: 20 },
  mark: { width: 48, height: 48, borderWidth: 1, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  details: { flex: 1, gap: 3 },
  name: { fontFamily: fonts.heading, fontSize: 23, lineHeight: 28 },
  type: { fontFamily: fonts.body, fontSize: 15, lineHeight: 20 },
  progress: { height: 5, borderRadius: 3 },
});


