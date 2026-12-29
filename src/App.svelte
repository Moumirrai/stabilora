<script lang="ts">
  import './app.css';
  import { onMount } from 'svelte';
  import Router from 'svelte-spa-router';
  import AppPage from './pages/AppPage.svelte';
  import LandingPage from './pages/LandingPage.svelte';
  import ConfirmDialog from './components/ConfirmDialog.svelte';
  import SettingsDialog from './components/settings/SettingsDialog.svelte';
  import * as Tooltip from '$lib/components/ui/tooltip';
  import { Toaster } from '$lib/components/ui/sonner';
  import { initAppConfigPersistence } from './config/config.svelte';
  import { app } from './app/App';
  import { commands } from './app/commands';
  import { HotkeyManager } from './commands/HotkeyManager';

  const routes = { '/': LandingPage, '/app': AppPage };

  const MENUBAR_HEIGHT = 29;
  const TOAST_SIDE_OFFSET = 24;
  const TOAST_MOBILE_SIDE_OFFSET = 16;

  const toastOffset = {
    top: MENUBAR_HEIGHT + TOAST_SIDE_OFFSET,
    right: TOAST_SIDE_OFFSET,
    bottom: TOAST_SIDE_OFFSET,
    left: TOAST_SIDE_OFFSET,
  };
  const toastMobileOffset = {
    top: MENUBAR_HEIGHT + TOAST_MOBILE_SIDE_OFFSET,
    right: TOAST_MOBILE_SIDE_OFFSET,
    bottom: TOAST_MOBILE_SIDE_OFFSET,
    left: TOAST_MOBILE_SIDE_OFFSET,
  };

  onMount(() => {
    const stopConfig = initAppConfigPersistence();
    const hotkeys = new HotkeyManager(commands);
    const stopPanHold = hotkeys.registerHold({
      shortcut: 'Space',
      onPress: () => app.scene?.viewport.setSpacePan(true),
      onRelease: () => app.scene?.viewport.setSpacePan(false),
    });
    const stopHotkeys = hotkeys.attach();
    return () => {
      stopPanHold();
      stopHotkeys();
      stopConfig();
    };
  });
</script>

<!-- <Router {routes} /> -->
<main><Tooltip.Provider><AppPage /></Tooltip.Provider></main>
<ConfirmDialog />
<SettingsDialog />
<Toaster
  position="top-left"
  expand={true}
  offset={toastOffset}
  mobileOffset={toastMobileOffset}
  style="z-index: 40"
/>

<style></style>
