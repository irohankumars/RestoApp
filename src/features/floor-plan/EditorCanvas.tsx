import { safeErrorMessage } from '../../lib/errors';
import { randomUUID } from 'expo-crypto';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, PanResponder, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';

import { Button, Copy } from '../../components/ui';
import { Input, Sheet } from '../management/ui';
import { useAction } from '../forms';
import { subscribeManagement } from '../management/data';
import { useAuth } from '../../lib/auth';
import { elapsed, useServiceClock } from '../operations/navigation';
import { useTheme } from '../../theme/theme';
import { remoteFloorService } from '../../services/remote-floor.service';
import { canvasToWorld, gridPaths, type Camera } from '../openplan3d/grid';
import { construct, hit, kinds, localPoint, placement, preparePublication, restore, restorePublished, serialize, snapWall, type EditorObject, type Kind, type Point } from './editor-model';
import { EditorShape } from './EditorShape';
import { chairDepth } from './editor-model';

const initial: Camera = { x: 0, y: 0, scale: 20 };
const drawing = ['rectangle', 'wall', 'circle'] as const;
type Mode = 'pan' | 'select' | typeof drawing[number];
type Category = 'Draw' | 'Text' | 'Select' | 'Items';
const dimensions: Partial<Record<Kind, [number, number]>> = {
  chair: [.48,.48], sofa: [1.8,.85], kitchen: [2.4,.65], washroom: [.7,.75],
  handwash: [.55,.45], counter: [1.8,.65], door: [.9,.9], window: [1.2,.15], text: [3,.6], wall: [1,.2],
};
const tableSizes: Record<number, [number, number]> = {
  1: [.6,.6], 2: [.7,.7], 3: [.9,.9], 4: [1.2,.8], 6: [1.8,.9], 8: [2.4,1],
};
function make(kind: Kind, point: Point, seats = 0): EditorObject {
  const [width, height] = kind === 'table' ? tableSizes[seats] ?? [1.4,.85] : dimensions[kind] ?? [1,1];
  const scale = kind === 'table' ? 3 : 1;
  return { id: randomUUID(), kind, ...point, width: width * scale, height: height * scale, seats, rotation: 0,
    ...(kind === 'table' ? { chairScale: 3 as const } : {}),
    label: kind === 'table' ? 'Table' : kind === 'text' ? 'Section' : '' };
}

type Touch = { pageX: number; pageY: number };
function sample(touches: readonly Touch[]) {
  const [a, b] = touches;
  if (!a) return;
  if (!b) return { x: a.pageX, y: a.pageY, span: 0 };
  return { x: (a.pageX + b.pageX) / 2, y: (a.pageY + b.pageY) / 2,
    span: Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY) };
}
type Workspace = Awaited<ReturnType<typeof remoteFloorService.editor>>;

