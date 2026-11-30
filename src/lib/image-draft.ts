import { Directory, File, Paths } from 'expo-file-system';
import { launchImageLibraryAsync } from 'expo-image-picker';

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
