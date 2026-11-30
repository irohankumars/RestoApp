import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking } from 'react-native';

import { Button, Copy, Heading, Screen } from '../../src/components/ui';
import { useAuth } from '../../src/lib/auth';
import { qrPayload } from '../../src/lib/qr';
import { remoteAuth, requireRemoteSession } from '../../src/lib/remote-session';
import { useAction } from '../../src/features/forms';

export default function PublicMenuPreview() {
  const action = useAction();
  const restaurant = useAuth().workspace?.data?.membership?.restaurant.id;
  const { token } = useLocalSearchParams<{ token?: string }>();
  const [opened, setOpened] = useState(false);
  return <Screen header>
    <Heading title="Customer menu" />
    <Button title={opened ? 'Open menu again' : 'Open customer menu'} loading={action.busy} onPress={() => void action.run(async () => {
      if (!restaurant) throw new Error('No active restaurant workspace.');
      const permanent = await remoteAuth().menuToken(await requireRemoteSession(), restaurant);
      if (token && token !== permanent) throw new Error('This menu link does not belong to your workspace.');
      await Linking.openURL(qrPayload(permanent));
      setOpened(true);
    })} />
    {!!action.error && <Copy kind="error">{action.error}</Copy>}
  </Screen>;
}
