import { useCallback, useState } from 'react';

import { Button, Copy, Heading, Panel, Screen } from '../../components/ui';
import { remoteAuth, requireRemoteSession } from '../../lib/remote-session';
import type { ImageDraft } from '../../lib/image-draft';
import { restaurantLogoUrl, uploadRestaurantLogo } from '../../services/restaurant-logo.service';
import { useAuth } from '../../lib/auth';
import type { Restaurant } from '../../lib/workspace';
import { commit, useLocalData } from './data';
import { Editor, Input, LoadState, PhotoInput, Thumbnail } from './ui';

function ProfileEditor({ restaurant, logoUri, close }: { restaurant: Restaurant; logoUri?: string; close: () => void }) {
  const { refreshWorkspace } = useAuth();
  const [name, setName] = useState(restaurant.name);
  const [type, setType] = useState(restaurant.restaurant_type);
  const [phone, setPhone] = useState(restaurant.phone ?? '');
  const [address, setAddress] = useState(restaurant.address ?? '');
  const [timezone, setTimezone] = useState(restaurant.timezone);
  const [logo, setLogo] = useState<ImageDraft>({ name: restaurant.logo });

  const save = () => commit(async () => {
    const session = await requireRemoteSession();
    const logoName = await uploadRestaurantLogo(restaurant.id, logo);
    await remoteAuth().updateRestaurant(session, restaurant.id, {
      name: name.trim(), type: type.trim(), phone: phone.trim(), address: address.trim(), timezone: timezone.trim(), logo: logoName,
    });
  }, () => { refreshWorkspace(); close(); });
  return <Editor title="Edit restaurant" close={close} save={save}>
    <PhotoInput label="Restaurant logo" value={logo} onChange={setLogo} uri={logo.name ? logoUri : undefined} />
    <Input label="Restaurant name" value={name} onChangeText={setName} autoCapitalize="words" maxLength={100} />
    <Input label="Restaurant type" value={type} onChangeText={setType} maxLength={60} />
    <Input label="Contact number (optional)" value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={30} />
    <Input label="Address (optional)" value={address} onChangeText={setAddress} multiline maxLength={250} />
    <Input label="Timezone" value={timezone} onChangeText={setTimezone} autoCorrect={false} autoCapitalize="none" placeholder="Asia/Kolkata" />
  </Editor>;
}

export function RestaurantScreen() {
  const { workspace, refreshWorkspace } = useAuth();
  const data = workspace?.data?.membership?.restaurant;
  const error = workspace?.error;
  const restaurantId = data?.id;
  const logoName = data?.logo;
  const readLogo = useCallback(async () => restaurantId && logoName
    ? { name: logoName, restaurantId, url: await restaurantLogoUrl(restaurantId, logoName) } : null, [restaurantId, logoName]);
  const logo = useLocalData(readLogo).data;
  const logoUri = logo && logo.restaurantId === restaurantId && logo.name === logoName ? logo.url : undefined;
  const readHours = useCallback(async () => restaurantId
    ? remoteAuth().restaurantHours(await requireRemoteSession(), restaurantId) : null, [restaurantId]);
  const hours = useLocalData(readHours);
  const [editing, setEditing] = useState(false);
  const [editingHours, setEditingHours] = useState(false);
  if (!data) return <LoadState error={error ?? ''} retry={refreshWorkspace} />;
  return <Screen tabbed>
    <Heading title="Restaurant profile" description="Manage the details used throughout your workspace." />
    <Panel>
      <Thumbnail name={null} uri={logoUri} />
      <Copy kind="heading">{data.name}</Copy>
      <Copy>{data.restaurant_type}</Copy>
      <Copy kind="muted">{data.phone ?? 'No contact number added'}</Copy>
      <Copy kind="muted">{data.address ?? 'No address added'}</Copy>
      <Copy kind="muted">{data.timezone}</Copy>
    </Panel>
    {!!error && <Copy kind="error">{error}</Copy>}
    <Button title="Edit profile" onPress={() => setEditing(true)} />
    <Panel>
      <Copy kind="heading">Operating hours</Copy>
      {hours.data === undefined ? <LoadState error={hours.error} retry={hours.reload} /> : <>
        <Copy>{hours.data ? hours.data.opens_at + ' to ' + hours.data.closes_at : 'No hours configured'}</Copy>
        <Button title="Edit hours" variant="secondary" onPress={() => setEditingHours(true)} />
      </>}
    </Panel>
    {editing && <ProfileEditor restaurant={data} logoUri={logoUri} close={() => setEditing(false)} />}
    {editingHours && <HoursEditor restaurantId={data.id} hours={hours.data ?? null} close={() => setEditingHours(false)} />}
  </Screen>;
}

function HoursEditor({ hours, close, restaurantId }: {
  hours: Awaited<ReturnType<ReturnType<typeof remoteAuth>['restaurantHours']>>;
  close: () => void;
  restaurantId: string;
}) {
  const [opens, setOpens] = useState(hours?.opens_at ?? '');
  const [closes, setCloses] = useState(hours?.closes_at ?? '');
  return <Editor title="Operating hours" close={close} sticky
    save={() => commit(async () => {
      const start = opens.trim();
      const end = closes.trim();
      const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
      if ((start || end) && (!time.test(start) || !time.test(end))) throw new Error('Enter both times in 24-hour HH:MM format.');
      if (start && start === end) throw new Error('Opening and closing times must differ.');
      await remoteAuth().saveRestaurantHours(await requireRemoteSession(), restaurantId, start || null, end || null);
    }, close)}>
    <Input label="Opening time" placeholder="HH:MM" value={opens} onChangeText={setOpens} maxLength={5} />
    <Input label="Closing time" placeholder="HH:MM" value={closes} onChangeText={setCloses} maxLength={5} />
    <Copy kind="muted">Use the restaurant’s local time. A closing time earlier than opening means the next day. Clear both fields to remove the preference.</Copy>
  </Editor>;
}

