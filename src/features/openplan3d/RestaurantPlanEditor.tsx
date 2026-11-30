import { Alert, BackHandler } from 'react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';

import { useLocalData, commit } from '../management/data';
import { LoadState } from '../management/ui';
import { remoteFloorService as restaurantPlanService } from '../../services/remote-floor.service';
import { OpenPlanView } from './OpenPlanView';
import type { PlanDocument } from './document';

export function RestaurantPlanEditor({ leave }: { leave: () => void }) {
  const { data, error, reload } = useLocalData(restaurantPlanService.editor);
  if (!data) return <LoadState error={error} retry={reload} />;
  return <Editor key={data.draft?.id ?? data.published?.id ?? 'new'} data={data} leave={leave} />;
}

function Editor({ data, leave }: { data: Awaited<ReturnType<typeof restaurantPlanService.editor>>; leave: () => void }) {
  const expected = useRef(data.draft?.id ?? null);
  const latest = useRef<PlanDocument | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const publishing = useRef(false);
  const [status, setStatus] = useState(data.draft ? 'Draft saved' : '');
  const save = useCallback((document: PlanDocument) => {
    const action = queue.current.catch(() => {}).then(async () => {
      setStatus('Saving draft…');
      expected.current = await restaurantPlanService.saveDraft(document, expected.current);
      if (latest.current === document) latest.current = undefined;
      setStatus('Draft saved');
    });
    queue.current = action;
    return action.catch((error: unknown) => {
      setStatus(error instanceof Error ? error.message : 'Draft save failed');
      throw error;
    });
  }, []);
  const onLeave = useCallback(async (document?: PlanDocument) => {
    if (publishing.current) return;
    clearTimeout(timer.current);
    try {
      if (latest.current) await save(document ?? latest.current);
      else await queue.current;
      leave();
    } catch {
      Alert.alert('Draft could not be saved', 'The editor is open so you can retry.');
    }
  }, [leave, save]);
  useFocusEffect(useCallback(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => { void onLeave(); return true; });
    return () => back.remove();
  }, [onLeave]));
  useEffect(() => () => clearTimeout(timer.current), []);

  function change(document: PlanDocument) {
    if (publishing.current) return;
    latest.current = document;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { void save(document).catch(() => {}); }, 350);
  }

  function publish(document: PlanDocument) {
    if (publishing.current) return;
    publishing.current = true;
    clearTimeout(timer.current);
    const flush = latest.current ? save(latest.current) : queue.current;
    void flush.then(async () => {
      setStatus('Publishing…');
      await commit(() => restaurantPlanService.publish(document, expected.current));
      latest.current = undefined;
      leave();
    }).catch((cause: unknown) => {
      setStatus(cause instanceof Error ? cause.message : 'Publication failed');
      publishing.current = false;
    });
  }
  const tables = data.tables.map((table) => ({
    id: table.id, name: table.name, seats: table.seats, sectionId: table.section_id,
  }));

  return <OpenPlanView mode="edit" document={data.draft?.document ?? data.published?.document}
    tables={tables} sections={data.sections} onChange={change} onPublish={publish} onLeave={(document) => void onLeave(document)} status={status} />;
}
