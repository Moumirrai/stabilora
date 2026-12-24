<script lang="ts">
  import './app.css';
  import { onMount } from 'svelte';
  import Router from 'svelte-spa-router';
  import AppPage from './pages/AppPage.svelte';
  import LandingPage from './pages/LandingPage.svelte';
  import * as Tooltip from '$lib/components/ui/tooltip';
  import { initAppConfigPersistence } from './config/config.svelte';

  const routes = { '/': LandingPage, '/app': AppPage };

  onMount(() => initAppConfigPersistence());
</script>

<!-- <Router {routes} /> -->
<main><Tooltip.Provider><AppPage /></Tooltip.Provider></main>

<style></style>
