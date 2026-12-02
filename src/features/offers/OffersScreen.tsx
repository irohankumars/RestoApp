import { randomUUID } from 'expo-crypto';
import { Ellipsis } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { Button, Copy, Screen } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import type { ImageDraft } from '../../lib/image-draft';
import { remoteMenuService } from '../../services/remote-menu.service';
import { restaurantLogoUrl, uploadRestaurantLogo } from '../../services/restaurant-logo.service';
import { fonts, useTheme } from '../../theme/theme';
import { useAction } from '../forms';
import { commit, useLocalData } from '../management/data';
import { Chips, confirmAction, Input, LoadState, PhotoInput, Sheet } from '../management/ui';
import { offerRequest, offerTypes, type LinkRole, type Offer, type OfferStatus, type OfferType } from './service';

const weekdays = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const labels: Record<LinkRole, string> = { eligible: 'Eligible dishes', purchase: 'Qualifying dishes', reward: 'Complimentary dishes', component: 'Combo components' };

function localTimestamp(value: string | null | undefined, zone: string) {
  if (!value) return '';
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(value));
  const part = (type: string) => parts.find((entry) => entry.type === type)?.value;
  return [part('year'), part('month'), part('day')].join('-') + ' ' + part('hour') + ':' + part('minute');
}

function OfferPhoto({ restaurant, name, uri, large }: { restaurant: string; name?: string; uri?: string; large?: boolean }) {
  const load = useCallback(async () => name && !uri ? restaurantLogoUrl(restaurant, name) : undefined, [restaurant, name, uri]);
  const { data } = useLocalData(load);
  const source = uri ?? data;
  return source ? <Image source={{ uri: source }} style={large ? { width: '100%', aspectRatio: 16 / 9, borderRadius: 12 }
    : { width: 68, height: 68, borderRadius: 16 }} /> : null;
}