export function EditorCanvas({ onPublished, readOnly = false, onTable }: {
  onPublished?: () => void; readOnly?: boolean; onTable?: (id: string) => void;
}) {
  const { colors } = useTheme();
  const membership = useAuth().workspace?.data?.membership;
  const restaurantId = membership?.restaurant.id;
  const [tableId, openTable] = useState<string>();
  const [guests, setGuests] = useState('1');
  const [claim, setClaim] = useState<{ request: string; guests: number }>();
  const occupancy = useAction();
  const now = useServiceClock();
  const [view, setView] = useState(initial);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [objects, setObjects] = useState<EditorObject[]>([]);
  const [pending, setPending] = useState<EditorObject[]>();
  const [selected, select] = useState<string[]>([]);
  const [mode, setMode] = useState<Mode>('pan');
  const [category, setCategory] = useState<Category>();
  const [preview, setPreview] = useState(readOnly);
  const [multi, setMulti] = useState(false);
  const [past, setPast] = useState<EditorObject[][]>([]);
  const [future, setFuture] = useState<EditorObject[][]>([]);
  const [clipboard, setClipboard] = useState<EditorObject[]>([]);
  const [status, setStatus] = useState('');
  const [workspace, setWorkspace] = useState<Workspace>();
  const [attempt, retry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<EditorObject[]>();
  const [saveFailed, setSaveFailed] = useState(false);
  const writing = useRef(false);
  const palette = useMemo(() => [
    ...[1, 2, 3, 4, 6, 8, 5].map((seats) => ({ title: seats === 5 ? 'Custom table' : seats + ' seats',
      item: make('table', { x: 0, y: 0 }, seats) })),
    ...kinds.slice(5).map((kind) => ({ title: kind, item: make(kind, { x: 0, y: 0 }) })),
  ], []);
  const camera = useRef(initial);
  useEffect(() => { camera.current = view; }, [view]);

  useEffect(() => {
    if (readOnly) return;
    let active = true;
    void remoteFloorService.editor().then((data) => {
      if (!active) return;
      const restored = readOnly ? restorePublished(data.published?.document) : restore(data.draft?.document ?? data.published?.document);
      setObjects(restored);
      setSaved(restored);
      setWorkspace(data);
      setStatus(!readOnly && data.draft ? 'Draft loaded' : '');
    }).catch(() => { if (active) setStatus('Could not load the draft.'); });
    return () => { active = false; };
  }, [attempt, readOnly]);

  useFocusEffect(useCallback(() => {
    if (!readOnly || !restaurantId) return;
    let active = true;
    let revision = 0;
    const refresh = () => {
      const request = ++revision;
      void remoteFloorService.editor().then((data) => {
        if (!active || revision !== request) return;
        setWorkspace(data);
        setObjects(restorePublished(data.published?.document));
        setStatus('');
      }).catch(() => { if (active && revision === request) setStatus('Could not refresh the floor plan. Retrying…'); });
    };
    refresh();
    const unsubscribe = subscribeManagement(refresh);
    return () => { active = false; unsubscribe(); };
  }, [readOnly, restaurantId]));

  function commit(next: EditorObject[]) {
    setSaveFailed(false);
    setPast([...past.slice(-99), objects]);
    setFuture([]);
    setObjects(next);
    setPending(undefined);
  }

  const write = useMemo(() => async (publish: boolean) => {
    if (!workspace || pending || writing.current) return;
    writing.current = true;
    setBusy(true);
    setStatus(publish ? 'Publishing…' : 'Saving…');
    try {
      const document = serialize(workspace.draft?.document ?? workspace.published?.document, objects, randomUUID);
      if (publish) {
        const payload = preparePublication(document, workspace.sections.find((section) => section.is_active)?.id,
          workspace.tables.map((table) => table.name));
        await remoteFloorService.publish(payload, workspace.draft?.id ?? null);
        onPublished?.();
        return;
      }
      const id = await remoteFloorService.saveDraft(document, workspace.draft?.id ?? null);
      setWorkspace({ ...workspace, draft: { id, document } });
      setSaved(objects);
      setSaveFailed(false);
      setStatus('Draft saved');
    } catch (error) {
      setSaveFailed(true);
      setStatus(safeErrorMessage(error, 'save'));
    } finally { writing.current = false; setBusy(false); }
  }, [workspace, pending, objects, onPublished]);

  useEffect(() => {
    if (readOnly || !workspace || !saved || saved === objects || busy || pending || saveFailed) return;
    const timer = setTimeout(() => { void write(false); }, 900);
    return () => clearTimeout(timer);
  }, [workspace, saved, objects, busy, pending, saveFailed, write, readOnly]);

  const current = useRef({ objects, pending, selected, mode, multi, workspace, busy, readOnly });
  useEffect(() => { current.current = { objects, pending, selected, mode, multi, workspace, busy, readOnly }; });
  // Responder refs are read only by native touch handlers.
  // eslint-disable-next-line react-hooks/refs
  const [responder] = useState(() => {
    let previous: ReturnType<typeof sample>;
    let origin: Point;
    let start: Point;
    let startPage: Point;
    let item: EditorObject | undefined;
    let selection: string[];
    let editing = false;
    let blocked = false;
    let moved = false;
    let resizing = false;
    let snapshot: typeof current.current;
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant(event) {
        const { pageX, pageY, locationX, locationY, touches } = event.nativeEvent;
        origin = { x: pageX - locationX, y: pageY - locationY };
        previous = sample(touches);
        startPage = { x: pageX, y: pageY };
        start = canvasToWorld(camera.current, locationX, locationY);
        snapshot = current.current;
        item = undefined;
        selection = snapshot.selected;
        editing = false;
        blocked = false;
        moved = false;
        resizing = false;
        if (!snapshot.workspace || snapshot.busy) return;
        if (snapshot.mode === 'select') {
          const active = (snapshot.pending ?? snapshot.objects).find((entry) => entry.id === selection[0]);
          if (active && selection.length === 1) {
            const local = localPoint(active, start);
            resizing = Math.hypot(local.x - active.width / 2, local.y - active.height / 2) <= 14 / camera.current.scale;
            if (resizing) { item = active; return; }
          }
          if (snapshot.pending) return;
          item = [...snapshot.objects].reverse().find((entry) => hit(entry, start, 7 / camera.current.scale));
          if (item && !selection.includes(item.id)) selection = snapshot.multi ? [...selection, item.id] : [item.id];
        } else if (snapshot.mode !== 'pan') {
          item = make(snapshot.mode, start);
          if (item.kind === 'wall') start = snapWall(start, snapshot.objects, 12 / camera.current.scale);
        }
      },
      onPanResponderMove(event) {
        const next = sample(event.nativeEvent.touches);
        if (!next || !previous) { previous = next; return; }
        if (next.span) {
          if (editing) setPending(snapshot.pending);
          editing = false;
          blocked = true;
        }
        if (next.span && !previous.span || !next.span && previous.span) { previous = next; return; }
        if (item && !blocked && !next.span) {
          if (Math.hypot(next.x - startPage.x, next.y - startPage.y) >= 4 || moved) {
            moved = true;
            editing = true;
            const end = canvasToWorld(camera.current, next.x - origin.x, next.y - origin.y);
            if (resizing) {
              const active = item;
              const local = localPoint(active, end);
              const width = Math.max(.01, local.x * 2);
              const height = active.kind === 'wall' ? active.height : active.kind === 'circle' ? width : Math.max(.01, local.y * 2);
              setPending((snapshot.pending ?? snapshot.objects).map((entry) =>
                entry.id === active.id ? { ...entry, width, height } : entry));
            } else if (snapshot.mode === 'select') {
              setPending(snapshot.objects.map((entry) => selection.includes(entry.id)
                ? { ...entry, x: entry.x + end.x - start.x, y: entry.y + end.y - start.y } : entry));
              select(selection);
            } else {
              const target = item.kind === 'wall' ? snapWall(end, snapshot.objects, 12 / camera.current.scale) : end;
              setPending([...snapshot.objects, construct(item, start, target)]);
              select([item.id]);
            }
          }
        } else if (next.span || snapshot.mode === 'pan') {
          const old = camera.current;
          const scale = previous.span && next.span ? Math.min(320, Math.max(4, old.scale * next.span / previous.span)) : old.scale;
          const ratio = scale / old.scale;
          const updated = { scale,
            x: next.x - origin.x - (previous.x - origin.x - old.x) * ratio,
            y: next.y - origin.y - (previous.y - origin.y - old.y) * ratio };
          camera.current = updated;
          setView(updated);
        }
        previous = next;
      },
      onPanResponderRelease() {
        if (!blocked && !moved && snapshot.readOnly) {
          const document = snapshot.workspace?.published?.document;
          const table = [...snapshot.objects].reverse().find((entry) =>
            !!document?.tables[entry.id] && hit(entry, start, 5 / camera.current.scale));
          if (table && document) {
            openTable(document.tables[table.id]);
            setGuests('1');
            setClaim(undefined);
          }
          return;
        }
        if (blocked || moved || snapshot.pending || snapshot.mode !== 'select') return;
        if (!item) select([]);
        else if (snapshot.multi && snapshot.selected.includes(item.id)) select(snapshot.selected.filter((id) => id !== item?.id));
        else select(selection);
      },
      onPanResponderTerminate() { if (editing) setPending(snapshot.pending); },
    });
  });

  const shown = pending ?? objects;
  const publishedIds = new Set(Object.values(workspace?.published?.document.tables ?? {}));
  const liveTables = readOnly ? workspace?.live.tables.filter((table) => publishedIds.has(table.id)) ?? [] : [];
  const occupiedCount = liveTables.filter((table) => table.session).length;
  const focusedTable = liveTables.find((table) => table.id === tableId);
  const focusedCatalog = workspace?.tables.find((table) => table.id === tableId);
  const counters = { ordered: 0, pending: 0, preparing: 0, ready: 0, served: 0 };
  for (const item of workspace?.live.items ?? []) {
    if (item.session !== focusedTable?.session?.id) continue;
    for (const key of Object.keys(counters) as (keyof typeof counters)[]) counters[key] += item[key];
  }
  const shapes = useMemo(() => shown.map((item) => {
    const link = workspace?.published?.document.tables[item.id];
    const table = readOnly && link ? workspace?.live.tables.find((entry) => entry.id === link) : undefined;
    const name = link ? workspace?.tables.find((entry) => entry.id === link)?.name : undefined;
    const summary = table?.session ? elapsed(table.session.started, now) : table ? 'Available' : undefined;
    return <EditorShape key={item.id} item={readOnly && name ? { ...item, label: name } : item}
      occupied={table ? !!table.session : undefined} summary={summary} waiter={table?.session?.waiter ?? undefined}
      selected={!preview && selected.includes(item.id)} ink={colors.text} accent={colors.accent} surface={colors.surface} />;
  }), [shown, selected, preview, readOnly, workspace, colors.text, colors.accent, colors.surface, now]);
  const picked = shown.find((item) => item.id === selected[0]);
  const editable = !!workspace && !busy;
  function zoom(factor: number) {
    const scale = Math.min(320, Math.max(4, view.scale * factor));
    const x = size.width / 2, y = size.height / 2;
    setView({ scale, x: x - (x - view.x) * scale / view.scale, y: y - (y - view.y) * scale / view.scale });
  }
  function fit() {
    if (!shown.length || size.width <= 32 || size.height <= 32) return;
    const bounds = shown.map((item) => {
      const angle = item.rotation * Math.PI / 180;
      const w = item.width / 2, h = item.height / 2 + chairDepth(item, Math.floor(item.seats / 2));
      const x = Math.abs(Math.cos(angle)) * w + Math.abs(Math.sin(angle)) * h;
      const y = Math.abs(Math.sin(angle)) * w + Math.abs(Math.cos(angle)) * h;
      return { left: item.x - x, right: item.x + x, top: item.y - y, bottom: item.y + y };
    });
    const left = Math.min(...bounds.map((item) => item.left)), right = Math.max(...bounds.map((item) => item.right));
    const top = Math.min(...bounds.map((item) => item.top)), bottom = Math.max(...bounds.map((item) => item.bottom));
    const scale = Math.min(320, (size.width - 32) / (right - left), (size.height - 32) / (bottom - top));
    setView({ scale, x: size.width / 2 - (left + right) * scale / 2, y: size.height / 2 - (top + bottom) * scale / 2 });
  }
  function place(center: Point, width: number, height: number) {
    const start = canvasToWorld(view, 0, 0);
    const end = canvasToWorld(view, size.width, size.height);
    return placement(center, objects, width, height, { left: start.x, top: start.y, right: end.x, bottom: end.y });
  }
  function add(kind: Kind, seats = 0) {
    const center = canvasToWorld(view, size.width / 2, size.height / 2);
    const prototype = make(kind, center, seats);
    const item = { ...prototype, ...place(center, prototype.width, prototype.height + 2 * chairDepth(prototype, Math.floor(seats / 2))) };
    setPending([...objects, item]);
    select([item.id]);
    setMode('select');
  }
  function patch(value: Partial<EditorObject>) {
    setPending(shown.map((item) => selected.includes(item.id) ? { ...item, ...value } : item));
  }
  function action(title: string, run: () => void, disabled = false) {
    return <Pressable key={title} onPress={run} disabled={disabled} accessibilityRole="button"
      style={[styles.action, { opacity: disabled ? .4 : 1 }]}><Text style={{ color: colors.text }}>{title}</Text></Pressable>;
  }

  return <View style={styles.screen}>
    {focusedTable && focusedCatalog && <Sheet bottom title={focusedCatalog.name} close={() => openTable(undefined)} busy={occupancy.busy}>
      <Copy>{focusedCatalog.seats} seats</Copy>
      {focusedTable.session ? <>
        <Copy>{elapsed(focusedTable.session.started, now)} · {focusedTable.session.waiter ?? 'Waiter'}</Copy>
        {Object.entries(counters).map(([label, count]) => <Copy key={label}>{label} · {count}</Copy>)}
        <Button title="Open service and orders" onPress={() => { openTable(undefined); onTable?.(focusedTable.id); }} />
      </> : <>
        <Copy>Available</Copy>
        {membership?.role === 'server' && restaurantId && <>
          <Input label="Guest count" value={guests} onChangeText={setGuests} editable={!claim && !occupancy.busy} keyboardType="number-pad" />
          <Button title={claim ? 'Check occupancy request' : 'Mark Occupied'} loading={occupancy.busy} onPress={() => {
            void occupancy.run(async () => {
              const count = Number(guests);
              if (!Number.isInteger(count) || count < 1 || count > focusedCatalog.seats) throw new Error('Enter a guest count within table capacity.');
              const payload = claim ?? { request: randomUUID(), guests: count };
              setClaim(payload);
              await remoteFloorService.occupy(restaurantId, focusedTable.id, payload.request, payload.guests);
              setWorkspace(await remoteFloorService.editor());
              setClaim(undefined);
            }, 'mutation');
          }} />
        </>}
      </>}
      {!!occupancy.error && <Copy kind="error">{occupancy.error}</Copy>}
    </Sheet>}
    {readOnly && workspace && <View style={styles.fields}>
      <Copy>{liveTables.length - occupiedCount} available</Copy>
      <Copy>{occupiedCount} occupied</Copy>
    </View>}
    {!readOnly && <ScrollView horizontal style={styles.bar}>
      {!preview && <>
      {action('Undo', () => {
        setFuture([objects, ...future]); setObjects(past.at(-1)!); setPast(past.slice(0, -1)); select([]);
      }, !past.length || !!pending)}
      {action('Redo', () => {
        setPast([...past, objects]); setObjects(future[0]); setFuture(future.slice(1)); select([]);
      }, !future.length || !!pending)}
      <Pressable accessibilityRole="button" style={styles.action} disabled={!editable || !!pending} onPress={() => void write(false)}>
        <Text style={{ color: colors.text }}>Save Draft</Text>
      </Pressable>
      <Pressable accessibilityRole="button" style={styles.action} disabled={!editable || !!pending}
        onPress={() => Alert.alert('Publish floor plan?', 'This replaces the current published layout.', [
          { text: 'Cancel', style: 'cancel' }, { text: 'Publish', onPress: () => void write(true) },
        ])}>
        <Text style={{ color: colors.accent }}>Publish</Text>
      </Pressable>
      </>}
      {action(preview ? 'Return to editor' : 'Preview', () => { setMode('pan'); setCategory(undefined); setPreview(!preview); }, !!pending)}
    </ScrollView>}
    <View style={styles.screen} accessibilityLabel="Floor plan canvas"
      onLayout={({ nativeEvent }) => setSize(nativeEvent.layout)} {...responder.panHandlers}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%">
          {!preview && gridPaths(size.width, size.height, view).map(({ path, thickness }, index) =>
            <Path key={index} d={path} stroke={colors.border} strokeWidth={thickness} />)}
          <G transform={`translate(${view.x},${view.y}) scale(${view.scale})`}>
            {shapes}
          </G>
        </Svg>
      </View>
    </View>
    {!preview && !!picked && <View>
      <Copy>{picked.width.toFixed(2)} m × {picked.height.toFixed(2)} m</Copy>
      <View key={picked.id} style={styles.fields}>
        {(['width','height','rotation'] as const).map((key) => <TextInput key={key} style={{ color: colors.text }}
          accessibilityLabel={key} defaultValue={String(Number(picked[key].toFixed(3)))} keyboardType="numbers-and-punctuation"
          submitBehavior="blurAndSubmit"
          onEndEditing={({ nativeEvent }) => {
            const value = Number(nativeEvent.text);
            if (!nativeEvent.text.trim() || !Number.isFinite(value) || (key !== 'rotation' && value <= 0)) return;
            if (value === Number(picked[key].toFixed(3))) return;
            patch(picked.kind === 'circle' && key !== 'rotation' ? { width: value, height: value } : { [key]: value });
          }} />)}
        {(picked.kind === 'table' || picked.kind === 'text') && <TextInput style={{ color: colors.text }}
          accessibilityLabel="Object name" value={picked.label} maxLength={150} onChangeText={(label) => patch({ label })} />}
        {picked.kind === 'table' && <TextInput style={{ color: colors.text }} accessibilityLabel="Capacity"
          defaultValue={String(picked.seats)} keyboardType="number-pad" onEndEditing={({ nativeEvent }) => {
            const seats = Number(nativeEvent.text);
            if (Number.isInteger(seats) && seats >= 1 && seats <= 100 && seats !== picked.seats) patch({ seats });
          }} />}
      </View>
      <View style={styles.fields}>
        {action('Confirm', () => { if (pending) commit(pending); setMode('select'); setCategory('Select'); }, !pending)}
        {action('Cancel', () => { setPending(undefined); select([]); }, !pending)}
      </View>
    </View>}
    <View style={styles.fields}>
      {action('Zoom out', () => zoom(.8))}
      {action('Zoom in', () => zoom(1.25))}
      {action('Fit to screen', fit, !shown.length)}
    </View>
    {!!status && <Copy kind="muted">{status}</Copy>}
    {!workspace && !!status && action('Retry', () => retry(attempt + 1))}
    {!preview && <>
      {category && <View style={[styles.popup, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={styles.popupHeader}><Copy kind="label">{category}</Copy>
          <Pressable accessibilityRole="button" accessibilityLabel="Close tools" style={styles.close} onPress={() => setCategory(undefined)}>
            <Text style={{ color: colors.text }}>×</Text>
          </Pressable>
        </View>
        <ScrollView horizontal>
          {category === 'Draw' && drawing.map((kind) => action(kind, () => { select([]); setMode(kind); setCategory(undefined); }, !editable || !!pending))}
          {category === 'Text' && action('Add text', () => { add('text'); setCategory(undefined); }, !editable || !!pending)}
          {category === 'Items' && <>
            {palette.map(({ title, item }) => <Pressable key={title} accessibilityRole="button" accessibilityLabel={title}
              style={styles.tile} disabled={!editable || !!pending} onPress={() => { add(item.kind, item.seats); setCategory(undefined); }}>
              <View pointerEvents="none"><Svg width={48} height={36} viewBox={`${-item.width / 2} ${-item.height / 2 - chairDepth(item, Math.floor(item.seats / 2))} ${item.width} ${item.height + 2 * chairDepth(item, Math.floor(item.seats / 2))}`}>
                <EditorShape item={item} selected={false} ink={colors.text} accent={colors.accent} surface={colors.background} />
              </Svg></View>
              <Text style={{ color: colors.text }}>{title}</Text>
            </Pressable>)}
          </>}
          {category === 'Select' && <>
            {action('Pan', () => { setMode('pan'); setCategory(undefined); }, !!pending)}
            {action(multi ? 'Multi-select on' : 'Multi-select', () => { setMulti(!multi); setCategory(undefined); }, !!pending)}
            {action('Copy', () => setClipboard(objects.filter(({ id }) => selected.includes(id))), !picked || !!pending)}
            {action('Paste', () => {
              const first = clipboard[0];
              const target = place({ x: first.x + .4, y: first.y + .4 }, first.width, first.height + 2 * chairDepth(first, Math.floor(first.seats / 2)));
              const copies = clipboard.map((item) => ({ ...item, id: randomUUID(), x: item.x + target.x - first.x, y: item.y + target.y - first.y }));
              commit([...objects, ...copies]);
              select(copies.map(({ id }) => id));
            }, !clipboard.length || !!pending)}
            {action('Delete', () => { commit(objects.filter(({ id }) => !selected.includes(id))); select([]); }, !picked || !!pending)}
          </>}
        </ScrollView>
      </View>}
      <View style={[styles.tools, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        {(['Draw','Text','Select','Items'] as const).map((value) => action(value, () => {
          setCategory(category === value ? undefined : value);
          setMode(value === 'Select' ? 'select' : 'pan');
        }, !editable || !!pending))}
      </View>
    </>}
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  bar: { flexGrow: 0, flexShrink: 0 },
  action: { minHeight: 44, paddingHorizontal: 10, justifyContent: 'center' },
  fields: { flexDirection: 'row', justifyContent: 'space-around', flexWrap: 'wrap' },
  tools: { flexDirection: 'row', justifyContent: 'space-around', borderWidth: 1, borderRadius: 28, margin: 8 },
  popup: { borderWidth: 1, borderRadius: 16, marginHorizontal: 8 },
  popupHeader: { minHeight: 38, alignItems: 'center', justifyContent: 'center' },
  close: { position: 'absolute', right: 8, padding: 8 },
  tile: { alignItems: 'center', justifyContent: 'center', minWidth: 72, padding: 6 },
});
