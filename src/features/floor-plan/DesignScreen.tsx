import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Copy, Heading, Screen } from '../../components/ui';
import {
  constrainElement, emptyLayout, redoLayout, revise, significantOverlap, undoLayout,
  type ElementKind, type FloorElement, type Layout, type UndoHistory,
} from '../../lib/floor-plan';
import type { DiningTable, Section } from '../../lib/management';
import { createFloorElement, duplicateFloorElement, floorPlanService } from '../../services/floor-plan.service';
import { spacing } from '../../theme/theme';
import { useAction } from '../forms';
import { commit, useLocalData } from '../management/data';
import { Chips, confirmAction, LoadState, Toggle } from '../management/ui';
import { localTime } from '../operations/navigation';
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
  const [savedAt, setSavedAt] = useState(data.draft?.modified_at ?? data.published?.modified_at);
  const [publishedAt, setPublishedAt] = useState(data.published?.published_at);
  const [history, setHistory] = useState<UndoHistory>(() => ({ past: [], present: saved, future: [] }));
  const [selected, setSelected] = useState('');
  const [library, setLibrary] = useState(false);
  const [properties, setProperties] = useState(false);
  const [preview, setPreview] = useState(false);
  const [grid, setGrid] = useState(true);
  const [snap, setSnap] = useState(true);
  const [moving, setMoving] = useState(false);
  const action = useAction();
  const layout = history.present;
  const dirty = layout !== saved;
  const current = layout.elements.find((element) => element.id === selected);
  const placed = new Set(layout.elements.map((element) => element.tableKey));
  const overlap = useMemo(() => significantOverlap(layout), [layout]);

  function go(next: () => void) {
    if (!dirty) { next(); return; }
    confirmAction('Discard unsaved changes?', 'Your last saved draft will remain available.', 'Discard', next);
  }

  const select = useCallback((element: FloorElement) => setSelected(element.id), []);
  const move = useCallback((element: FloorElement, dx: number, dy: number) => {
    setSelected(element.id);
    setHistory((previous) => {
      const present = previous.present;
      const snapPosition = (value: number, dimension: number) =>
        Math.min(1, Math.max(0, snap ? Math.round(value / 40) * 40 / dimension : value / dimension));
      const next = constrainElement({ ...element, x: snapPosition(element.x * present.width + dx, present.width),
        y: snapPosition(element.y * present.height + dy, present.height) }, present);
      return revise(previous, { ...present, elements: present.elements.map((entry) => entry.id === next.id ? next : entry) });
    });
  }, [snap]);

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

  function saveDraft() {
    return commit(async () => {
      const id = await floorPlanService.saveDraft(section, layout, draftId);
      setDraftId(id);
      setSaved(layout);
      setSavedAt(new Date().toISOString());
    });
  }

  function publish() {
    return commit(async () => {
      await floorPlanService.publish(section, layout, draftId);
      setDraftId(null);
      setSaved(layout);
      const time = new Date().toISOString();
      setSavedAt(time);
      setPublishedAt(time);
      setPreview(false);
    });
  }

  return <Screen tabbed scrollEnabled={!moving}>
    <Heading title={preview ? 'Layout preview' : 'Layout designer'}
      description={dirty ? 'Unsaved changes' : draftId ? 'Saved draft' : 'No unsaved changes'} />
    <Copy kind="muted">{[savedAt ? 'Modified ' + localTime(savedAt) : 'Draft has not been saved',
      publishedAt ? 'Published ' + localTime(publishedAt) : 'No published layout'].join(' · ')}</Copy>
    <Chips label="Section" value={section} onChange={(id) => { if (id !== section) go(() => choose(id)); }}
      choices={sections.map((entry) => ({ value: entry.id, label: entry.name }))} />
    {!preview && <>
      <Chips label="Canvas size" value={layout.width + 'x' + layout.height} choices={sizes} onChange={(value) => {
        const [width, height] = value.split('x').map(Number);
        setHistory((previous) => {
          const next = { width, height, elements: previous.present.elements.map((element) => constrainElement(element, { width, height })) };
          return revise(previous, next);
        });
      }} />
      <View style={styles.actions}>
        <Button title="Undo" variant="quiet" disabled={!history.past.length} onPress={() => setHistory(undoLayout)} />
        <Button title="Redo" variant="quiet" disabled={!history.future.length} onPress={() => setHistory(redoLayout)} />
      </View>
      <Toggle label="Show alignment grid" value={grid} onChange={setGrid} />
      <Toggle label="Snap to grid" value={snap} onChange={setSnap} />
    </>}
    <PlanCanvas key={layout.width + 'x' + layout.height} layout={layout} selected={preview ? undefined : selected}
      grid={grid && !preview} editing={!preview} onSelect={preview ? undefined : select} onMove={move} onGesture={setMoving} />
    {overlap && <Copy kind="attention">Some components overlap. Zoom in to check their placement.</Copy>}
    {!!action.error && <Copy kind="error">{action.error}</Copy>}
    {!preview && <>
      <View style={styles.actions}>
        <Button title="Component library" variant="secondary" onPress={() => setLibrary(true)} />
        {current && <Button title="Properties" variant="secondary" onPress={() => setProperties(true)} />}
      </View>
      {current && <Copy kind="muted">{'Selected: ' + current.label}</Copy>}
      <Button title="Save draft" variant="secondary" loading={action.busy} onPress={() => void action.run(saveDraft)} />
      {dirty && <Button title="Discard unsaved changes" variant="quiet" disabled={action.busy} onPress={() => go(() => {
        setHistory({ past: [], present: saved, future: [] });
        setSelected('');
      })} />}
    </>}
    <Button title={preview ? 'Continue designing' : 'Preview layout'} variant="secondary" onPress={() => setPreview(!preview)} disabled={action.busy} />
    <Button title="Publish layout" loading={action.busy} onPress={() => confirmAction('Publish this layout?',
      'Owners and servers will see the updated plan immediately on this device.', 'Publish', () => void action.run(publish))} />
    <Button title="Back to live floor" variant="quiet" disabled={action.busy} onPress={() => go(leave)} />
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
  </Screen>;
}

const styles = StyleSheet.create({ actions: { flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' } });
