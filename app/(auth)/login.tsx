import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { Button, Copy, Field, Heading, Screen } from '../../src/components/ui';
import { email, emailInput, useAction } from '../../src/features/forms';
import { useAuth } from '../../src/lib/auth';
import { authStage, traceAuth } from '../../src/lib/auth-trace';

const schema = z.object({ email, password: z.string().min(1, 'Enter your password.') });

export default function Login() {
  const router = useRouter();
  const action = useAction();
  const { login } = useAuth();
  const { control, handleSubmit } = useForm({
    resolver: zodResolver(schema), defaultValues: { email: '', password: '' },
  });

  function submit() {
    const started = Date.now();
    return handleSubmit((values) => {
      authStage('form validation', 'ok', started);
      return action.run(() => traceAuth('login action', () => login(values)));
    }, () => authStage('form validation', 'failed', started))();
  }

  return <Screen header>
    <Heading title="Sign in" description="Open your restaurant workspace." />
    <Field control={control} name="email" label="Email" {...emailInput} />
    <Field control={control} name="password" label="Password" secureTextEntry autoComplete="current-password" />
    {action.error && <Copy kind="error">{action.error}</Copy>}
    <Button title="Sign in" onPress={() => void submit()} loading={action.busy} />
    <Button title="Forgot password?" variant="quiet" onPress={() => router.push('/forgot-password')} disabled={action.busy} />
  </Screen>;
}

