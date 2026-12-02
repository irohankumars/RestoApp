import { safeErrorMessage } from '../../lib/errors';
import { useCallback, useMemo, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { Button, Copy, Heading, Panel, Screen } from '../../components/ui';
import { localQrMatrix, saveLocalQr, shareLocalQr } from '../../services/qr-image.service';
import { remoteAuth, requireRemoteSession } from '../../lib/remote-session';
import { useAuth } from '../../lib/auth';
import { qrPayload } from '../../lib/qr';
import { qrColors } from '../../theme/theme';
import { useAction } from '../forms';
import { useLocalData } from '../management/data';
import { LoadState } from '../management/ui';

function QRImage({ token }: { token: string }) {
  const { path, size } = useMemo(() => {
    const matrix = localQrMatrix(token);
    const runs: string[] = [];
    matrix.data.forEach((bit, index) => {
      if (bit) runs.push('M' + (index % matrix.size + 4) + ' ' + (Math.floor(index / matrix.size) + 4) + 'h1v1h-1z');
    });
    return { path: runs.join(''), size: matrix.size + 8 };
  }, [token]);
  return <View accessible accessibilityRole="image" accessibilityLabel="Universal restaurant QR code" style={styles.qr}>
    <Svg width={244} height={244} viewBox={'0 0 ' + size + ' ' + size}>
      <Rect width={size} height={size} fill={qrColors.background} /><Path d={path} fill={qrColors.ink} />
    </Svg>
  </View>;
}

export function QRMenuScreen() {
  const id = useAuth().workspace?.data?.membership?.restaurant.id;
  const load = useCallback(async () => {
    if (!id) throw new Error('No active restaurant workspace.');
    const token = await remoteAuth().menuToken(await requireRemoteSession(), id);
    return { id, token };
  }, [id]);
  const { data, error, reload } = useLocalData(load);
  const action = useAction();
  const [saved, setSaved] = useState(false);
  if (!data) return <Screen tabbed><LoadState error={error} retry={reload} /></Screen>;
  let publicUrl: string | undefined;
  let configurationError = '';
  try { publicUrl = qrPayload(data.token); }
  catch (cause) { configurationError = safeErrorMessage(cause, 'load'); }
  return <Screen tabbed>
    <Heading title="Restaurant QR menu" description="One stable code for every table." />
    <Panel>
      {publicUrl && <QRImage token={data.token} />}
      {!!configurationError && <Copy kind="attention">{configurationError}</Copy>}
      <Button title="Preview read-only menu" disabled={!publicUrl || action.busy}
        onPress={() => void action.run(async () => { if (publicUrl) await Linking.openURL(publicUrl); })} />
      <Button title="Save print-ready PNG" variant="secondary" disabled={action.busy || !publicUrl} onPress={() => void action.run(async () => {
        saveLocalQr(data.token, data.id);
        setSaved(true);
      })} />
      <Button title="Share PNG" variant="secondary" disabled={action.busy || !publicUrl}
        onPress={() => void action.run(() => shareLocalQr(data.token, data.id))} />
      {saved && <Copy>PNG saved to RestoApp documents.</Copy>}
    </Panel>
    <Copy kind="muted">Menu changes appear automatically when customers open this QR link.</Copy>
    {!!(error || action.error) && <Copy kind="error">{action.error || error}</Copy>}
  </Screen>;
}
const styles = StyleSheet.create({ qr: { alignSelf: 'center' } });
