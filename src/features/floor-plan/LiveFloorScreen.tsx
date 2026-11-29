import { useRouter } from 'expo-router';
import { Map as MapIcon } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';

import { EmptyState } from '../../components/EmptyState';
import { Button, Copy, Heading, Panel, Screen } from '../../components/ui';
import { liveStatus, type FloorElement, type SharedTable } from '../../lib/floor-plan';
import { outstanding, totals } from '../../lib/operations';
import type { Role } from '../../lib/workspace';
import { floorPlanService } from '../../services/floor-plan.service';
import { useLocalData } from '../management/data';
import { Chips, LoadState, Sheet } from '../management/ui';
import { elapsed, serviceRoute, useServiceClock } from '../operations/navigation';
import { Progress, Status } from '../operations/OperationStatus';
import { PlanCanvas } from './PlanCanvas';

export function LiveFloorScreen({ role, design, manage }: { role: Role; design?: () => void; manage?: () => void }) {
  const { data, error, reload } = useLocalData(floorPlanService.live);
  const [section, setSection] = useState('');
  const [scope, setScope] = useState('all');
  const [selected, setSelected] = useState('');
  const [limit, setLimit] = useState(24);
  const [moving, setMoving] = useState(false);
  const router = useRouter();
  const now = useServiceClock();
  const all = useMemo(() => new Map(data?.tables.map((entry) => [entry.table.id, entry])), [data]);
  const select = useCallback((element: FloorElement) => { if (element.tableKey) setSelected(element.tableKey); }, []);
  if (!data) return <Screen tabbed><LoadState error={error} retry={reload} /></Screen>;

  const current = data.sections.find((entry) => entry.id === section)?.id ?? data.sections[0]?.id ?? '';
  const plan = data.layouts[current];
  const placed = new Set(plan?.elements.filter((entry) => entry.tableKey && all.has(entry.tableKey))
    .map((entry) => entry.tableKey) ?? []);
  const list = data.tables.filter(({ table, canManage }) =>
    scope === 'all' || (scope === 'mine' ? canManage && !!all.get(table.id)?.session : scope === 'available' ? all.get(table.id)?.state === 'Available' : scope === 'occupied' ? !!all.get(table.id)?.session : table.section_id === current));
  const matching = new Set(list.map(({ table }) => table.id));
  const visibleLayout = plan ? { ...plan, elements: plan.elements.filter((entry) =>
    !entry.tableKey || (matching.has(entry.tableKey) && all.get(entry.tableKey)?.table.section_id === current)) } : null;
  const quantities = totals(list.map((entry) => entry.quantities));
  const selectedTable = all.get(selected);

  return <Screen tabbed scrollEnabled={!moving}>
    <Heading title="Live floor" description="Shared with the restaurant team on this device." />
    {!!error && <Copy kind="error">{error}</Copy>}
    {role === 'owner' && <>
      <Button title="Design mode" onPress={() => design?.()} />
      <Button title="Manage sections and tables" variant="secondary" onPress={() => manage?.()} />
    </>}
    {!!data.sections.length && <Chips label="Map section" value={current} onChange={setSection}
      choices={data.sections.map((entry) => ({ value: entry.id, label: entry.name }))} />}
    {visibleLayout && visibleLayout.elements.length > 0
      ? <PlanCanvas key={current + ':' + visibleLayout.id} layout={visibleLayout} live={all} now={now} onSelect={select} onGesture={setMoving} />
      : <EmptyState icon={MapIcon} title={plan ? 'No matching tables on the map' : 'No published layout'} description={plan ? 'Change the table filter or choose another section.' : 'Configured tables are listed below until the owner publishes a design.'} />}
    <Chips label="Summary and table list" value={scope} onChange={(value) => { setScope(value); setLimit(24); }} choices={[
      { value: 'all', label: 'All tables' }, { value: 'available', label: 'Available' }, { value: 'occupied', label: 'Occupied' }, { value: 'section', label: 'Selected section' },
      ...(role === 'server' ? [{ value: 'mine', label: 'My active tables' }] : []),
    ]} />
    <Panel>
      <Copy kind="heading">Service summary</Copy>
      <Copy>{list.length + ' tables · ' + list.filter((entry) => entry.state === 'Available').length + ' available · '
        + list.filter((entry) => !!entry.session).length + ' occupied / active sessions'}</Copy>
      <Copy kind="muted">{quantities.ordered + ' ordered · ' + quantities.pending + ' pending · ' + quantities.preparing
        + ' preparing · ' + quantities.ready + ' ready · ' + quantities.served + ' served'}</Copy>
    </Panel>
    {!list.length && <Copy kind="muted">No tables match this view.</Copy>}
    {list.slice(0, limit).map((entry) => <Panel key={entry.table.id}>
      <Copy kind="label">{entry.table.name + ' · ' + entry.table.seats + ' seats'}</Copy>
      <Status label={liveStatus(entry)} />
      <Copy kind="muted">{(entry.serverName ?? 'Unassigned') + (entry.session
        ? ' · ' + entry.session.guests + ' guests · ' + elapsed(entry.session.started_at, now) + ' · ' + outstanding(entry.quantities) + ' outstanding'
        : '')}</Copy>
      {entry.table.section_id === current && !placed.has(entry.table.id) && <Copy kind="muted">Outside the published map</Copy>}
      <Button title="Table summary" variant="secondary" onPress={() => setSelected(entry.table.id)} />
    </Panel>)}
    {list.length > limit && <Button title="Show more tables" variant="secondary" onPress={() => setLimit((value) => value + 24)} />}
    {selectedTable && <TableSummary role={role} entry={selectedTable} now={now} close={() => setSelected('')} open={() => {
      setSelected('');
      router.navigate(serviceRoute(role, selectedTable.table.id));
    }} />}
  </Screen>;
}

function TableSummary({ entry, now, close, open, role }: { entry: SharedTable; now: number; close: () => void; open: () => void; role: Role }) {
  const { table, session, quantities: q } = entry;
  return <Sheet title={table.name} close={close}>
    <Status label={liveStatus(entry)} />
    <Copy>{table.seats + ' seats · ' + (entry.serverName ?? 'Unassigned')}</Copy>
    {session && <>
      <Copy>{session.guests + ' guests · ' + elapsed(session.started_at, now) + ' · ' + entry.orders + ' active orders'}</Copy>
      <Copy>{q.ordered + ' ordered · ' + q.pending + ' pending · ' + q.preparing + ' preparing · ' + q.ready + ' ready'}</Copy>
      <Progress quantities={q} />
    </>}
    {entry.canManage && (role === 'server' || !!entry.session || entry.table.is_active) ? <Button title="Manage service" onPress={open} />
      : <Copy kind="muted">The responsible waiter or an owner can manage this visit.</Copy>}
  </Sheet>;
}
