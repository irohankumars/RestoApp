import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';

import { Button, Copy, Heading, Panel, Screen } from '../../components/ui';
import { formatPrice } from '../../services/menu.service';
import { customerMenuService } from '../../services/qr.service';
import { useLocalData } from '../management/data';
import { Chips, Input, LoadState, Thumbnail } from '../management/ui';
import { Status } from '../operations/OperationStatus';

export function CustomerMenuScreen() {
  const { token } = useLocalSearchParams<{ token?: string }>();
  const load = useCallback(() => customerMenuService.menu(token ?? ''), [token]);
  const { data, error, reload } = useLocalData(load);
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const router = useRouter();
  const back = () => router.navigate('/qr-menu');
  if (!data) return <Screen tabbed><LoadState error={error} retry={reload} />
    <Button title="Back to QR menu" variant="quiet" onPress={back} /></Screen>;
  const query = search.trim().toLowerCase();
  const foods = data.foods.filter((item) => (!category || item.category_id === category)
    && (item.name + ' ' + item.description).toLowerCase().includes(query));
  return <Screen tabbed>
    <Thumbnail name={data.restaurant.logo} />
    <Heading title={data.restaurant.name} description="Local menu preview" />
    <Input label="Search dishes" value={search} onChangeText={setSearch} />
    <Chips label="Categories" value={category} onChange={setCategory} choices={[
      { value: '', label: 'All dishes' }, ...data.categories.map((item) => ({ value: item.id, label: item.name })),
    ]} />
    {!foods.length && <Copy kind="muted">No matching dishes.</Copy>}
    {foods.map((item) => <Panel key={item.id}>
      <Thumbnail name={item.image} />
      <Copy kind="heading">{item.name}</Copy>
      <Copy>{formatPrice(item.price_paise)}</Copy>
      {!!item.description && <Copy kind="muted">{item.description}</Copy>}
      <Status label={item.available ? 'Available' : 'Unavailable'} />
    </Panel>)}
    <Button title="Back to QR menu" variant="quiet" onPress={back} />
  </Screen>;
}
