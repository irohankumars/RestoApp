import { useState } from 'react';

import { Button, Copy, Panel } from '../../components/ui';
import type { DiningTable, Section } from '../../lib/management';
import { remoteSections as sectionService, remoteTables as tableService } from '../../services/remote-floor.service';
import { useAction } from '../forms';
import { commit } from './data';
import { Chips, confirmAction, Editor, Input, Reorder, Sheet, Toggle, useSheetTransition } from './ui';

export function TableEditor({ table, sections, initialSection, close }: {
  table: DiningTable | null; sections: Section[]; initialSection?: string; close: () => void;
}) {
  const [name, setName] = useState(table?.name ?? '');
  const [seats, setSeats] = useState(String(table?.seats ?? 4));
  const [section, setSection] = useState(table?.section_id ?? initialSection ?? sections[0]?.id ?? '');
  const [active, setActive] = useState(!!(table?.is_active ?? 1));
  const remove = useAction();

  return <Editor title={table ? 'Table details' : 'Add table'} close={close}
    save={() => commit(() => tableService.save(table?.id ?? null, { name, seats: /^\d{1,3}$/.test(seats.trim()) ? Number(seats) : NaN, sectionId: section, active }), close)}>
    <Input label="Table name or number" value={name} onChangeText={setName} maxLength={100} />
    <Input label="Seating capacity" value={seats} onChangeText={setSeats} keyboardType="number-pad" maxLength={3} />
    <Chips label="Section" value={section} onChange={setSection} choices={sections.map((item) => ({ value: item.id, label: item.name }))} />
    <Toggle label="Table active" value={active} onChange={setActive} />
    {table && <Button title="Delete table" variant="danger" loading={remove.busy}
      onPress={() => confirmAction('Delete this table?', 'Its current layout placement will be removed.', 'Delete',
        () => void remove.run(() => commit(() => tableService.remove(table.id), close)))} />}
    {!!remove.error && <Copy kind="error">{remove.error}</Copy>}
  </Editor>;
}

export function SectionEditor({ section, close }: { section: Section | null; close: () => void }) {
  const [name, setName] = useState(section?.name ?? '');
  const [active, setActive] = useState(!!(section?.is_active ?? 1));
  return <Editor title={section ? 'Edit section' : 'Add section'} close={close}
    save={() => commit(() => sectionService.save(section?.id ?? null, name, active), close)}>
    <Input label="Section name" value={name} onChangeText={setName} maxLength={100} />
    <Toggle label="Section active" value={active} onChange={setActive} />
  </Editor>;
}

export function SectionsSheet({ sections, tables, close, edit, select }: {
  sections: Section[]; tables: DiningTable[]; close: () => void;
  edit: (section: Section | null) => void; select: (id: string) => void;
}) {
  const action = useAction();
  const transition = useSheetTransition();
  return <Sheet visible={transition.visible} onDismiss={transition.onDismiss} title="Sections" close={close} busy={action.busy}>
    <Button title="Add section" onPress={() => transition.afterDismiss(() => edit(null))} disabled={action.busy} />
    {!!action.error && <Copy kind="error">{action.error}</Copy>}
    {sections.map((section, index) => {
      const count = tables.filter((table) => table.section_id === section.id).length;
      return <Panel key={section.id}>
        <Copy kind="heading">{section.name}</Copy>
        <Copy kind="muted">{count + (count === 1 ? ' table' : ' tables') + (section.is_active ? '' : ' · Inactive')}</Copy>
        <Button title="View tables" variant="quiet" onPress={() => select(section.id)} disabled={action.busy} />
        <Button title="Edit section" variant="secondary" onPress={() => transition.afterDismiss(() => edit(section))} disabled={action.busy} />
        <Reorder up={index > 0 ? () => void action.run(() => commit(() => sectionService.move(section.id, -1))) : undefined}
          down={index < sections.length - 1 ? () => void action.run(() => commit(() => sectionService.move(section.id, 1))) : undefined} disabled={action.busy} />
        <Button title="Delete section" variant="danger" disabled={!!count || action.busy}
          onPress={() => confirmAction('Delete this section?', 'The empty section will be removed.', 'Delete',
            () => void action.run(() => commit(() => sectionService.remove(section.id))))} />
      </Panel>;
    })}
  </Sheet>;
}
