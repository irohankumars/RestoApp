import { useState } from 'react';

import { Button, Copy, Panel } from '../../components/ui';
import type { Category, Food } from '../../lib/management';
import type { ImageDraft } from '../../lib/image-draft';
import { parsePrice } from '../../lib/menu-display';
import { dietaryLabels, remoteMenuService as menuService, type Dietary, type MenuFood } from '../../services/remote-menu.service';
import { uploadRestaurantLogo } from '../../services/restaurant-logo.service';
import { useAuth } from '../../lib/auth';
import { useAction } from '../forms';
import { commit } from './data';
import { Chips, confirmAction, Editor, Input, PhotoInput, Reorder, Sheet, Toggle, useSheetTransition } from './ui';

export function FoodEditor({ food, categories, preferred, close }: {
  food: MenuFood | null; categories: Category[]; preferred: string; close: () => void;
}) {
  const restaurant = useAuth().workspace?.data?.membership?.restaurant.id;
  const [name, setName] = useState(food?.name ?? '');
  const [description, setDescription] = useState(food?.description ?? '');
  const [price, setPrice] = useState(food ? (food.price_paise / 100).toFixed(2) : '');
  const [categoryId, setCategory] = useState(food?.category_id ?? (preferred || categories[0]?.id || ''));
  const [image, setImage] = useState<ImageDraft>({ name: food?.image ?? null });
  const [active, setActive] = useState(!!(food?.is_active ?? 1));
  const [dietary, setDietary] = useState<Dietary | null>(food?.dietary ?? null);
  const [search, setSearch] = useState('');
  const [custom, setCustom] = useState<string>();
  const [created, setCreated] = useState<{ id: string; label: string }>();
  const categoryAction = useAction();
  const choices = categories.map((category) => ({ label: category.name, value: category.id }));
  if (created && !choices.some((entry) => entry.value === created.id)) choices.push({ label: created.label, value: created.id });

  return <Editor title={food ? 'Edit food item' : 'Add food item'} close={close} save={() => {
    const pricePaise = parsePrice(price);
    return commit(async () => {
      if (!restaurant || !dietary) throw new Error('Choose a dietary classification.');
      if (!name.trim()) throw new Error('Enter an item name.');
      const reference = await uploadRestaurantLogo(restaurant, image);
      await menuService.saveFood(food?.id ?? null, { name, description, pricePaise, categoryId, image: reference, active, dietary });
    }, close);
  }}>
    <Input label="Item name" value={name} onChangeText={setName} maxLength={100} />
    <Input label="Description (optional)" value={description} onChangeText={setDescription} multiline maxLength={500} />
    <Input label="Display price (INR)" value={price} onChangeText={setPrice} keyboardType="decimal-pad" maxLength={10} />
    <Input label="Search categories" value={search} onChangeText={setSearch} />
    <Chips label="Category" value={categoryId} onChange={setCategory}
      choices={choices.filter(({ label, value }) => value === categoryId || label.toLowerCase().includes(search.trim().toLowerCase()))} />
    {custom === undefined ? <Button title="Add Custom Category" variant="quiet" onPress={() => setCustom('')} /> : <>
      <Input label="Custom category name" value={custom} onChangeText={setCustom} maxLength={100} />
      {!!categoryAction.error && <Copy kind="error">{categoryAction.error}</Copy>}
      <Button title="Save category" variant="secondary" loading={categoryAction.busy} disabled={!custom.trim()}
        onPress={() => void categoryAction.run(async () => {
          const label = custom.trim();
          const id = await menuService.saveCategory(null, { name: label, description: '', active: true });
          if (typeof id !== 'string') throw new Error('Could not select the new category.');
          setCreated({ id, label });
          setCategory(id);
          setSearch('');
          setCustom(undefined);
          await commit(async () => {});
        })} />
    </>}
    <PhotoInput label="Food photo" value={image} onChange={setImage} />
    <Chips label="Dietary classification" value={dietary ?? ''} onChange={(value) => setDietary(value as Dietary)}
      choices={Object.entries(dietaryLabels).map(([value, label]) => ({ value, label }))} />
    <Toggle label="Item active" value={active} onChange={setActive} />
    {!active && <Copy kind="muted">Inactive items stay in your menu records. Reactivate them explicitly to use them again.</Copy>}
  </Editor>;
}

export function CategoryEditor({ category, close }: { category: Category | null; close: () => void }) {
  const [name, setName] = useState(category?.name ?? '');
  const [description, setDescription] = useState(category?.description ?? '');
  const [active, setActive] = useState(!!(category?.is_active ?? 1));
  return <Editor title={category ? 'Edit category' : 'Add category'} close={close}
    save={() => commit(() => menuService.saveCategory(category?.id ?? null, { name, description, active }), close)}>
    <Input label="Category name" value={name} onChangeText={setName} maxLength={100} />
    <Input label="Description (optional)" value={description} onChangeText={setDescription} multiline maxLength={500} />
    <Toggle label="Category active" value={active} onChange={setActive} />
  </Editor>;
}

export function CategoriesSheet({ categories, foods, close, edit }: {
  categories: Category[]; foods: Food[]; close: () => void; edit: (category: Category | null) => void;
}) {
  const action = useAction();
  const transition = useSheetTransition();
  const [search, setSearch] = useState('');
  return <Sheet visible={transition.visible} onDismiss={transition.onDismiss} title="Menu categories" close={close} busy={action.busy}>
    <Button title="Add category" onPress={() => transition.afterDismiss(() => edit(null))} disabled={action.busy} />
    <Input label="Search categories" value={search} onChangeText={setSearch} />
    {!!action.error && <Copy kind="error">{action.error}</Copy>}
    {categories.map((category, index) => {
      if (!category.name.toLowerCase().includes(search.trim().toLowerCase())) return null;
      const count = foods.filter((item) => item.category_id === category.id).length;
      return <Panel key={category.id}>
        <Copy kind="heading">{category.name}</Copy>
        <Copy kind="muted">{count + (count === 1 ? ' item' : ' items') + (category.is_active ? '' : ' · Inactive')}</Copy>
        {!!category.description && <Copy>{category.description}</Copy>}
        <Button title="Edit category" variant="secondary" onPress={() => transition.afterDismiss(() => edit(category))} disabled={action.busy} />
        <Reorder up={index > 0 ? () => void action.run(() => commit(() => menuService.moveCategory(category.id, -1))) : undefined}
          down={index < categories.length - 1 ? () => void action.run(() => commit(() => menuService.moveCategory(category.id, 1))) : undefined} disabled={action.busy} />
        <Button title="Delete category" variant="danger" disabled={!!count || action.busy}
          onPress={() => confirmAction('Delete this category?', 'The empty category will be removed.', 'Delete',
            () => void action.run(() => commit(() => menuService.removeCategory(category.id))))} />
      </Panel>;
    })}
  </Sheet>;
}

