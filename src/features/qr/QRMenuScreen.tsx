import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { Button, Copy, Heading, Panel, Screen } from '../../components/ui';
import { localQrMatrix, saveLocalQr, shareLocalQr } from '../../services/qr-image.service';
import { qrCodeService } from '../../services/qr.service';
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
  const { data, error, reload } = useLocalData(qrCodeService.getOrCreate);
  const action = useAction();
  const [saved, setSaved] = useState(false);
  const router = useRouter();
  if (!data) return <Screen tabbed><LoadState error={error} retry={reload} /></Screen>;
  return <Screen tabbed>
    <Heading title="Restaurant QR menu" description="One stable code for every table." />
    <Panel>
      <QRImage token={data.token} />
      <Button title="Preview read-only menu" onPress={() => router.navigate({ pathname: '/local-menu', params: { token: data.token } })} />
      <Button title="Save print-ready PNG" variant="secondary" disabled={action.busy} onPress={() => void action.run(async () => {
        saveLocalQr(data.token, data.id);
        setSaved(true);
      })} />
      <Button title="Share PNG" variant="secondary" disabled={action.busy}
        onPress={() => void action.run(() => shareLocalQr(data.token, data.id))} />
      {saved && <Copy>PNG saved to RestoApp documents.</Copy>}
    </Panel>
    <Copy kind="muted">This development code opens a local preview. Public website access will be available after hosting is configured.</Copy>
    {!!(error || action.error) && <Copy kind="error">{action.error || error}</Copy>}
  </Screen>;
}
const styles = StyleSheet.create({ qr: { alignSelf: 'center' } });
