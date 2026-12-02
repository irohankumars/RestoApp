import { zodResolver } from '@hookform/resolvers/zod';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { Button, ErrorState, Field, Heading, Screen } from '../../src/components/ui';
import { email, emailInput, useAction } from '../../src/features/forms';
import { useAuth } from '../../src/lib/auth';
import { SupabaseRequestError } from '../../src/services/staging-auth.service';

const schema = z.object({ email, password: z.string().min(1, 'Enter your password.') });

export default function Login() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();
  const action = useAction();
  const [unverifiedEmail, setUnverifiedEmail] = useState<string>();
  const { login } = useAuth();
  const { control, handleSubmit } = useForm({
    resolver: zodResolver(schema), defaultValues: { email: params.email ?? '', password: '' },
  });

  const submit = handleSubmit((values) => action.run(async () => {
    setUnverifiedEmail(undefined);
    try {
      await login(values);
    } catch (error) {
      if (error instanceof SupabaseRequestError && error.code === 'email_not_confirmed') {
        setUnverifiedEmail(values.email);
      }
      throw error;
    }
  }));

  return <Screen header>
    <Heading title="Sign in" description="Open your restaurant workspace." />
    <Field control={control} name="email" label="Email" {...emailInput} />
    <Field control={control} name="password" label="Password" secureTextEntry autoComplete="current-password" />
    {action.error && <ErrorState message={action.error} retry={() => void submit()} />}
    <Button title="Sign in" onPress={() => void submit()} loading={action.busy} />
    {unverifiedEmail && <Button title="Resend Verification Email" variant="secondary" disabled={action.busy}
      onPress={() => router.replace({ pathname: '/verify-email', params: { email: unverifiedEmail, source: 'login' } })} />}
    <Button title="Forgot password?" variant="quiet" onPress={() => router.push('/forgot-password')} disabled={action.busy} />
  </Screen>;
}

