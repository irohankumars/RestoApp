import { useRouter } from 'expo-router';

import { Button, Heading, Screen } from '../src/components/ui';

export default function NotFound() {
  const router = useRouter();
  return <Screen>
    <Heading title="Screen unavailable" description="Return to RestoApp to continue." />
    <Button title="Return to RestoApp" onPress={() => router.replace('/')} />
  </Screen>;
}
