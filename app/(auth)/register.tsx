import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { Button, Copy, Field, Heading, Screen } from '../../src/components/ui';
import { confirmPassword, email, emailInput, password, useAction } from '../../src/features/forms';
import { useAuth } from '../../src/lib/auth';

const schema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name.').max(100),
  email, password, confirmPassword: z.string(),
}).refine((value) => value.password === value.confirmPassword, confirmPassword);

export default function Register() {
  const action = useAction();
  const { register } = useAuth();
  const { control, handleSubmit } = useForm({
    resolver: zodResolver(schema), defaultValues: { fullName: '', email: '', password: '', confirmPassword: '' },
  });

  const submit = handleSubmit((values) => action.run(() => register(values)));

  return <Screen header>
    <Heading title="Create an owner account" description="Set up your restaurant after creating your account." />
    <Field control={control} name="fullName" label="Full name" autoCapitalize="words" autoComplete="name" />
    <Field control={control} name="email" label="Email" {...emailInput} />
    <Field control={control} name="password" label="Password" secureTextEntry autoComplete="new-password" />
    <Field control={control} name="confirmPassword" label="Confirm password" secureTextEntry autoComplete="new-password" />
    {action.error && <Copy kind="error">{action.error}</Copy>}
    <Button title="Create account" onPress={() => void submit()} loading={action.busy} />
  </Screen>;
}

