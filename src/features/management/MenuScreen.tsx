import { useLocalSearchParams, useRouter } from 'expo-router';
import { Utensils } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { EmptyState } from '../../components/EmptyState';
import { Button, Copy, Heading, Panel, Screen } from '../../components/ui';
import type { Category } from '../../lib/management';
import { filterFoods, foodStatus, formatPrice } from '../../lib/menu-display';
import { remoteMenuService as menuService, type MenuFood } from '../../services/remote-menu.service';
import { restaurantLogoUrl } from '../../services/restaurant-logo.service';
import { useAuth } from '../../lib/auth';
import { spacing } from '../../theme/theme';
import { useAction } from '../forms';
import { commit, useLocalData } from './data';
import { CategoriesSheet, CategoryEditor, FoodEditor } from './MenuEditors';
import { Chips, confirmAction, Input, LoadState, Reorder, Thumbnail, Toggle } from './ui';

const statuses = { available: 'Available', unavailable: 'Unavailable', inactive: 'Inactive' } as const;

function FoodRow({ food, category, open, moveUp, moveDown }: {
  food: MenuFood; category: string; open: () => void; moveUp: boolean; moveDown: boolean;
}) {
  const restaurant = useAuth().workspace?.data?.membership?.restaurant.id;
  const loadImage = useCallback(async () => restaurant && food.image
    ? restaurantLogoUrl(restaurant, food.image) : undefined, [restaurant, food.image]);
  const image = useLocalData(loadImage).data;
  const action = useAction();
  const status = foodStatus(food);
  return <Panel>
    <View style={styles.row}>
      <Thumbnail name={null} uri={image} />
      <View style={styles.labels}>
        <Copy kind="heading">{food.name}</Copy>
        <Copy kind="muted">{category + ' · ' + formatPrice(food.price_paise)}</Copy>
      </View>
    </View>
    {!!food.description && <Copy>{food.description}</Copy>}
    <Toggle label={statuses[status]} value={status === 'available'} disabled={status === 'inactive' || action.busy}
      onChange={(next) => void action.run(() => commit(() => menuService.setAvailability(food.id, next)))} />
    {!!action.error && <Copy kind="error">{action.error}</Copy>}
    <Button title="Edit item" variant="secondary" onPress={open} disabled={action.busy} />
    <Button title="Delete item" variant="danger" disabled={action.busy} onPress={() =>
      confirmAction('Delete this item?', 'It will disappear from the menu. Past orders will keep the item.', 'Delete',
        () => void action.run(() => commit(() => menuService.removeFood(food.id))))} />
    {(moveUp || moveDown) && <Reorder disabled={action.busy}
      up={moveUp ? () => void action.run(() => commit(() => menuService.moveFood(food.id, -1))) : undefined}
      down={moveDown ? () => void action.run(() => commit(() => menuService.moveFood(food.id, 1))) : undefined} />}
  </Panel>;
}

export function MenuScreen() {
  const { data, error, reload } = useLocalData(menuService.list);
  const { add, view } = useLocalSearchParams<{ add?: string; view?: string }>();
  const router = useRouter();
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [categoryEditor, setCategoryEditor] = useState<Category | null>();
  const [editor, setEditor] = useState<MenuFood | null>();
  if (!data) return <LoadState error={error} retry={reload} />;

  const selected = data.categories.some((entry) => entry.id === category) ? category : '';
  const filter = status === 'available' || status === 'unavailable' || status === 'inactive' ? status : undefined;
  const visible = new Set(filterFoods(data.foods, { search, category: selected, status: filter }).map((food) => food.id));
  const foods = data.foods.filter((food) => visible.has(food.id));
  const categoryNames = new Map(data.categories.map((entry) => [entry.id, entry.name]));
  const quickAdd = add === 'food';
  const closeFood = () => { setEditor(undefined); if (add) router.setParams({ add: '' }); };
  const closeCategory = () => { setCategoryEditor(undefined); if (add) router.setParams({ add: '' }); };

  return <Screen tabbed>
    <Button title="Offers & Promotions" variant="secondary" onPress={() => router.push('/offers')} />
    <Heading title={view === 'availability' ? 'Food availability' : 'Restaurant menu'}
      description="Manage categories, prices, and what is available to serve." />
    {!!error && <Copy kind="error">{error}</Copy>}
    <View style={styles.actions}>
      <Button title="Add food item" disabled={!data.categories.length} onPress={() => setEditor(null)} />
      <Button title="Manage categories" variant="secondary" onPress={() => setCategoriesOpen(true)} />
    </View>
    {!!data.categories.length && <>
      <Input label="Search food" value={search} onChangeText={setSearch} placeholder="Name or description" />
      <Chips label="Category" value={selected} onChange={setCategory} choices={[
        { value: '', label: 'All categories' }, ...data.categories.map((entry) => ({ value: entry.id, label: entry.name })),
      ]} />
      <Chips label="Availability" value={status} onChange={setStatus} choices={[
        { value: '', label: 'All statuses' }, ...Object.entries(statuses).map(([value, label]) => ({ value, label })),
      ]} />
    </>}
    {!foods.length && <EmptyState icon={Utensils} title={data.categories.length ? 'No matching food items' : 'Add a menu category'}
      description={data.categories.length ? 'Add an item or adjust your search and filters.' : 'Create a category before adding your first food item.'} />}
    {foods.map((food) => {
      const siblings = data.foods.filter((entry) => entry.category_id === food.category_id);
      const index = siblings.findIndex((entry) => entry.id === food.id);
      return <FoodRow key={food.id} food={food} category={categoryNames.get(food.category_id) ?? ''}
        open={() => setEditor(food)} moveUp={index > 0} moveDown={index < siblings.length - 1} />;
    })}
    {categoriesOpen && <CategoriesSheet categories={data.categories} foods={data.foods}
      close={() => setCategoriesOpen(false)} edit={(value) => { setCategoriesOpen(false); setCategoryEditor(value); }} />}
    {(categoryEditor !== undefined || (quickAdd && !data.categories.length)) &&
      <CategoryEditor category={categoryEditor ?? null} close={closeCategory} />}
    {(editor !== undefined || (quickAdd && !!data.categories.length)) &&
      <FoodEditor food={editor ?? null} categories={data.categories} preferred={selected} close={closeFood} />}
  </Screen>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  labels: { flex: 1, gap: 2 },
  actions: { gap: spacing.sm },
});
