import { Directory, File, Paths } from 'expo-file-system';
import { isAvailableAsync, shareAsync } from 'expo-sharing';

import { imageUri } from './media.service';
import { customerMenuService } from './qr.service';

async function publicImage(name: string | null) {
  const uri = imageUri(name);
  return uri ? 'data:image/jpeg;base64,' + await new File(uri).base64() : null;
}

export async function sharePublicMenu(token: string) {
  if (!/^[a-zA-Z0-9-]{1,100}$/.test(token)) throw new Error('Invalid restaurant menu token.');
  if (!await isAvailableAsync()) throw new Error('Sharing is unavailable on this device.');
  const { restaurant, categories, foods } = await customerMenuService.menu(token);
  const items = [];
  for (const item of foods) {
    items.push({ ...item, image: await publicImage(item.image) });
  }
  const snapshot = JSON.stringify({
    restaurant: { name: restaurant.name, logo: await publicImage(restaurant.logo) },
    categories: categories.map(({ id, name }) => ({ id, name })),
    foods: items,
  });
  const directory = new Directory(Paths.cache, 'resto-public-menu');
  directory.create({ idempotent: true, intermediates: true });
  const file = new File(directory, token + '.json');
  file.create({ overwrite: true });
  file.write(snapshot);
  await shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Export public menu snapshot' });
}
