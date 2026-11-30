import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';

import { Button, Copy, Heading, Screen } from '../src/components/ui';
import { useAction } from '../src/features/forms';
import { Input } from '../src/features/management/ui';
import { useAuth } from '../src/lib/auth';
import { remoteAuth } from '../src/lib/remote-session';
import type { StagingSession } from '../src/services/staging-auth.service';

export default function ResetPassword() {
  const { token_hash: token } = useLocalSearchParams<{ token_hash?: string }>();
  const router = useRouter();
  const auth = useAuth();
  const action = useAction();
  const verified = useRef<StagingSession | undefined>(undefined);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [updated, setUpdated] = useState(false);
  return <Screen>
    <Heading title="Reset password" />
    {!token && !updated && <Copy kind="error">This recovery link is missing or expired. Request a new one from sign in.</Copy>}
    {!!action.error && <Copy kind="error">{action.error}</Copy>}
    {updated ? <Button title="Return to sign in" onPress={() => void action.run(async () => {
      if (auth.session) await auth.signOut();
      router.replace('/login');
    })} /> : !!token && <>
      <Input label="New password" value={password} onChangeText={setPassword} secureTextEntry />
      <Input label="Confirm password" value={confirmation} onChangeText={setConfirmation} secureTextEntry />
      <Button title="Update password" loading={action.busy} onPress={() => void action.run(async () => {
        if (password.length < 8 || password.length > 72 || password !== confirmation) {
          throw new Error('Enter matching passwords between 8 and 72 characters.');
        }
        const client = remoteAuth();
        if (!verified.current) {
          try { verified.current = await client.verifyRecovery(token); }
          catch { throw new Error('Could not verify the recovery link. Check your connection or request a new link.'); }
        }
        await client.updateRecoveredPassword(verified.current, password);
        const recovery = verified.current;
        verified.current = undefined;
        setUpdated(true);
        await client.signOut(recovery);
      })} />
    </>}
  </Screen>;
}
