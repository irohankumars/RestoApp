import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import { Button, Copy, Heading, Screen } from '../../src/components/ui';
import { email as emailSchema, useAction } from '../../src/features/forms';
import { remoteAuth } from '../../src/lib/remote-session';
import { SupabaseRequestError } from '../../src/services/staging-auth.service';

const cooldown = 60;

export default function VerifyEmail() {
  const router = useRouter();
  const { email, source } = useLocalSearchParams<{ email?: string; source?: string }>();
  const fromLogin = source === 'login';
  const action = useAction();
  const [now, setNow] = useState(Date.now);
  const [retryAt, setRetryAt] = useState(() => fromLogin ? 0 : Date.now() + cooldown * 1000);
  const [accepted, setAccepted] = useState(false);
  const remaining = Math.max(0, Math.ceil((retryAt - now) / 1000));
  const address = emailSchema.safeParse(email);
  useEffect(() => {
    if (!remaining) return;
    const timer = setTimeout(() => setNow(Date.now()), 1000);
    return () => clearTimeout(timer);
  }, [remaining]);

  return <Screen header>
    <Heading title="Check your email" description={fromLogin
      ? 'Confirm your email before signing in. You can request another verification email below.'
      : "We've sent a verification link to your registered email address. Confirm your email, then return to RestoApp to sign in."} />
    {address.success && <Copy kind="label">{address.data}</Copy>}
    <Button title="Continue to sign in" disabled={action.busy} onPress={() => router.replace({
      pathname: '/login', params: address.success ? { email: address.data } : {},
    })} />
    {address.success && <Button variant="secondary" loading={action.busy} disabled={remaining > 0}
      title={remaining ? 'Resend in ' + remaining + 's' : 'Resend confirmation email'}
      onPress={() => void action.run(async () => {
        if (Date.now() < retryAt) return;
        setAccepted(false);
        try {
          await remoteAuth().resendSignup(address.data);
          setRetryAt(Date.now() + cooldown * 1000);
          setAccepted(true);
        } catch (error) {
          if (error instanceof SupabaseRequestError && (error.status === 429 || error.code === 'over_email_send_rate_limit')) {
            setRetryAt(Date.now() + Math.max(cooldown, error.retryAfter ?? 0) * 1000);
            throw new Error('Please wait before requesting another confirmation email.');
          }
          throw new Error('Could not request a confirmation email. Try again shortly.');
        }
      })} />}
    {!fromLogin && <Button title="Change email address" variant="quiet" disabled={action.busy} onPress={() => router.replace('/register')} />}
    {accepted && <Copy>Request accepted. Check your inbox for a confirmation link.</Copy>}
    {!!action.error && <Copy kind="error">{action.error}</Copy>}
  </Screen>;
}
