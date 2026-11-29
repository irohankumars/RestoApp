import { useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Search, SlidersHorizontal } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Copy, Heading } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { restaurantPlanService } from '../../services/restaurant-plan.service';
import { consolidateOrders } from '../../lib/operations';
import { tableSessionService } from '../../services/operations.service';
import { liveStatus } from '../../lib/floor-plan';
import type { Role } from '../../lib/workspace';
import { floorPlanService } from '../../services/floor-plan.service';
import { spacing, useTheme } from '../../theme/theme';
import { useLocalData } from '../management/data';
import { Chips, Input, LoadState, Sheet } from '../management/ui';
import { elapsed, useServiceClock } from '../operations/navigation';
import { Progress, Status } from '../operations/OperationStatus';
import { OpenPlanView } from '../openplan3d/OpenPlanView';
import { PlanCanvas } from './PlanCanvas';
import { legacyPublishedPlan } from './restaurant-plan';

const delayed = (started: string | undefined, now: number) => !!started && now - Date.parse(started) >= 45 * 60_000;

export function LiveFloorScreen({ role, design, manage }: { role: Role; design?: () => void; manage?: () => void }) {
  const { data, error, reload } = useLocalData(floorPlanService.live);
  const published = useLocalData(restaurantPlanService.published);
  const [filter, setFilter] = useState('all');
  const [sheet, setSheet] = useState<'search' | 'filters'>();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState('');
  const [focus, setFocus] = useState<string>();
  const { colors } = useTheme();
  const router = useRouter();
  const now = useServiceClock();
  const auth = useAuth();
  const userId = auth.session?.userId;
  const all = useMemo(() => new Map(data?.tables.map((entry) => [entry.table.id, entry])), [data]);
  const legacy = useMemo(() => data && legacyPublishedPlan(data.sections, data.layouts, !!published.data), [data, published.data]);
  const legacyFocus = useMemo(() => {
    const element = focus && legacy?.layout.elements.find((entry) => entry.tableKey === focus);
    if (element && legacy) return { x: element.x * legacy.layout.width, y: element.y * legacy.layout.height };
  }, [focus, legacy]);
  if (!data || published.data === undefined) return <LoadState error={error || published.error} retry={() => { reload(); published.reload(); }} />;

  const matches = new Set(data.tables.filter((entry) => {
    if (filter === 'available') return entry.state === 'Available';
    if (filter === 'occupied') return !!entry.session;
    if (filter === 'mine') return !!entry.session && entry.session.server_id === userId;
    if (filter === 'ready') return entry.quantities.ready > 0;
    if (filter === 'delayed') return delayed(entry.session?.started_at, now);
    return true;
  }).map((entry) => entry.table.id));
  const mapTables = data.tables.map((entry) => ({
    id: entry.table.id, name: entry.table.name, seats: entry.table.seats, sectionId: entry.table.section_id,
    status: liveStatus(entry), dimmed: !matches.has(entry.table.id),
    info: entry.session ? [elapsed(entry.session.started_at, now), entry.serverName, entry.session.guests + ' guests',
      entry.quantities.served + '/' + (entry.quantities.ordered - entry.quantities.cancelled) + ' served'].filter(Boolean).join(' · ') : undefined,
  }));
  const table = all.get(selected);
  const section = data.sections.find((entry) => entry.id === table?.table.section_id);

  return <SafeAreaView edges={['top', 'left', 'right']} style={[styles.screen, { backgroundColor: colors.background }]}>
    <View style={styles.toolbar}>
      <Heading title="Floor Plan" />
      <View style={styles.row}>
        {role === 'owner' && <>
          <Copy kind="label">Published Plan</Copy>
          <Button title="Editor" variant="quiet" onPress={() => design?.()} />
        </>}
        <View style={styles.spacer} />
        <Pressable accessibilityRole="button" accessibilityLabel="Search tables" style={styles.icon} onPress={() => setSheet('search')}>
          <Search size={19} color={colors.text} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Table filters" style={styles.icon} onPress={() => setSheet('filters')}>
          <SlidersHorizontal size={19} color={colors.text} />
        </Pressable>
      </View>
      <Copy kind="muted">{data.tables.filter((entry) => entry.state === 'Available').length + ' available · '
        + data.tables.filter((entry) => entry.session).length + ' occupied · '
        + data.tables.filter((entry) => delayed(entry.session?.started_at, now)).length + ' delayed'}</Copy>
      {!!error && <Copy kind="error">{error}</Copy>}
    </View>
    {!published.data && legacy
      ? <PlanCanvas layout={legacy.layout} containers={legacy.containers} live={all} now={now}
        dimmed={new Set(legacy.layout.elements.filter((entry) => entry.tableKey && !matches.has(entry.tableKey)).map((entry) => entry.id))}
        focus={legacyFocus} onSelect={(element) => { if (element.tableKey) setSelected(element.tableKey); }} />
      : <OpenPlanView key={published.data?.id ?? 'empty'} mode="published" document={published.data?.document}
        sections={data.sections} tables={mapTables} onTable={setSelected} focusTable={focus} />}
    {sheet === 'filters' && <Sheet bottom title="Table filters" close={() => setSheet(undefined)}>
      <Chips label="Show on map" value={filter} onChange={(value) => { setFilter(value); setSheet(undefined); }} choices={[
        { value: 'all', label: 'All' }, { value: 'available', label: 'Available' }, { value: 'occupied', label: 'Occupied' },
        ...(role === 'server' ? [{ value: 'mine', label: 'My active tables' }] : []),
        { value: 'delayed', label: 'Delayed' }, { value: 'ready', label: 'Ready to serve' },
      ]} />
      {role === 'owner' && <Button title="Manage sections and tables" variant="secondary" onPress={() => { setSheet(undefined); manage?.(); }} />}
    </Sheet>}
    {sheet === 'search' && <Sheet bottom title="Find a table or section" close={() => setSheet(undefined)}>
      <Input label="Search tables" value={query} onChangeText={setQuery} />
      {data.tables.filter((entry) => entry.table.name.toLowerCase().includes(query.trim().toLowerCase())).map((entry) =>
        <Button key={entry.table.id} title={entry.table.name} variant="quiet" onPress={() => {
          setFocus(entry.table.id);
          setSheet(undefined); setSelected(entry.table.id);
        }} />)}
    </Sheet>}
    {table && <Sheet bottom title={table.table.name} close={() => setSelected('')}>
      <Copy>{[section?.name, table.serverName, table.table.seats + ' seats'].filter(Boolean).join(' · ')}</Copy>
      <Status label={liveStatus(table)} />
      {table.session && <>
        <Copy>{table.session.guests + ' guests · ' + elapsed(table.session.started_at, now)}</Copy>
        <Copy>{(table.quantities.ordered - table.quantities.cancelled) + ' valid portions'}</Copy>
        <Progress quantities={table.quantities} />
        {table.canManage && <VisitFood tableId={table.table.id} sessionId={table.session.id} />}
      </>}
      {table.canManage && (table.session || (role === 'server' && table.state === 'Available')) &&
        <Button title={table.session ? 'View full details' : 'Take order'} onPress={() => {
          setSelected('');
          router.push({ pathname: '/floor-table-details', params: { table: table.table.id } });
        }} />}
    </Sheet>}
  </SafeAreaView>;
}

function VisitFood({ tableId, sessionId }: { tableId: string; sessionId: string }) {
  const load = useCallback(() => tableSessionService.details(tableId, sessionId), [tableId, sessionId]);
  const { data, error } = useLocalData(load);
  if (!data) return <Copy kind="muted">{error || "Loading visit items…"}</Copy>;
  return <>{consolidateOrders(data.orders).map((item) => <Copy key={item.id}>{item.name + " × " + item.valid}</Copy>)}</>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  toolbar: { paddingHorizontal: spacing.md, paddingBottom: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  spacer: { flex: 1 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
