import { safeErrorMessage } from '../../src/lib/errors';
import { zodResolver } from '@hookform/resolvers/zod';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { Button, Copy, Field, Heading, Screen } from '../../src/components/ui';
import { confirmPassword, email, emailInput, password } from '../../src/features/forms';
import { useAuth } from '../../src/lib/auth';

const schema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name.').max(100),
  email, password, confirmPassword: z.string(),
}).refine((value) => value.password === value.confirmPassword, confirmPassword);

type State = { phase: 'idle' | 'validating' | 'submitting' | 'awaiting' | 'completed' }
  | { phase: 'failed'; message: string };

export default function Register() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();
  const { register } = useAuth();
  const locked = useRef(false);
  const [state, setState] = useState<State>({ phase: 'idle' });
  const { control, handleSubmit } = useForm({
    resolver: zodResolver(schema), defaultValues: { fullName: '', email: params.email ?? '', password: '', confirmPassword: '' },
  });

  async function submit() {
    if (locked.current) return;
    locked.current = true;
    setState({ phase: 'validating' });
    try {
      await handleSubmit(async (values) => {
        setState({ phase: 'submitting' });
        if (await register(values)) {
          setState({ phase: 'awaiting' });
          router.replace({ pathname: '/verify-email', params: { email: values.email } });
        } else {
          setState({ phase: 'completed' });
        }
      }, () => {
        locked.current = false;
        setState({ phase: 'failed', message: 'Check the highlighted fields and try again.' });
      })();
    } catch (error) {
      locked.current = false;
      setState({ phase: 'failed', message: safeErrorMessage(error, 'save') });
    }
  }
  const busy = state.phase === 'validating' || state.phase === 'submitting';
  if (state.phase === 'awaiting' || state.phase === 'completed') {
    return <Screen header><Heading title={state.phase === 'awaiting' ? 'Check your email' : 'Account ready'} /></Screen>;
  }

  return <Screen header>
    <Heading title="Create an owner account" description="Set up your restaurant after creating your account." />
    <Field control={control} name="fullName" label="Full name" autoCapitalize="words" autoComplete="name" />
    <Field control={control} name="email" label="Email" {...emailInput} />
    <Field control={control} name="password" label="Password" secureTextEntry autoComplete="new-password" />
    <Field control={control} name="confirmPassword" label="Confirm password" secureTextEntry autoComplete="new-password" />
    {state.phase === 'failed' && <Copy kind="error">{state.message}</Copy>}
    {busy && <Copy>Creating account...</Copy>}
    <Button title={busy ? 'Creating account...' : 'Create Account'} onPress={() => void submit()} loading={busy} />
  </Screen>;
}
