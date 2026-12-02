import { randomUUID } from 'expo-crypto';
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { requireRemoteSession } from '../lib/remote-session';
import type { ImageDraft } from '../lib/image-draft';

async function storageRequest(restaurant: string, name: string, action: 'sign' | 'upload', bytes?: ArrayBuffer) {
  const session = await requireRemoteSession();
  const path = 'restaurant-images/' + encodeURIComponent(restaurant) + '/' + name.split('/').map(encodeURIComponent).join('/');
  const origin = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
  const response = await fetch(new URL('/storage/v1/object/' + (action === 'sign' ? 'sign/' : '') + path, origin).toString(), {
    method: 'POST',
    headers: {
      apikey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
      Authorization: 'Bearer ' + session.access_token,
      'Content-Type': action === 'sign' ? 'application/json' : 'image/jpeg',
    },
    body: action === 'sign' ? JSON.stringify({ expiresIn: 300 }) : bytes,
  });
  if (!response.ok) throw new Error('Could not access the restaurant logo (' + response.status + ').');
  return response;
}

export async function uploadRestaurantLogo(restaurant: string, draft: ImageDraft, folder?: string) {
  if (!draft.pending) return draft.name;
  const { uri, width, height } = draft.pending;
  const context = ImageManipulator.manipulate(uri);
  if (Math.max(width, height) > 1200) context.resize(width >= height ? { width: 1200 } : { height: 1200 });
  const image = await context.renderAsync();
  const result = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
  const file = new File(result.uri);
  const name = (folder ? folder + '/' : '') + randomUUID() + '.jpg';
  try {
    await storageRequest(restaurant, name, 'upload', await file.arrayBuffer());
    return name;
  } finally {
    try { file.delete(); } catch { /* The temporary cache is OS-managed. */ }
  }
}

export async function restaurantLogoUrl(restaurant: string, name: string) {
  const response = await storageRequest(restaurant, name, 'sign');
  const data = await response.json();
  if (typeof data.signedURL !== 'string' || !data.signedURL.startsWith('/object/sign/')) {
    throw new Error('Supabase returned an invalid logo URL.');
  }
  return new URL('/storage/v1' + data.signedURL, process.env.EXPO_PUBLIC_SUPABASE_URL).toString();
}
