import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { Button, Field, Heading, Screen } from '../../src/components/ui';
import { email, emailInput } from '../../src/features/forms';

const schema = z.object({ email });

export default function ForgotPassword() {
  const router = useRouter();
  const [submitted, setSubmitted] = useState(false);
  const { control, handleSubmit } = useForm({ resolver: zodResolver(schema), defaultValues: { email: '' } });
  const submit = handleSubmit(() => setSubmitted(true));

  return <Screen header>
    <Heading title={submitted ? 'Recovery preview complete' : 'Forgot your password?'} description={submitted
      ? 'The recovery request was simulated. No email was sent and no password was changed.'
      : 'Enter an email to try the recovery flow in this local development build.'} />
    {submitted ? <Button title="Back to sign in" onPress={() => router.dismissTo('/login')} /> : <>
      <Field control={control} name="email" label="Email" {...emailInput} />
      <Button title="Simulate recovery request" onPress={() => void submit()} />
    </>}
  </Screen>;
}