function OfferEditor({ restaurant, zone, offer, close }: { restaurant: string; zone: string; offer?: Offer; close: () => void }) {
  const bannerColors = { green: '#166534', ink: '#222222', plum: '#633854' };
  const [id] = useState(() => offer?.id ?? randomUUID());
  const [data, setData] = useState<Offer['data']>(offer?.data ?? { title: '', description: '', conditions: '', type: 'custom', theme: 'green' });
  const [links, setLinks] = useState(offer?.items ?? []);
  const [days, setDays] = useState(offer?.days ?? weekdays.map((_, index) => index));
  const [start, setStart] = useState(localTimestamp(offer?.starts, zone));
  const [end, setEnd] = useState(localTimestamp(offer?.ends, zone));
  const [dailyStart, setDailyStart] = useState(offer?.daily_start?.slice(0, 5) ?? '');
  const [dailyEnd, setDailyEnd] = useState(offer?.daily_end?.slice(0, 5) ?? '');
  const [photo, setPhoto] = useState<ImageDraft>({ name: offer?.data.image ?? null });
  const [search, setSearch] = useState('');
  const [preview, setPreview] = useState(false);
  const menu = useLocalData(remoteMenuService.list);
  const action = useAction();
  const roles: LinkRole[] = data.type === 'bogo' ? ['purchase','reward'] : data.type === 'complimentary' ? ['reward']
    : data.type === 'combo' ? ['component'] : ['eligible'];
  const patch = (value: Partial<Offer['data']>) => setData((previous) => ({ ...previous, ...value }));
  const save = (status: OfferStatus) => void action.run(async () => {
    const items = links.filter((item) => roles.includes(item.role));
    const date = /^\d{4}-\d{2}-\d{2} [0-2]\d:[0-5]\d$/;
    const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
    if (!data.title.trim() || !days.length || (start && !date.test(start)) || (end && (!date.test(end) || (!!start && end <= start)))
        || ((dailyStart || dailyEnd || data.type === 'happy') && (!time.test(dailyStart) || !time.test(dailyEnd) || dailyStart === dailyEnd))
        || (data.type === 'percentage' && !(Number(data.percentage) > 0 && Number(data.percentage) <= 100))
        || ((data.type === 'flat' || data.type === 'combo') && !(Number(data.amount) > 0))
        || (!!data.minimum && !(Number(data.minimum) > 0))
        || (data.type === 'bogo' && (!items.some((item) => item.role === 'purchase') || !items.some((item) => item.role === 'reward')))
        || (data.type === 'complimentary' && !items.length) || (data.type === 'combo' && items.length < 2)
        || items.some(({ quantity }) => !Number.isInteger(quantity) || quantity < 1 || quantity > 999)) {
      throw new Error('Please complete the required offer details.');
    }
    const image = await uploadRestaurantLogo(restaurant, photo, 'offers/' + id);
    setPhoto({ name: image });
    await commit(() => offerRequest(restaurant, 'save', offer, {
      data: { ...data, image: image ?? undefined, minimum: data.minimum || undefined,
        amount: data.type === 'flat' || data.type === 'combo' ? data.amount : undefined,
        percentage: data.type === 'percentage' ? data.percentage : undefined },
      items, status, starts: start || null, ends: end || null, days, daily_start: dailyStart || null, daily_end: dailyEnd || null,
    }, id), close);
  }, 'save');
  return <Sheet title={offer ? 'Edit offer' : 'Create offer'} close={close} busy={action.busy}>
    <Input label="Headline" value={data.title} maxLength={100} onChangeText={(title) => patch({ title })} />
    <Input label="Short description" value={data.description} maxLength={300} onChangeText={(description) => patch({ description })} />
    <Chips label="Offer type" choices={Object.entries(offerTypes).map(([value, label]) => ({ value, label }))} value={data.type}
      onChange={(type) => patch({ type: type as OfferType })} />
    {data.type === 'percentage' && <Input label="Discount (%)" keyboardType="decimal-pad" value={data.percentage} onChangeText={(percentage) => patch({ percentage })} />}
    {(data.type === 'flat' || data.type === 'combo') && <Input label={data.type === 'flat' ? 'Discount (₹)' : 'Combo price (₹)'}
      keyboardType="decimal-pad" value={data.amount} onChangeText={(amount) => patch({ amount })} />}
    <Input label="Minimum order (₹, optional)" keyboardType="decimal-pad" value={data.minimum} onChangeText={(minimum) => patch({ minimum })} />
    <Input label="Terms and conditions" multiline value={data.conditions} maxLength={2000} onChangeText={(conditions) => patch({ conditions })} />
    <Copy kind="label">Availability · {zone}</Copy>
    <Input label="Start (YYYY-MM-DD HH:MM, blank for now)" value={start} onChangeText={setStart} />
    <Input label="End (YYYY-MM-DD HH:MM, optional)" value={end} onChangeText={setEnd} />
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
      {weekdays.map((day, index) => <Button key={day} title={day} variant={days.includes(index) ? 'primary' : 'quiet'}
        onPress={() => setDays(days.includes(index) ? days.filter((entry) => entry !== index) : [...days, index])} />)}
    </View>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
      <Button title="Every day" variant="quiet" onPress={() => setDays([0,1,2,3,4,5,6])} />
      <Button title="Weekends" variant="quiet" onPress={() => setDays([0,6])} />
      {data.type !== 'happy' && <Button title="All day" variant="quiet" onPress={() => { setDailyStart(''); setDailyEnd(''); }} />}
    </View>
    <Input label="Daily start (HH:MM)" value={dailyStart} onChangeText={setDailyStart} />
    <Input label="Daily end (HH:MM)" value={dailyEnd} onChangeText={setDailyEnd} />
    <Input label="Search dishes" value={search} onChangeText={setSearch} />
    {!menu.data && <LoadState error={menu.error} retry={menu.reload} />}
    {roles.map((role) => <View key={role} style={{ gap: 6 }}>
      <Copy kind="label">{labels[role]}</Copy>
      {menu.data?.foods.filter((food) => food.name.toLowerCase().includes(search.toLowerCase()) || links.some((link) => link.id === food.id && link.role === role)).map((food) => {
        const selected = links.find((link) => link.id === food.id && link.role === role);
        return <View key={food.id}>
          <Button title={(selected ? '✓ ' : '+ ') + food.name + (!food.available ? ' · Unavailable' : '')} variant="quiet" onPress={() => setLinks((previous) => selected
            ? previous.filter((link) => link !== selected) : [...previous, { id: food.id, name: food.name, role, quantity: 1 }])} />
          {selected && role !== 'eligible' && <Input label="Quantity" keyboardType="number-pad" value={String(selected.quantity || '')}
            onChangeText={(text) => setLinks((previous) => previous.map((link) => link === selected ? { ...link, quantity: Number(text) } : link))} />}
        </View>;
      })}
    </View>)}
    <Chips label="Banner theme" choices={['green','ink','plum'].map((value) => ({ value, label: value }))} value={data.theme}
      onChange={(theme) => patch({ theme: theme as Offer['data']['theme'] })} />
    <PhotoInput label="Promotional image · landscape 16:9 recommended" value={photo} onChange={setPhoto} />
    <Button title={preview ? 'Hide preview' : 'Preview offer'} variant="secondary" onPress={() => setPreview(!preview)} />
    {preview && <View style={{ borderRadius: 12, overflow: 'hidden', backgroundColor: bannerColors[data.theme] }}>
      <OfferPhoto restaurant={restaurant} name={photo.name ?? undefined} uri={photo.pending?.uri} large />
      <Copy kind="heading">{data.title || 'Offer headline'}</Copy>
      <Copy>{data.description}</Copy><Copy>{data.conditions}</Copy>
    </View>}
    {!!action.error && <Copy kind="error">{action.error}</Copy>}
    <Button title={offer?.status === 'published' ? 'Save changes' : 'Publish offer'} loading={action.busy} onPress={() => save('published')} />
    <Button title={offer?.status === 'paused' ? 'Save paused' : 'Save draft'} variant="secondary" disabled={action.busy}
      onPress={() => save(offer?.status === 'paused' ? 'paused' : 'draft')} />
  </Sheet>;
}

