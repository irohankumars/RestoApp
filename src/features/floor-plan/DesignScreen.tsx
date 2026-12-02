import { safeErrorMessage } from '../../lib/errors';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Copy, Heading, Screen } from '../../components/ui';
import {
  constrainElement, emptyLayout, redoLayout, revise, significantOverlap, undoLayout,
  type ElementKind, type FloorElement, type Layout, type UndoHistory,
} from '../../lib/floor-plan';
import type { DiningTable, Section } from '../../lib/management';
import { createFloorElement, duplicateFloorElement, floorPlanService } from '../../services/floor-plan.service';
import { spacing, useTheme } from '../../theme/theme';
import { useAction } from '../forms';
import { commit, useLocalData } from '../management/data';
import { Chips, confirmAction, LoadState, Sheet, Toggle } from '../management/ui';
import { ComponentLibrary, ElementProperties } from './ComponentLibrary';
import { PlanCanvas } from './PlanCanvas';

type EditorData = Awaited<ReturnType<typeof floorPlanService.editor>>;
const sizes = [
  { value: '960x720', label: 'Standard' }, { value: '1600x1100', label: 'Large' }, { value: '2800x2000', label: 'Extra large' },
  { value: '4200x3200', label: 'Hall' },
];

function copyLayout(layout: Layout): Layout {
  return { width: layout.width, height: layout.height, elements: layout.elements };
}

export function DesignScreen({ sections, leave }: { sections: Section[]; leave: () => void }) {
  const [section, setSection] = useState(sections[0]?.id ?? '');
  if (!section) return <Screen tabbed>
    <Heading title="Layout designer" description="Add a restaurant section before designing a floor plan." />
    <Button title="Back to live floor" onPress={leave} />
  </Screen>;
  return <SectionDesign key={section} section={section} sections={sections} choose={setSection} leave={leave} />;
}

