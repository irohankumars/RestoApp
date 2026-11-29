import { useState } from 'react';

import { Button, Copy, Heading, Panel, Screen } from '../../components/ui';
import { restaurantService } from '../../services/restaurant.service';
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
  const [editing, setEditing] = useState(false);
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
    {editing && <ProfileEditor restaurant={data} close={() => setEditing(false)} />}
  </Screen>;
}

