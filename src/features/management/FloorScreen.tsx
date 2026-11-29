import { useLocalSearchParams, useRouter } from 'expo-router';
import { Map as MapIcon } from 'lucide-react-native';
import { useState } from 'react';

import { EmptyState } from '../../components/EmptyState';
import { Button, Copy, Heading, Panel, Screen } from '../../components/ui';
import { NavigationRow } from '../../components/NavigationRow';
import type { DiningTable, Section } from '../../lib/management';
import { filterTables, tableService } from '../../services/floor.service';
import { outstanding, type LiveTable } from '../../lib/operations';
import { tableSessionService } from '../../services/operations.service';
import { elapsed, serviceRoute, useServiceClock } from '../operations/navigation';
import { useLocalData } from './data';
import { SectionEditor, SectionsSheet, TableEditor } from './FloorEditors';
import { Chips, Input, LoadState } from './ui';

async function loadFloor() {
  const [floor, live] = await Promise.all([tableService.floor(), tableSessionService.tables()]);
  return { ...floor, live };
}

export function FloorScreen({ onExit }: { onExit: () => void }) {
  const { data, error, reload } = useLocalData(loadFloor);
  const { add, edit } = useLocalSearchParams<{ add?: string; edit?: string }>();
  const router = useRouter();
  const [section, setSection] = useState('');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [manageSections, setManageSections] = useState(false);
  const [sectionEditor, setSectionEditor] = useState<Section | null>();
  const [tableEditor, setTableEditor] = useState<DiningTable | null>();
  const now = useServiceClock();
  if (!data) return <LoadState error={error} retry={reload} />;

  const current = data.sections.find((item) => item.id === section)?.id ?? data.sections[0]?.id ?? '';
  const sectionFilter = section ? current : '';
  const live = new Map(data.live.map((entry) => [entry.table.id, entry]));
  const assignedEdit = edit ? data.tables.find((entry) => entry.id === edit) : undefined;
  const open = (entry: DiningTable) => router.navigate(serviceRoute('owner', entry.id));
  const sectionNames = new Map(data.sections.map((item) => [item.id, item.name]));
  const list = filterTables(data.tables, { section: sectionFilter,
    search, active: status === 'active' || status === 'inactive' ? status : undefined,
  });
  const quickAdd = add === 'table' && tableEditor === undefined && !manageSections && sectionEditor === undefined;
  const showSectionEditor = sectionEditor !== undefined || (quickAdd && !current);
  const showTableEditor = tableEditor !== undefined || !!assignedEdit || (quickAdd && !!current);
  const closeSection = () => {
    setSectionEditor(undefined);
    if (quickAdd) router.setParams({ add: '' });
  };
  const closeTable = () => {
    setTableEditor(undefined);
    if (add || edit) router.setParams({ add: '', edit: '' });
  };

  return <Screen tabbed>
    <Heading title="Dining room" description="Organize restaurant sections and tables." />
    {!!error && <Copy kind="error">{error}</Copy>}
    {data.sections.length ? <>
        <Chips label="Section" value={sectionFilter} onChange={setSection} choices={[
          { value: '', label: 'All sections' },
          ...data.sections.map((item) => ({ value: item.id, label: item.name + (item.is_active ? '' : ' (inactive)') })),
        ]} />
      <>
        <Input label="Search tables" value={search} onChangeText={setSearch} placeholder="Table name or number" />
        <Chips label="Status" value={status} onChange={setStatus} choices={[
          { value: '', label: 'All statuses' }, { value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' },
        ]} />
      </>
      {list.length === 0 && <EmptyState icon={MapIcon} title="No matching tables" description="Add a table or change your filters." />}
      {list.length > 0 && <Panel>
        {list.map((table, index) => <NavigationRow key={table.id} icon={MapIcon} title={table.name}
          detail={[sectionNames.get(table.section_id), table.seats + ' seats',
            live.get(table.id)?.state,
            live.get(table.id)?.session ? describeVisit(live.get(table.id)!, now) : null].filter(Boolean).join(' · ')}
          last={index === list.length - 1} onPress={() => open(table)} />)}
      </Panel>}
      <Button title="Add table" onPress={() => setTableEditor(null)} />
    </> : <EmptyState icon={MapIcon} title="Add your first section" description="Sections group tables by dining area." />}
    <Button title="Manage sections" variant="secondary" onPress={() => setManageSections(true)} />
    <Button title="Back to live floor" variant="quiet" onPress={onExit} />
    {manageSections && <SectionsSheet sections={data.sections} tables={data.tables}
      close={() => setManageSections(false)} select={(id) => { setSection(id); setManageSections(false); }}
      edit={(value) => { setManageSections(false); setSectionEditor(value); }} />}
    {showSectionEditor && <SectionEditor section={sectionEditor ?? null} close={closeSection} />}
    {showTableEditor && <TableEditor table={tableEditor ?? assignedEdit ?? null} sections={data.sections}
      initialSection={current} close={closeTable} />}
  </Screen>;
}


function describeVisit(entry: LiveTable, now: number) {
  if (!entry.session) return null;
  return entry.session.guests + ' guests · ' + elapsed(entry.session.started_at, now)
    + ' · ' + entry.orders + ' active orders · ' + outstanding(entry.quantities) + ' outstanding';
}
