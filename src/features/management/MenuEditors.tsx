import { useState } from 'react';

import { Button, Copy, Panel } from '../../components/ui';
import type { Category, Food } from '../../lib/management';
import { saveWithImage, type ImageDraft } from '../../services/media.service';
import { menuService, parsePrice } from '../../services/menu.service';
import { useAction } from '../forms';
import { commit } from './data';
import { Chips, confirmAction, Editor, Input, PhotoInput, Reorder, Sheet, Toggle, useSheetTransition } from './ui';

export function FoodEditor({ food, categories, preferred, close }: {
  food: Food | null; categories: Category[]; preferred: string; close: () => void;
}) {
  const [name, setName] = useState(food?.name ?? '');
  const [description, setDescription] = useState(food?.description ?? '');
  const [price, setPrice] = useState(food ? (food.price_paise / 100).toFixed(2) : '');
  const [categoryId, setCategory] = useState(food?.category_id ?? (preferred || categories[0]?.id || ''));
  const [image, setImage] = useState<ImageDraft>({ name: food?.image ?? null });
  const [active, setActive] = useState(!!(food?.is_active ?? 1));

  return <Editor title={food ? 'Edit food item' : 'Add food item'} close={close} save={() => {
    const pricePaise = parsePrice(price);
    return commit(() => saveWithImage(image, (reference) => menuService.saveFood(food?.id ?? null,
      { name, description, pricePaise, categoryId, image: reference, active })), close);
  }}>
    <Input label="Item name" value={name} onChangeText={setName} maxLength={100} />
    <Input label="Description (optional)" value={description} onChangeText={setDescription} multiline maxLength={500} />
    <Input label="Display price (INR)" value={price} onChangeText={setPrice} keyboardType="decimal-pad" maxLength={10} />
    <Chips label="Category" value={categoryId} onChange={setCategory}
      choices={categories.map((category) => ({ label: category.name, value: category.id }))} />
    <PhotoInput label="Food photo" value={image} onChange={setImage} />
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
  return <Sheet visible={transition.visible} onDismiss={transition.onDismiss} title="Menu categories" close={close} busy={action.busy}>
    <Button title="Add category" onPress={() => transition.afterDismiss(() => edit(null))} disabled={action.busy} />
    {!!action.error && <Copy kind="error">{action.error}</Copy>}
    {categories.map((category, index) => {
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

