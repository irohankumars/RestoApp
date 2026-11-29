import { useState } from 'react';

import { Button, Copy, Heading, Panel, Screen } from '../../components/ui';
import { restaurantService } from '../../services/restaurant.service';
import { operatingHoursService } from '../../services/operating-hours.service';
import { saveWithImage, type ImageDraft } from '../../services/media.service';
import { useAuth } from '../../lib/auth';
import type { Restaurant } from '../../lib/workspace';
import { commit, useLocalData } from './data';
import { Editor, Input, LoadState, PhotoInput, Thumbnail } from './ui';

function ProfileEditor({ restaurant, close }: { restaurant: Restaurant; close: () => void }) {
  const { refreshWorkspace } = useAuth();
  const [name, setName] = useState(restaurant.name);
  const [type, setType] = useState(restaurant.restaurant_type);
  const [phone, setPhone] = useState(restaurant.phone ?? '');
  const [address, setAddress] = useState(restaurant.address ?? '');
  const [timezone, setTimezone] = useState(restaurant.timezone);
  const [logo, setLogo] = useState<ImageDraft>({ name: restaurant.logo });

  const save = () => commit(() => saveWithImage(logo, (value) => restaurantService.update({
    name, type, phone, address, timezone, logo: value,
  })), () => { refreshWorkspace(); close(); });
  return <Editor title="Edit restaurant" close={close} save={save}>
    <PhotoInput label="Restaurant logo" value={logo} onChange={setLogo} />
    <Input label="Restaurant name" value={name} onChangeText={setName} autoCapitalize="words" maxLength={100} />
    <Input label="Restaurant type" value={type} onChangeText={setType} maxLength={60} />
    <Input label="Contact number (optional)" value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={30} />
    <Input label="Address (optional)" value={address} onChangeText={setAddress} multiline maxLength={250} />
    <Input label="Timezone" value={timezone} onChangeText={setTimezone} autoCorrect={false} autoCapitalize="none" placeholder="Asia/Kolkata" />
  </Editor>;
}

export function RestaurantScreen() {
  const { data, error, reload } = useLocalData(restaurantService.profile);
  const hours = useLocalData(operatingHoursService.read);
  const [editing, setEditing] = useState(false);
  const [editingHours, setEditingHours] = useState(false);
  if (!data) return <LoadState error={error} retry={reload} />;
  return <Screen tabbed>
    <Heading title="Restaurant profile" description="Manage the details used throughout your workspace." />
    <Panel>
      <Thumbnail name={data.logo} />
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
    {editing && <ProfileEditor restaurant={data} close={() => setEditing(false)} />}
    {editingHours && <HoursEditor hours={hours.data ?? null} close={() => setEditingHours(false)} />}
  </Screen>;
}

function HoursEditor({ hours, close }: { hours: Awaited<ReturnType<typeof operatingHoursService.read>>; close: () => void }) {
  const [opens, setOpens] = useState(hours?.opens_at ?? '');
  const [closes, setCloses] = useState(hours?.closes_at ?? '');
  return <Editor title="Operating hours" close={close} sticky
    save={() => commit(() => operatingHoursService.save(opens, closes), close)}>
    <Input label="Opening time" placeholder="HH:MM" value={opens} onChangeText={setOpens} maxLength={5} />
    <Input label="Closing time" placeholder="HH:MM" value={closes} onChangeText={setCloses} maxLength={5} />
    <Copy kind="muted">Use the restaurant’s local time. A closing time earlier than opening means the next day. Clear both fields to remove the preference.</Copy>
  </Editor>;
}

