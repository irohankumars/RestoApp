import { safeErrorMessage } from '../../lib/errors';
import { useState } from 'react';

import { Button, Copy } from '../../components/ui';
import { constrainElement, referenceKinds, tableSeats, tableShapes, type ElementKind, type FloorElement, type Layout } from '../../lib/floor-plan';
import type { DiningTable, Section } from '../../lib/management';
import { Chips, Input, Sheet } from '../management/ui';
import { titleCase } from '../operations/OperationStatus';

const labels = { kitchen: 'Kitchen', handwash: 'Handwash', entrance: 'Entrance', exit: 'Exit', restroom: 'Restroom',
  reception: 'Reception', counter: 'Billing counter', waiting: 'Waiting area', area: 'Custom labelled area' } as const;

export function ComponentLibrary({ tables, sections, add, reuse, close }: {
  tables: DiningTable[]; sections: Section[]; add: (kind: ElementKind, label: string, seats?: number) => void;
  reuse: (table: DiningTable) => void; close: () => void;
}) {
  const [custom, setCustom] = useState('12');
  const [tab, setTab] = useState('tables');
  const seats = Number(custom);
  return <Sheet bottom title="Components" close={close}>
    <Chips label="Library" value={tab} onChange={setTab} choices={[
      { value: 'tables', label: 'New tables' }, { value: 'existing', label: 'Existing tables' }, { value: 'references', label: 'Reference areas' },
    ]} />
    {tab === 'tables' && <>
      {tableSeats.map((count) => <Button key={count} title={count + '-seater table'} variant="secondary"
        onPress={() => add('table', '', count)} />)}
      <Input label="Custom capacity" value={custom} onChangeText={setCustom} keyboardType="number-pad" maxLength={3} />
      <Button title="Add custom table" disabled={!Number.isInteger(seats) || seats < 1 || seats > 100} onPress={() => add('table', '', seats)} />
    </>}
    {tab === 'existing' && <>
      {!tables.length && <Copy kind="muted">Every configured table is already in this layout.</Copy>}
      {tables.map((table) => <Button key={table.id} variant="secondary" onPress={() => reuse(table)}
        title={table.name + ' · ' + (sections.find((section) => section.id === table.section_id)?.name ?? 'Section')} />)}
    </>}
    {tab === 'references' && <Button title="Wall or partition" variant="secondary" onPress={() => add('area', 'Wall or partition')} />}
    {tab === 'references' && referenceKinds.map((kind) => <Button key={kind} title={labels[kind]} variant="secondary"
      onPress={() => add(kind, labels[kind])} />)}
  </Sheet>;
}

const number = (value: string) => /^\d+$/.test(value.trim()) ? Number(value) : NaN;
const inside = (value: number, min: number, max: number) => Number.isInteger(value) && value >= min && value <= max;
export function ElementProperties({ element, layout, sections, section, close, save, duplicate, remove }: {
  element: FloorElement; layout: Layout; sections: Section[]; section: string; close: () => void;
  save: (element: FloorElement, destination: string) => Promise<void>; duplicate: () => void; remove: () => void;
}) {
  const [label, setLabel] = useState(element.label);
  const [seats, setSeats] = useState(String(element.seats));
  const [width, setWidth] = useState(String(element.width));
  const [height, setHeight] = useState(String(element.height));
  const [rotation, setRotation] = useState(String(element.rotation));
  const [x, setX] = useState(String(Math.round(element.x * 100)));
  const [y, setY] = useState(String(Math.round(element.y * 100)));
  const [shape, setShape] = useState(element.shape);
  const [kind, setKind] = useState(element.kind);
  const [destination, setDestination] = useState(section);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const table = element.kind === 'table';

  async function submit() {
    const values = { seats: table ? number(seats) : 0, width: number(width), height: number(height),
      rotation: number(rotation), x: number(x), y: number(y) };
    if (!label.trim() || !inside(values.seats, table ? 1 : 0, 100) || !inside(values.width, 48, 540)
      || !inside(values.height, 48, 540) || !inside(values.rotation, 0, 359) || !inside(values.x, 0, 100) || !inside(values.y, 0, 100)) {
      setError('Enter a label, valid seating, sizes from 48 to 540, rotation from 0 to 359, and positions from 0 to 100%.');
      return;
    }
    if (busy) return;
    setBusy(true);
    try {
      await save(constrainElement({ ...element, ...values, x: values.x / 100, y: values.y / 100,
        kind, shape, label: label.trim() }, layout), destination);
    } catch (cause) {
      setError(safeErrorMessage(cause, 'save'));
    } finally {
      setBusy(false);
    }
  }

  return <Sheet bottom title={table ? 'Table properties' : 'Reference properties'} close={close} busy={busy}>
    <Input label={table ? 'Table name or number' : 'Label'} value={label} onChangeText={setLabel} maxLength={100} />
    {table ? <>
      <Input label="Seating capacity" value={seats} onChangeText={setSeats} keyboardType="number-pad" maxLength={3} />
      <Chips label="Shape" value={shape} onChange={(value) => {
        const next = tableShapes.find((option) => option === value);
        if (!next) return;
        setShape(next);
        if (next !== 'rectangle') setHeight(width);
      }} choices={tableShapes.map((value) => ({ value, label: titleCase(value) }))} />
      <Chips label="Place in section" value={destination} onChange={setDestination}
        choices={sections.map((entry) => ({ value: entry.id, label: entry.name }))} />
      {destination !== section && <Copy kind="muted">This places a copy of the component in the saved draft for the other section. Publishing that section moves the existing table.</Copy>}
    </> : <Chips label="Type" value={kind} onChange={(value) => {
      const next = referenceKinds.find((option) => option === value);
      if (next) setKind(next);
    }} choices={referenceKinds.map((value) => ({ value, label: labels[value] }))} />}
    <Input label="Horizontal position (%)" value={x} onChangeText={setX} keyboardType="number-pad" maxLength={3} />
    <Input label="Vertical position (%)" value={y} onChangeText={setY} keyboardType="number-pad" maxLength={3} />
    <Input label="Rotation (degrees)" value={rotation} onChangeText={setRotation} keyboardType="number-pad" maxLength={3} />
    <Input label="Display width" value={width} onChangeText={setWidth} keyboardType="number-pad" maxLength={3} />
    <Input label="Display height" value={height} onChangeText={setHeight} keyboardType="number-pad" maxLength={3} />
    {!!error && <Copy kind="error">{error}</Copy>}
    <Button title="Apply to draft" loading={busy} onPress={() => void submit()} />
    <Button title="Duplicate component" disabled={busy} onPress={duplicate} variant="secondary" />
    <Button title="Remove component" disabled={busy} onPress={remove} variant="danger" />
  </Sheet>;
}
