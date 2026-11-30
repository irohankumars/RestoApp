import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Search, SlidersHorizontal } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Copy, Heading } from '../../components/ui';
import { remoteFloorService } from '../../services/remote-floor.service';
import type { Role } from '../../lib/workspace';
import { spacing, useTheme } from '../../theme/theme';
import { useLocalData } from '../management/data';
import { Chips, Input, LoadState, Sheet } from '../management/ui';
import { elapsed, useServiceClock } from '../operations/navigation';
import { OpenPlanView } from '../openplan3d/OpenPlanView';

const delayed = (started: string | undefined, now: number) => !!started && now - Date.parse(started) >= 45 * 60_000;

export function LiveFloorScreen({ role, design, manage }: { role: Role; design?: () => void; manage?: () => void }) {
  const { data, error, reload } = useLocalData(remoteFloorService.editor);
  const [filter, setFilter] = useState('all');
  const [sheet, setSheet] = useState<'search' | 'filters'>();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState('');
  const [focus, setFocus] = useState<string>();
  const { colors } = useTheme();
  const router = useRouter();
  const now = useServiceClock();
  if (!data) return <LoadState error={error} retry={reload} />;
  const published = data.published;
  const ids = new Set(Object.values(published?.document.tables ?? {}));
  const live = new Map(data.live.tables.map((entry) => [entry.id, entry.session]));
  const mapTables = data.tables.filter((table) => ids.has(table.id)).map((table) => {
    const session = live.get(table.id);
    const items = data.live.items.filter((item) => item.session === session?.id);
    const ready = items.some((item) => item.ready > 0);
    const matches = filter === 'all' || (filter === 'occupied' && !!session) || (filter === 'available' && !session)
      || (filter === 'mine' && !!session?.editable) || (filter === 'ready' && ready)
      || (filter === 'delayed' && delayed(session?.started, now));
    return {
      ...table, sectionId: table.section_id, session, items, dimmed: !matches,
      status: session ? (ready ? 'Ready to serve' : 'Occupied') : 'Available',
      info: session ? [elapsed(session.started, now), session.waiter, session.guests + ' guests'].filter(Boolean).join(' · ') : undefined,
    };
  });
  const table = mapTables.find((entry) => entry.id === selected);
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
      <Copy kind="muted">{mapTables.filter((entry) => !entry.session).length} available · {mapTables.filter((entry) => entry.session).length} occupied</Copy>
      {!!error && <Copy kind="error">{error}</Copy>}
    </View>
    <OpenPlanView key={published?.id ?? 'empty'} mode="published" document={published?.document}
      sections={data.sections} tables={mapTables} onTable={setSelected} focusTable={focus} />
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
      {mapTables.filter((entry) => entry.name.toLowerCase().includes(query.trim().toLowerCase())).map((entry) =>
        <Button key={entry.id} title={entry.name} variant="quiet" onPress={() => {
          setFocus(entry.id);
          setSheet(undefined); setSelected(entry.id);
        }} />)}
    </Sheet>}
    {table && <Sheet bottom title={table.name} close={() => setSelected('')}>
      <Copy>{table.status} · {table.seats} seats</Copy>
      {!!table.info && <Copy>{table.info}</Copy>}
      {table.items.map((item, index) => <Copy key={index}>{item.name} · {item.ready} ready · {item.served} served</Copy>)}
      {(table.session?.editable || (!table.session && role === 'server')) &&
        <Button title={table.session ? 'View full details' : 'Take order'} onPress={() => {
          setSelected('');
          router.push({ pathname: '/floor-table-details', params: { table: table.id } });
        }} />}
    </Sheet>}
  </SafeAreaView>;
}
const styles = StyleSheet.create({
  screen: { flex: 1 },
  toolbar: { paddingHorizontal: spacing.md, paddingBottom: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  spacer: { flex: 1 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
