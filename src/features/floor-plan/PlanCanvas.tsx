import AsyncStorage from '@react-native-async-storage/async-storage';
import { memo, useEffect, useCallback, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Defs, Pattern, Rect } from 'react-native-svg';

import { Button } from '../../components/ui';
import { liveStatus, type FloorElement, type Layout, type SharedTable } from '../../lib/floor-plan';
import { fonts, spacing, useTheme } from '../../theme/theme';
import { elapsed } from '../operations/navigation';

export type Camera = { x: number; y: number; zoom: number };
type CanvasProps = {
  layout: Layout; containers?: { id: string; title: string; x: number; y: number; width: number; height: number }[]; cameraKey?: string; focus?: { x: number; y: number }; dimmed?: Set<string>; grid?: boolean; editing?: boolean; selected?: string; selection?: Set<string>; locked?: Set<string>; live?: Map<string, SharedTable>;
  onSelect?: (element: FloorElement) => void; onMove?: (element: FloorElement, x: number, y: number) => void;
  onGesture?: (active: boolean) => void; now?: number;
};

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

function Glyph({ element, selected, live, detail, time, editable, zoom, onSelect, onMove }: {
  element: FloorElement; selected: boolean; live?: SharedTable; detail: boolean; time?: string; editable: boolean;
  zoom: number; onSelect?: CanvasProps['onSelect']; onMove?: CanvasProps['onMove'];
}) {
  const { colors } = useTheme();
  const [offset] = useState(() => new Animated.ValueXY());
  const e = element;
  const seats = live?.table.seats ?? e.seats;
  const title = live?.table.name ?? e.label;
  const status = live ? liveStatus(live) : '';
  const stroke = selected ? colors.accent : status === 'Ready for serving' ? colors.ready
    : status === 'Inactive' ? colors.border : status === 'Available' || status === 'Fully served' ? colors.accent
      : status && status !== 'Occupied' ? colors.attention : colors.muted;
  const drag = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => !!(editable && onMove)
      && gesture.numberActiveTouches === 1 && (Math.abs(gesture.dx) + Math.abs(gesture.dy) > 4),
    onPanResponderMove: (_, { dx, dy }) => offset.setValue({ x: dx / zoom, y: dy / zoom }),
    onPanResponderRelease: (_, { dx, dy }) => {
      offset.setValue({ x: 0, y: 0 });
      onMove?.(e, dx / zoom, dy / zoom);
    },
    onPanResponderTerminate: () => offset.setValue({ x: 0, y: 0 }),
  }), [e, editable, offset, onMove, zoom]);
  const rx = e.shape === 'round' ? Math.min(e.width, e.height) / 2 : 10;
  const chairRadius = Math.max(2, Math.min(5, Math.min(e.width, e.height) / Math.max(20, seats / 1.5)));
  return <Animated.View style={{ width: e.width, height: e.height, transform: offset.getTranslateTransform() }} {...drag.panHandlers}>
    <Pressable accessibilityRole="button" accessibilityLabel={[title, seats ? seats + ' seats' : '', status, time,
      live?.serverName ?? ''].filter(Boolean).join(', ')}
      accessibilityActions={editable ? [{ name: 'left', label: 'Move left' }, { name: 'right', label: 'Move right' },
        { name: 'up', label: 'Move up' }, { name: 'down', label: 'Move down' }] : undefined}
      onAccessibilityAction={({ nativeEvent: { actionName } }) => {
        if (editable) onMove?.(e, actionName === 'left' ? -16 : actionName === 'right' ? 16 : 0,
          actionName === 'up' ? -16 : actionName === 'down' ? 16 : 0);
      }}
      onPress={() => onSelect?.(e)} style={styles.fill}>
      <Svg width={e.width} height={e.height} style={[StyleSheet.absoluteFill, { transform: [{ rotate: e.rotation + 'deg' }] }]}>
        {e.shape === 'round' && e.kind === 'table'
          ? <Circle cx={e.width / 2} cy={e.height / 2} r={Math.min(e.width, e.height) / 2 - 14} fill={colors.surface} stroke={stroke} strokeWidth={selected ? 4 : 2} />
          : <Rect x={10} y={10} width={e.width - 20} height={e.height - 20} rx={rx} fill={colors.surface}
            stroke={stroke} strokeWidth={selected ? 4 : 2} />}
        {e.kind === 'table' && Array.from({ length: seats }, (_, index) => {
          const angle = index * 2 * Math.PI / seats - Math.PI / 2;
          const horizontal = e.shape === 'round' ? Math.min(e.width, e.height) / 2 - 5 : e.width / 2 - 5;
          const vertical = e.shape === 'round' ? horizontal : e.height / 2 - 5;
          const edge = e.shape === 'round' ? 1 : 1 / Math.max(Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle)));
          return <Circle key={index} cx={e.width / 2 + Math.cos(angle) * horizontal * edge}
            cy={e.height / 2 + Math.sin(angle) * vertical * edge} r={chairRadius} fill={stroke} />;
        })}
      </Svg>
      <View pointerEvents="none" style={styles.caption}>
        <Text numberOfLines={1} style={[styles.label, { color: colors.text }]}>{title}</Text>
        {!!seats && (detail || !status) && <Text style={[styles.line, { color: colors.text }]}>{seats + ' seats'}</Text>}
        {!!status && <Text numberOfLines={1} style={[styles.line, { color: colors.text }]}>{status}</Text>}
        {live?.session && (detail || zoom > 0.28) && <Text numberOfLines={1} style={[styles.line, { color: colors.text }]}>
          {detail ? [live.serverName, live.session.guests + ' guests', time].filter(Boolean).join(' · ') : time}
        </Text>}
        {detail && live && e.height > 95 && <Text numberOfLines={1} style={[styles.line, { color: colors.text }]}>
          {live.session ? live.quantities.ready + ' ready · ' + live.quantities.served + ' served' : (live.serverName ?? 'Unassigned')}
        </Text>}
      </View>
    </Pressable>
  </Animated.View>;
}

