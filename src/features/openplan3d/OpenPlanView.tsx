import { useCallback, useEffect, useRef } from 'react';
import { StyleSheet } from 'react-native';
import WebView, { type WebViewMessageEvent } from 'react-native-webview';

import { useTheme } from '../../theme/theme';
import { planMessage, type PlanDocument } from './document';
import html from './editor.bundle.json';

export type MapTable = { id: string; name: string; seats: number; sectionId: string; status?: string; info?: string; dimmed?: boolean };
type Section = { id: string; name: string };
type Props = {
  mode: 'edit' | 'published';
  document?: PlanDocument;
  tables: MapTable[];
  sections: Section[];
  focusTable?: string;
  onChange?: (document: PlanDocument) => void;
  onLeave?: (document?: PlanDocument) => void;
  onPublish?: (document: PlanDocument) => void;
  onTable?: (id: string) => void;
  status?: string;
};

const source = { html, baseUrl: 'https://floor.restoapp.invalid/' };
const originWhitelist = ['https://floor.restoapp.invalid', 'about:blank'];

export function OpenPlanView({ mode, document, tables, sections, focusTable, status, onChange, onLeave, onPublish, onTable }: Props) {
  const web = useRef<WebView>(null);
  const ready = useRef(false);
  const { mode: theme, colors } = useTheme();
  const dark = theme === 'dark';

  const send = useCallback((message: object) => {
    const payload = JSON.stringify(JSON.stringify(message)).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
    web.current?.injectJavaScript('window.restoFloorReceive?.(' + payload + '); true;');
  }, []);

  useEffect(() => {
    if (ready.current) send({ type: 'live', tables, dark });
  }, [dark, send, tables]);

  useEffect(() => {
    if (ready.current && status !== undefined) send({ type: 'save-status', text: status });
  }, [send, status]);

  useEffect(() => {
    if (ready.current && focusTable) send({ type: 'focus-table', id: focusTable });
  }, [focusTable, send]);

  function receive(event: WebViewMessageEvent) {
    const raw = event.nativeEvent.data;
    if (raw.length > 1_500_000) return;
    let value: unknown;
    try { value = JSON.parse(raw); } catch { return; }
    const result = planMessage.safeParse(value);
    if (!result.success) {
      if (mode === 'edit' && value && typeof value === 'object' && 'type' in value
        && (value.type === 'change' || value.type === 'publish')) {
        send({ type: 'save-status', text: 'Invalid floor plan. Review the latest change.' });
      }
      return;
    }
    const message = result.data;
    if (message.type === 'ready') {
      ready.current = true;
      send({ type: 'init', mode, document, tables, sections, dark });
      if (status) send({ type: 'save-status', text: status });
      return;
    }
    if (mode === 'published') {
      if (message.type === 'table' && Object.values(document?.tables ?? {}).includes(message.id)) onTable?.(message.id);
      return;
    }
    if (message.type === 'change') onChange?.(message.document);
    if (message.type === 'leave') onLeave?.(message.document);
    if (message.type === 'publish') onPublish?.(message.document);
  }

  return <WebView ref={web} source={source} originWhitelist={originWhitelist} onMessage={receive}
    onShouldStartLoadWithRequest={({ url }) => url === source.baseUrl || url === 'about:blank'}
    style={[styles.fill, { backgroundColor: colors.background }]} javaScriptEnabled
    allowFileAccess={false} domStorageEnabled={false} mixedContentMode="never" setSupportMultipleWindows={false}
    bounces={false} scrollEnabled={false} />;
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
