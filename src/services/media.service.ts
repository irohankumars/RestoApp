import { randomUUID } from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { launchImageLibraryAsync } from 'expo-image-picker';

import { imageIsReferenced } from '../repositories/media.repository';

const directory = () => new Directory(Paths.document, 'resto-images');
const valid = (name: string) => /^[0-9a-f-]{36}\.jpg$/.test(name);

export type ImageDraft = { name: string | null; pending?: { uri: string; width: number; height: number } };

export function imageUri(name: string | null) {
  if (!name || !valid(name)) return undefined;
  try {
    const file = new File(directory(), name);
    return file.exists ? file.uri : undefined;
  } catch {
    return undefined;
  }
}

export async function pickImage(current: ImageDraft): Promise<ImageDraft> {
  const response = await launchImageLibraryAsync({ mediaTypes: ['images'], shouldDownloadFromNetwork: false });
  if (response.canceled) return current;
  const { uri, width, height } = response.assets[0];
  return { ...current, pending: { uri, width, height } };
}

function remove(name: string | null) {
  if (!name || !valid(name)) return;
  try {
    const file = new File(directory(), name);
    if (file.exists) file.delete();
  } catch {
    // The committed record remains usable if an obsolete file could not be removed.
  }
}

export function resetMedia() {
  try {
    const folder = directory();
    if (folder.exists) folder.delete();
  } catch {
    // SQLite reset has already committed.
  }
}

async function persist(pending: NonNullable<ImageDraft['pending']>) {
  const folder = directory();
  folder.create({ idempotent: true, intermediates: true });
  const context = ImageManipulator.manipulate(pending.uri);
  const width = pending.width >= pending.height ? 1200 : null;
  const height = width ? null : 1200;
  if (Math.max(pending.width, pending.height) > 1200) context.resize({ width, height });
  const image = await context.renderAsync();
  const result = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
  const file = new File(result.uri);
  const name = randomUUID() + '.jpg';
  try {
    file.copy(new File(folder, name));
    return name;
  } catch (error) {
    remove(name);
    throw error;
  } finally {
    try { if (file.exists) file.delete(); } catch { /* Temporary cache is OS-managed. */ }
  }
}

export async function saveWithImage(draft: ImageDraft, save: (name: string | null) => Promise<string | null>) {
  const created = draft.pending ? await persist(draft.pending) : null;
  let replaced: string | null;
  try {
    replaced = await save(created ?? draft.name);
  } catch (error) {
    remove(created);
    throw error;
  }
  if (replaced) {
    try {
      if (!await imageIsReferenced(replaced)) remove(replaced);
    } catch {
      // Retain the file if its references cannot be checked.
    }
  }
}