const FloorGlyph = memo(Glyph);

function SessionGlyph({ now, ...props }: Omit<Parameters<typeof Glyph>[0], 'time'> & { now: number }) {
  const time = props.live?.session ? elapsed(props.live.session.started_at, now) : undefined;
  return <FloorGlyph {...props} time={time} />;
}

export function PlanCanvas(props: CanvasProps) {
  const { layout, grid, live, editing, selected, onSelect, onMove, onGesture, cameraKey, focus, dimmed, containers, locked, selection, now = 0 } = props;
  const { colors } = useTheme();
  const [canvasHeight, setCanvasHeight] = useState(388);
  const [viewWidth, setViewWidth] = useState(0);
  const [camera, setCamera] = useState<Camera>({ x: 0, y: 0, zoom: 0.5 });
  const [position] = useState(() => new Animated.ValueXY());
  const [scale] = useState(() => new Animated.Value(0.5));
  const gesture = useRef<{ camera: Camera; distance: number; last: Camera } | null>(null);


  const fit = useCallback((width: number) => {
    const fitted = Math.max(0.01, Math.min((width - 16) / layout.width, (canvasHeight - 16) / layout.height));
    return { zoom: fitted, x: (width - layout.width * fitted) / 2, y: (canvasHeight - layout.height * fitted) / 2 };
  }, [canvasHeight, layout.height, layout.width]);

  const limit = useCallback((next: Camera, width = viewWidth) => {
    return {
      ...next,
      x: clamp(next.x, Math.min(0, width - layout.width * next.zoom), Math.max(0, width - layout.width * next.zoom)),
      y: clamp(next.y, Math.min(0, canvasHeight - layout.height * next.zoom), Math.max(0, canvasHeight - layout.height * next.zoom)),
    };
  }, [canvasHeight, layout.height, layout.width, viewWidth]);

  const apply = useCallback((next: Camera, persist: boolean) => {
    position.setValue({ x: next.x, y: next.y });
    scale.setValue(next.zoom);
    if (persist) {
      setCamera(next);
      if (cameraKey) void AsyncStorage.setItem(cameraKey, JSON.stringify(next)).catch(() => {});
    }
  }, [cameraKey, position, scale]);

  const withZoom = useCallback((base: Camera, zoom: number) => {
    const next = clamp(zoom, Math.min(0.06, fit(viewWidth).zoom), 2.8);
    const ratio = next / base.zoom;
    return limit({ zoom: next, x: viewWidth / 2 - (viewWidth / 2 - base.x) * ratio,
      y: canvasHeight / 2 - (canvasHeight / 2 - base.y) * ratio });
  }, [canvasHeight, fit, limit, viewWidth]);

  function onLayout(event: LayoutChangeEvent) {
    const width = event.nativeEvent.layout.width;
    if (width <= 16) return;
    setViewWidth(width);
    setCanvasHeight(event.nativeEvent.layout.height);
  }

  useEffect(() => {
    if (!viewWidth) return;
    let active = true;
    const restore = async () => {
      let restored: Camera | undefined;
      if (cameraKey) {
        try {
          const raw = await AsyncStorage.getItem(cameraKey);
          const parsed = raw ? JSON.parse(raw) : null;
          if (parsed && Number.isFinite(parsed.x) && Number.isFinite(parsed.y) && parsed.zoom > 0 && parsed.zoom <= 2.8) restored = parsed;
        } catch { /* Use the fitted view when storage is unavailable. */ }
      }
      if (active) {
        const next = restored ? limit(restored) : fit(viewWidth);
        apply(next, false);
        setCamera(next);
      }
    };
    void restore();
    return () => { active = false; };
  }, [apply, cameraKey, fit, limit, viewWidth]);

  useEffect(() => {
    if (!focus || !viewWidth) return;
    const frame = requestAnimationFrame(() => {
      apply(limit({ zoom: 1, x: viewWidth / 2 - focus.x, y: canvasHeight / 2 - focus.y }), true);
    });
    return () => cancelAnimationFrame(frame);
  }, [apply, canvasHeight, focus, limit, viewWidth]);

  const beginPan = useCallback(() => {
    gesture.current = { camera, distance: 0, last: camera };
  }, [camera]);
  const movePan = useCallback<NonNullable<Parameters<typeof PanResponder.create>[0]['onPanResponderMove']>>((event, state) => {
    const active = gesture.current;
    if (!active) return;
    const [first, second] = event.nativeEvent.touches;
    if (first && second) {
      const distance = Math.hypot(first.pageX - second.pageX, first.pageY - second.pageY);
      if (!active.distance) { active.distance = distance; active.camera = active.last; }
      active.last = withZoom(active.camera, active.camera.zoom * distance / Math.max(1, active.distance));
    } else if (!active.distance) {
      active.last = limit({ ...active.camera, x: active.camera.x + state.dx, y: active.camera.y + state.dy });
    }
    apply(active.last, false);
  }, [apply, limit, withZoom]);
  const endPan = useCallback(() => {
    if (gesture.current) apply(gesture.current.last, true);
    gesture.current = null;
  }, [apply]);
  const cancelPan = useCallback(() => {
    apply(camera, false);
    gesture.current = null;
  }, [apply, camera]);
  // PanResponder registers these callbacks. They read gesture refs only after a touch event.
  // eslint-disable-next-line react-hooks/refs
  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponderCapture: (event) => event.nativeEvent.touches.length > 1,
    onMoveShouldSetPanResponder: (_, state) => Math.abs(state.dx) + Math.abs(state.dy) > 4,
    onPanResponderGrant: beginPan,
    onPanResponderMove: movePan,
    onPanResponderRelease: endPan,
    onPanResponderTerminate: cancelPan,
  }), [beginPan, cancelPan, endPan, movePan]);

  return <View style={styles.root}>
    <View style={[styles.viewport, { borderColor: colors.border, backgroundColor: colors.surface }]} onLayout={onLayout}
      onTouchStart={() => onGesture?.(true)} onTouchEnd={() => onGesture?.(false)} onTouchCancel={() => onGesture?.(false)}
      {...pan.panHandlers}>
      {viewWidth > 0 && <Animated.View style={[styles.world, { width: layout.width, height: layout.height,
        transform: [...position.getTranslateTransform(), { scale }], backgroundColor: colors.background }]}>
        {grid && <Svg width={layout.width} height={layout.height} style={StyleSheet.absoluteFill} pointerEvents="none">
          <Defs><Pattern id="floor-grid" width={40} height={40} patternUnits="userSpaceOnUse">
            <Circle cx={2} cy={2} r={1.5} fill={colors.muted} opacity={0.45} />
          </Pattern></Defs>
          <Rect width={layout.width} height={layout.height} fill="url(#floor-grid)" />
        </Svg>}
        {containers?.map((section) => <View key={section.id} pointerEvents="none" style={{ position: 'absolute',
          left: section.x, top: section.y, width: section.width, height: section.height, borderWidth: 2, borderColor: colors.border }}>
          <Text style={[styles.label, { margin: 8, color: colors.muted }]}>{section.title}</Text>
        </View>)}
        {layout.elements.map((element) => <View key={element.id} style={{ position: 'absolute',
          opacity: dimmed?.has(element.id) ? 0.32 : 1, left: element.x * layout.width - element.width / 2, top: element.y * layout.height - element.height / 2 }}>
          <SessionGlyph element={element} selected={element.id === selected || !!selection?.has(element.id)} detail={camera.zoom > 0.67}
            live={element.tableKey ? live?.get(element.tableKey) : undefined} editable={!!editing && !locked?.has(element.id)}
            zoom={camera.zoom} now={now} onSelect={onSelect} onMove={onMove} />
        </View>)}
      </Animated.View>}
    </View>
    <View style={styles.controls}>
      <Button title="+" accessibilityLabel="Zoom in" variant="secondary" onPress={() => apply(withZoom(camera, camera.zoom * 1.3), true)} />
      <Button title={Math.round(camera.zoom * 100) + '%'} accessibilityLabel="Reset zoom" variant="quiet" onPress={() => apply({ zoom: 1, x: (viewWidth - layout.width) / 2, y: (canvasHeight - layout.height) / 2 }, true)} />
      <Button title="−" accessibilityLabel="Zoom out" variant="secondary" onPress={() => apply(withZoom(camera, camera.zoom / 1.3), true)} />
      <Button title="Fit" accessibilityLabel="Fit layout to screen" variant="quiet" onPress={() => apply(fit(viewWidth), true)} />
    </View>
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, gap: spacing.xs },
  viewport: { flex: 1, borderRadius: 14, borderWidth: 1, overflow: 'hidden' },
  world: { position: 'absolute', top: 0, left: 0, transformOrigin: 'top left' },
  fill: { flex: 1 },
  caption: { flex: 1, paddingHorizontal: 13, justifyContent: 'center', alignItems: 'center' },
  label: { fontFamily: fonts.heading, fontSize: 20 },
  line: { fontFamily: fonts.label, fontSize: 13, lineHeight: 17 },
  controls: { position: 'absolute', right: spacing.sm, bottom: spacing.sm, gap: spacing.xs },
});
