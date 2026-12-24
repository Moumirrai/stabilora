import {
  APP_CONFIG_KEY,
  DEFAULT_APP_CONFIG,
  mergeAppConfig,
  type AppConfig,
} from './config';

function loadAppConfig(): AppConfig {
  try {
    const raw = localStorage.getItem(APP_CONFIG_KEY);
    return raw
      ? mergeAppConfig(JSON.parse(raw))
      : structuredClone(DEFAULT_APP_CONFIG);
  } catch {
    return structuredClone(DEFAULT_APP_CONFIG);
  }
}

class ConfigStore {
  app = $state<AppConfig>(loadAppConfig());
}

export const config = new ConfigStore();

const APP_CONFIG_DELAY = 250;

export function initAppConfigPersistence(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const write = () => {
    try {
      localStorage.setItem(
        APP_CONFIG_KEY,
        JSON.stringify($state.snapshot(config.app))
      );
    } catch (error) {
      console.warn('App config save failed', error);
    }
  };

  const flush = () => {
    clearTimeout(timer);
    write();
  };

  const stop = $effect.root(() => {
    $effect(() => {
      void $state.snapshot(config.app);
      clearTimeout(timer);
      timer = setTimeout(flush, APP_CONFIG_DELAY);
    });

    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  });

  return () => {
    flush();
    stop();
  };
}
