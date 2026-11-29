import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { Button, Copy, Field, Heading, Screen } from '../src/components/ui';
import { useAction } from '../src/features/forms';
import { useAuth } from '../src/lib/auth';
import { restaurantService } from '../src/services/restaurant.service';

const schema = z.object({
  name: z.string().trim().min(2, 'Enter your restaurant name.').max(100),
  type: z.string().trim().min(2, 'Enter a restaurant type.').max(60),
  phone: z.string().trim().max(30).refine((value) => !value || /^[+\d(). -]{5,30}$/.test(value),
    'Enter a valid contact number.'),
  address: z.string().trim().max(250),
});

export default function Setup() {
  const { reloadWorkspace, signOut } = useAuth();
  const action = useAction();
  const { control, handleSubmit } = useForm({
    resolver: zodResolver(schema), defaultValues: { name: '', type: '', phone: '', address: '' },
  });

  const submit = handleSubmit((values) => action.run(async () => {
    await restaurantService.create(values);
    reloadWorkspace();
  }));

  return <Screen>
    <Heading title="Set up your restaurant" description="Start with the basics. Your workspace is saved on this device." />
    <Field control={control} name="name" label="Restaurant name" autoCapitalize="words" maxLength={100} />
    <Field control={control} name="type" label="Restaurant type" placeholder="Cafe, bistro, or quick service" maxLength={60} />
    <Field control={control} name="phone" label="Contact number (optional)" keyboardType="phone-pad" autoComplete="tel" maxLength={30} />
    <Field control={control} name="address" label="Restaurant address (optional)" autoComplete="street-address" multiline maxLength={250} />
    {action.error && <Copy kind="error">{action.error}</Copy>}
    <Button title="Create workspace" loading={action.busy} onPress={() => void submit()} />
    <Button title="Log out" variant="quiet" disabled={action.busy} onPress={() => void action.run(signOut)} />
  </Screen>;
}