export function OffersScreen() {
  const restaurant = useAuth().workspace?.data?.membership?.restaurant;
  const { colors } = useTheme();
  const [editing, setEditing] = useState<Offer | null>();
  const [selected, setSelected] = useState<Offer>();
  const [filter, setFilter] = useState('');
  const action = useAction();
  const load = useCallback(async () => restaurant ? offerRequest(restaurant.id, 'list') : [], [restaurant]);
  const { data, error, reload } = useLocalData(load, 30_000);
  if (!restaurant || !data) return <Screen><LoadState error={error} retry={reload} /></Screen>;
  const change = (operation: string, offer: Offer, payload?: object) => void action.run(() =>
    commit(() => offerRequest(restaurant.id, operation, offer, payload), () => setSelected(undefined)), 'save');
  return <Screen>
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {['Active','Scheduled','Expired'].map((status) => <View key={status} style={{ flex: 1, alignItems: 'center',
        justifyContent: 'space-between', minHeight: 88, padding: 12, borderRadius: 12, backgroundColor: colors.surface }}>
        <Copy kind="title">{data.filter((offer) => offer.effective === status).length}</Copy><Copy kind="muted">{status}</Copy>
      </View>)}
    </View>
    <Button title="+ Create Offer" onPress={() => setEditing(null)} />
    {!!error && <LoadState error={error} retry={reload} />}
    {!data.length && <Copy kind="muted">No offers yet.</Copy>}
    {!!data.length && <Chips label="Filter offers" value={filter} onChange={setFilter}
      choices={['','Active','Scheduled','draft','paused','Expired','Outside availability hours','Temporarily unavailable'].map((value) => ({
        value, label: value === 'draft' ? 'Draft (' + data.filter((offer) => offer.status === 'draft').length + ')'
          : value === 'paused' ? 'Paused (' + data.filter((offer) => offer.status === 'paused').length + ')' : value || 'All offers',
      }))} />}
    {data.filter((offer) => !filter || offer.effective === filter).map((offer) => <Pressable key={offer.id} accessibilityRole="button" accessibilityLabel={'Manage ' + offer.data.title}
      onPress={() => setSelected(offer)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 14,
        borderBottomColor: colors.border, borderBottomWidth: 1 }}>
      <OfferPhoto restaurant={restaurant.id} name={offer.data.image} />
      <View style={{ flex: 1 }}>
        <Copy kind="heading">{offer.data.title}</Copy>
        {!!offer.data.description && <Copy>{offer.data.description}</Copy>}
        <Copy kind="muted">{offer.days.length === 7 ? 'Every day' : offer.days.map((day) => weekdays[day]).join(', ')}
          {' · '}{offer.daily_start ? offer.daily_start.slice(0, 5) + ' – ' + offer.daily_end?.slice(0, 5) : 'All day'}</Copy>
        {offer.effective === 'Active' ? <Copy kind="label">Active</Copy> : <Copy kind="muted">{offer.effective}</Copy>}
      </View>
      <Ellipsis size={20} color={colors.text} style={{ transform: [{ rotate: '90deg' }] }} />
    </Pressable>)}
    {editing !== undefined && <OfferEditor restaurant={restaurant.id} zone={restaurant.timezone} offer={editing ?? undefined} close={() => setEditing(undefined)} />}
    {selected && <Sheet title={selected.data.title} close={() => setSelected(undefined)} busy={action.busy} bottom>
      <OfferPhoto restaurant={restaurant.id} name={selected.data.image} large />
      <Copy>{offerTypes[selected.data.type]} · {selected.effective}</Copy>
      <Copy>{selected.data.description}</Copy>
      <Copy>{selected.data.conditions}</Copy>
      <Copy kind="muted">{localTimestamp(selected.starts, restaurant.timezone)}{selected.ends ? ' – ' + localTimestamp(selected.ends, restaurant.timezone) : ''}</Copy>
      <Button title={selected.status === 'draft' ? 'Review and publish' : 'Edit offer'} onPress={() => {setSelected(undefined); setEditing(selected);}} />
      {selected.status !== 'draft' && <Button title={selected.status === 'paused' ? 'Resume' : 'Pause'} variant="secondary"
        disabled={action.busy} onPress={() => change('state', selected, { status: selected.status === 'paused' ? 'published' : 'paused' })} />}
      <Button title="Duplicate as draft" variant="secondary" disabled={action.busy} onPress={() => change('duplicate', selected, { id: randomUUID() })} />
      <Button title="Move up" variant="quiet" disabled={action.busy || data[0]?.id === selected.id} onPress={() => change('move', selected, { direction: -1 })} />
      <Button title="Move down" variant="quiet" disabled={action.busy || data.at(-1)?.id === selected.id} onPress={() => change('move', selected, { direction: 1 })} />
      <Button title="Delete offer" variant="danger" disabled={action.busy} onPress={() => confirmAction('Delete this offer?', 'It will be removed from the public menu.', 'Delete', () => change('delete', selected))} />
      {!!action.error && <Copy kind="error">{action.error}</Copy>}
    </Sheet>}
  </Screen>;
}