function SectionDesign({ section, sections, choose, leave }: {
  section: string; sections: Section[]; choose: (id: string) => void; leave: () => void;
}) {
  const load = useCallback(() => floorPlanService.editor(section), [section]);
  const { data, error, reload } = useLocalData(load);
  if (!data) return <Screen tabbed>
    <Heading title="Layout designer" />
    <LoadState error={error} retry={reload} />
    <Button title="Back to live floor" variant="quiet" onPress={leave} />
  </Screen>;
  return <Designer section={section} sections={sections} choose={choose} leave={leave} data={data} />;
}
function Designer({ section, sections, choose, leave, data }: {
  section: string; sections: Section[]; choose: (id: string) => void; leave: () => void; data: EditorData;
}) {
  const [saved, setSaved] = useState(() => copyLayout(data.draft ?? data.published ?? emptyLayout));
  const [draftId, setDraftId] = useState(data.draft?.id ?? null);
  const [history, setHistory] = useState<UndoHistory>(() => ({ past: [], present: saved, future: [] }));
  const [selected, setSelected] = useState('');
  const [group, setGroup] = useState<string[]>([]);
  const [multi, setMulti] = useState(false);
  const [locked, setLocked] = useState<string[]>([]);
  const [library, setLibrary] = useState(false);
  const [properties, setProperties] = useState(false);
  const [preview, setPreview] = useState(false);
  const [grid, setGrid] = useState(true);
  const [snap, setSnap] = useState(true);
  const { colors } = useTheme();
  const [tool, setTool] = useState<'sections' | 'canvas'>();
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const action = useAction();
  const layout = history.present;
  const dirty = layout !== saved;
  const current = layout.elements.find((element) => element.id === selected);
  const placed = new Set(layout.elements.map((element) => element.tableKey));
  const overlap = useMemo(() => significantOverlap(layout), [layout]);

  useEffect(() => {
    if (!dirty || saving || saveError || action.busy) return;
    const timer = setTimeout(() => {
      setSaving(true);
      void floorPlanService.saveDraft(section, layout, draftId).then((id) => {
        setDraftId(id);
        setSaved(layout);
      }).catch((error: unknown) => {
        setSaveError(safeErrorMessage(error, 'save'));
      }).finally(() => setSaving(false));
    }, 350);
    return () => clearTimeout(timer);
  }, [action.busy, dirty, draftId, layout, saveError, saving, section]);

  function go(next: () => void) {
    if (saving || action.busy) return;
    if (!dirty) { next(); return; }
    void action.run(async () => {
      const id = await floorPlanService.saveDraft(section, layout, draftId);
      setDraftId(id);
      setSaved(layout);
      next();
    });
  }

  const select = useCallback((element: FloorElement) => {
    setSelected(element.id);
    if (multi) setGroup((current) => current.includes(element.id) ? current.filter((id) => id !== element.id) : [...current, element.id]);
  }, [multi]);
  const move = useCallback((element: FloorElement, dx: number, dy: number) => {
    setSelected(element.id);
    setHistory((previous) => {
      const present = previous.present;
      const snapPosition = (value: number, dimension: number) =>
        Math.min(1, Math.max(0, snap ? Math.round(value / 40) * 40 / dimension : value / dimension));
      const moving = multi && group.includes(element.id) ? group : [element.id];
      const align = (value: number, axis: 'x' | 'y', size: number) => {
        const neighbors = present.elements.filter((entry) => !moving.includes(entry.id));
        const match = neighbors.find((entry) => Math.abs(entry[axis] * size - value) <= 12);
        return match?.[axis] ?? snapPosition(value, size);
      };
      const x = align(element.x * present.width + dx, 'x', present.width);
      const y = align(element.y * present.height + dy, 'y', present.height);
      return revise(previous, { ...present, elements: present.elements.map((entry) => moving.includes(entry.id) && !locked.includes(entry.id)
        ? constrainElement({ ...entry, x: entry.x + x - element.x, y: entry.y + y - element.y }, present)
        : entry) });
    });
  }, [group, locked, multi, snap]);

  function addElement(element: FloorElement) {
    setSelected(element.id);
    setHistory((previous) => revise(previous, { ...previous.present,
      elements: [...previous.present.elements, constrainElement(element, previous.present)] }));
    setLibrary(false);
  }

  function nextTableLabel() {
    const names = new Set([...data.tables.map((table) => table.name), ...layout.elements.map((element) => element.label)]);
    let index = 1;
    while (names.has('Table ' + index)) index++;
    return 'Table ' + index;
  }

  function add(kind: ElementKind, label: string, seats?: number) {
    const element = createFloorElement(kind, kind === 'table' ? nextTableLabel() : label, seats);
    addElement(label === 'Wall or partition' ? { ...element, width: 260, height: 48 } : element);
  }

  function reuse(table: DiningTable) {
    addElement({ ...createFloorElement('table', table.name, table.seats), tableKey: table.id });
  }

  async function saveElement(element: FloorElement, destination: string) {
    if (destination !== section) {
      const target = await floorPlanService.editor(destination);
      const targetLayout = copyLayout(target.draft ?? target.published ?? emptyLayout);
      const elements = targetLayout.elements.filter((entry) => entry.tableKey !== element.tableKey);
      await floorPlanService.saveDraft(destination, { ...targetLayout, elements: [...elements, constrainElement(element, targetLayout)] },
        target.draft?.id ?? null);
    } else {
      setHistory((previous) => revise(previous, { ...previous.present,
        elements: previous.present.elements.map((entry) => entry.id === element.id ? element : entry) }));
    }
    setProperties(false);
  }

  function publish() {
    return commit(async () => {
      await floorPlanService.publish(section, layout, draftId);
      setDraftId(null);
      setSaved(layout);
      setPreview(false);
    });
  }

  return <View style={[styles.workspace, { backgroundColor: colors.background }]}>
    <View style={styles.actions}>
      <Button title="‹" accessibilityLabel="Back to published plan" variant="quiet" onPress={() => go(leave)} />
      <View style={styles.title}><Copy kind="label">Floor Plan</Copy>
        <Copy kind="muted">{preview ? 'Preview' : saving ? 'Saving draft' : dirty ? 'Unsaved draft' : 'Draft saved'}</Copy>
      </View>
      <Button title="↶" accessibilityLabel="Undo" variant="quiet" disabled={!history.past.length || preview} onPress={() => setHistory(undoLayout)} />
      <Button title="↷" accessibilityLabel="Redo" variant="quiet" disabled={!history.future.length || preview} onPress={() => setHistory(redoLayout)} />
      <Button title={preview ? 'Publish' : 'Preview'} disabled={dirty || saving} loading={action.busy}
        onPress={() => preview ? confirmAction('Publish this section?', 'The shared layout will update.', 'Publish', () => void action.run(publish)) : setPreview(true)} />
    </View>
    <PlanCanvas layout={layout} selected={preview ? undefined : selected}
      containers={[{ id: section, title: sections.find((entry) => entry.id === section)?.name ?? '', x: 0, y: 0, width: layout.width, height: layout.height }]}
      selection={preview ? undefined : new Set(group)} locked={new Set(locked)}
      grid={grid && !preview} editing={!preview} onSelect={preview ? undefined : select} onMove={move} />
    {preview ? <Button title="Continue editing" variant="quiet" onPress={() => setPreview(false)} /> : <View style={styles.actions}>
      {current ? <>
        <Button title={locked.includes(current.id) ? "Unlock" : "Lock"} variant="quiet" onPress={() => setLocked((items) => items.includes(current.id) ? items.filter((id) => id !== current.id) : [...items, current.id])} />
        <Button title="Properties" disabled={locked.includes(current.id)} variant="quiet" onPress={() => setProperties(true)} />
        <Button title="Deselect" variant="quiet" onPress={() => { setSelected(''); setGroup([]); }} />
      </> : <>
        <Button title="Elements" variant="quiet" onPress={() => setLibrary(true)} />
        <Button title="Sections" variant="quiet" onPress={() => setTool('sections')} />
        <Button title="Canvas" variant="quiet" onPress={() => setTool('canvas')} />
      </>}
    </View>}
    {!!action.error && <Copy kind="error">{action.error}</Copy>}
    {!!saveError && <Button title="Retry draft save" variant="danger" onPress={() => setSaveError('')} />}
    {tool && <Sheet bottom title={tool === 'sections' ? 'Sections' : 'Canvas'} close={() => setTool(undefined)}>
      {tool === 'sections' ? <Chips label="Section" value={section} onChange={(id) => {
        if (id !== section) go(() => choose(id));
        setTool(undefined);
      }} choices={sections.map((entry) => ({ value: entry.id, label: entry.name }))} /> : <>
        <Chips label="Canvas size" value={layout.width + 'x' + layout.height} choices={sizes} onChange={(value) => {
          const [width, height] = value.split('x').map(Number);
          setHistory((previous) => revise(previous, { width, height,
            elements: previous.present.elements.map((element) => constrainElement(element, { width, height })) }));
        }} />
        <Toggle label="Show alignment grid" value={grid} onChange={setGrid} />
        <Toggle label="Multi-select" value={multi} onChange={(value) => { setMulti(value); setGroup([]); }} />
        <Toggle label="Snap to grid" value={snap} onChange={setSnap} />
        {overlap && <Copy kind="attention">Some components overlap. Check their placement before publishing.</Copy>}
      </>}
    </Sheet>}
    {library && <ComponentLibrary tables={data.tables.filter((table) => !placed.has(table.id))}
      sections={sections} add={add} reuse={reuse} close={() => setLibrary(false)} />}
    {properties && current && <ElementProperties element={current} section={section} sections={sections} layout={layout}
      close={() => setProperties(false)} save={saveElement} duplicate={() => {
        const duplicate = duplicateFloorElement(current, layout);
        addElement(duplicate.kind === 'table' ? { ...duplicate, label: nextTableLabel() } : duplicate);
        setProperties(false);
      }} remove={() => confirmAction('Remove this component?', 'Existing table records and service history are kept.', 'Remove', () => {
        setHistory((previous) => revise(previous, { ...previous.present, elements: previous.present.elements.filter((entry) => entry.id !== current.id) }));
        setSelected('');
        setProperties(false);
      })} />}
  </View>;
}

const styles = StyleSheet.create({ workspace: { flex: 1, padding: spacing.sm }, title: { flex: 1 }, actions: { flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' } });
