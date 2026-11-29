import { useLocalSearchParams, useRouter } from 'expo-router';

import { EmptyState } from '../../../src/components/EmptyState';
import { Button, Heading, Screen } from '../../../src/components/ui';
import { moreModules } from '../../../src/features/navigation';

export default function ModulePlaceholder() {
  const { module: id } = useLocalSearchParams();
  const router = useRouter();
  const module = moreModules.find((entry) => entry.id === id);

  return <Screen tabbed>
    <Heading title={module?.label ?? 'Section unavailable'} description={module?.description} />
    {module && <EmptyState icon={module.icon} title={'Coming in Part ' + module.part}
      description="This tool will become available in a later development phase." />}
    <Button title="Back to settings" variant="secondary" onPress={() => router.navigate('/settings')} />
  </Screen>;
}
