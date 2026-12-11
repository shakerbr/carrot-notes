import { state } from './state.js';

const themeMediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

export function normalizeThemeSetting(theme) {
  if (theme === 'dark' || theme === 'light' || theme === 'system') return theme;
  return 'system';
}

export function resolveEffectiveTheme(theme) {
  const mode = normalizeThemeSetting(theme ?? state.settings.theme);
  if (mode === 'system') {
    return themeMediaQuery.matches ? 'dark' : 'light';
  }
  return mode;
}

export function applyDashboardTheme(themeSetting) {
  document.body.classList.toggle('dark-mode', resolveEffectiveTheme(themeSetting) === 'dark');
}

export function updateThemeSegmentedUI() {
  const mode = normalizeThemeSetting(state.settings.theme);
  const container = document.getElementById('theme-mode-segmented');
  if (!container) return;
  container.dataset.theme = mode;
  container.querySelectorAll('.theme-segment').forEach((btn) => {
    const active = btn.dataset.theme === mode;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-checked', active ? 'true' : 'false');
  });
}

export function setupThemeSystemListener() {
  const onSystemThemeChange = () => {
    if (normalizeThemeSetting(state.settings.theme) === 'system') {
      applyDashboardTheme('system');
    }
  };
  if (themeMediaQuery.addEventListener) {
    themeMediaQuery.addEventListener('change', onSystemThemeChange);
  } else {
    themeMediaQuery.addListener(onSystemThemeChange);
  }
}
