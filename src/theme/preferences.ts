import AsyncStorage from '@react-native-async-storage/async-storage';

export type ThemePreference = 'light' | 'dark' | 'system';

const storageKey = 'restoapp.theme';

export async function loadThemePreference(): Promise<ThemePreference> {
  const value = await AsyncStorage.getItem(storageKey);
  return value === 'dark' || value === 'system' ? value : 'light';
}

export function saveThemePreference(value: ThemePreference) {
  return AsyncStorage.setItem(storageKey, value);
}

export function resolveTheme(preference: ThemePreference, system: string | null | undefined) {
  if (preference !== 'system') return preference;
  return system === 'dark' ? 'dark' : 'light';
}
