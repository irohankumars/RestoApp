import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { remoteAuth } from '../../src/lib/remote-session';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { Button, Copy, Field, Heading, Screen } from '../../src/components/ui';
import { email, emailInput, useAction } from '../../src/features/forms';

const schema = z.object({ email });
let nextRecoveryRequest = 0;

export default function ForgotPassword() {
  const router = useRouter();
  const [submitted, setSubmitted] = useState(false);
  const { control, handleSubmit } = useForm({ resolver: zodResolver(schema), defaultValues: { email: '' } });
  const action = useAction();
  const submit = handleSubmit(({ email }) => action.run(async () => {
    if (Date.now() < nextRecoveryRequest) {
      throw new Error('Wait a minute before requesting another recovery link.');
    }
    nextRecoveryRequest = Date.now() + 60_000;
    await remoteAuth().requestRecovery(email, 'https://restoapp-staging.pages.dev/auth/reset-password');
    setSubmitted(true);
  }));

  return <Screen header>
    <Heading title={submitted ? 'Check your email' : 'Forgot your password?'} description={submitted
      ? 'If an account exists, you will receive a recovery link.'
      : 'Enter the email address for your account.'} />
    {submitted ? <Button title="Back to sign in" onPress={() => router.dismissTo('/login')} /> : <>
      <Field control={control} name="email" label="Email" {...emailInput} />
      {!!action.error && <Copy kind="error">{action.error}</Copy>}
      <Button title="Send recovery link" loading={action.busy} onPress={() => void submit()} />
    </>}
  </Screen>;
}
