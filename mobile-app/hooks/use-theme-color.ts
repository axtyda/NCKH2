/**
 * Learn more about light and dark modes:
 * https://docs.expo.dev/guides/color-schemes/
 *
 * Uses local settings theme (light/dark/system) when available so app respects stored preference.
 */
import { useContext } from 'react';
import { Colors } from '@/constants/theme';
import { useColorScheme } from 'react-native';
import { LocalSettingsContext } from '@/contexts/LocalSettingsContext';

export function useThemeColor(
  props: { light?: string; dark?: string },
  colorName: keyof typeof Colors.light & keyof typeof Colors.dark
) {
  const local = useContext(LocalSettingsContext);
  const systemScheme = useColorScheme();
  const theme = local?.theme ?? systemScheme ?? 'light';
  const colorFromProps = props[theme];

  if (colorFromProps) {
    return colorFromProps;
  } else {
    return Colors[theme][colorName];
  }
}
