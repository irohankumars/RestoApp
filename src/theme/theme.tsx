import { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react';
import { useColorScheme } from 'react-native';

import { loadThemePreference, resolveTheme, saveThemePreference, type ThemePreference } from './preferences';

const palettes = {
  light: {
    background: '#FFFFFF', surface: '#F5F5F5', border: '#E5E5E5',
    text: '#000000', muted: '#666666', accent: '#166534', onAccent: '#FFFFFF',
    danger: '#9D342B', attention: '#805519', ready: '#166963',
  },
  dark: {
    background: '#000000', surface: '#121212', border: '#262626',
    text: '#FFFFFF', muted: '#A3A3A3', accent: '#4ADE80', onAccent: '#000000',
    danger: '#FFADA3', attention: '#EBC58D', ready: '#9BD4CE',
  },
};

// QR artwork keeps a fixed light quiet zone in either app appearance.
export const qrColors = { background: '#FFFFFF', ink: '#000000' };

const ThemeContext = createContext<{
  mode: keyof typeof palettes;
  preference: ThemePreference;
  colors: typeof palettes.light;
  ready: boolean;
  setMode: (mode: ThemePreference) => Promise<void>;
} | null>(null);

export const fonts = { heading: 'Outfit_600SemiBold', body: 'DMSans_400Regular', label: 'DMSans_600SemiBold' };
export const spacing = { xs: 6, sm: 12, md: 16, lg: 22, xl: 32 };
export const radius = 16;

export function ThemeProvider({ children }: PropsWithChildren) {
  const system = useColorScheme();
  const [preference, setPreference] = useState<ThemePreference>('light');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    loadThemePreference().then(setPreference).catch(() => {}).finally(() => setReady(true));
  }, []);

  const mode = resolveTheme(preference, system);

  async function setMode(value: ThemePreference) {
    setPreference(value);
    try {
      await saveThemePreference(value);
    } catch (error) {
      setPreference(preference);
      throw error;
    }
  }

  return <ThemeContext.Provider value={{ mode, preference, colors: palettes[mode], ready, setMode }}>
    {children}
  </ThemeContext.Provider>;
}

export function useTheme() {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error('ThemeProvider is required.');
  return theme;
}


