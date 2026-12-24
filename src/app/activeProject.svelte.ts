import type { CurrentProject } from '../project/CurrentProject.svelte';

class ActiveProjectStore {
  project = $state<CurrentProject | null>(null);
}

export const activeProject = new ActiveProjectStore();
