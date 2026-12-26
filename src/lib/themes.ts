import type { ThemeConfig, ThemeId } from '../types';

export const TEAL_THEME: ThemeConfig = {
  id: 'teal',
  name: 'Teal and cream',
  primary: '#0F766E',
  complementary: '#FAF6EA',
  label: 'Teal',
};

export const EDU_THEMES: ThemeConfig[] = [TEAL_THEME];

export function getSavedTheme(): ThemeId {
  return 'teal';
}

export function applyTheme(_theme?: ThemeId): void {
  document.documentElement.setAttribute('data-theme', 'teal');
}

export function getThemeConfig(_id?: ThemeId): ThemeConfig {
  return TEAL_THEME;
}
