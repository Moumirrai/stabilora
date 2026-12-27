<script lang="ts">
  import { cn } from '$lib/utils.js';
  import { app } from '../app/App';

  let {
    class: className,
    disabled = false,
    placeholder = undefined,
  }: {
    class?: string;
    disabled?: boolean;
    placeholder?: string;
  } = $props();

  const projectName = $derived(app.project?.config.name ?? '');
  let nameFocused = $state(false);
  let nameDraft = $state('');
  let nameInput: HTMLInputElement | undefined = $state();

  $effect(() => {
    if (!nameFocused) nameDraft = projectName;
  });

  function focusName() {
    nameFocused = true;
    requestAnimationFrame(() => nameInput?.select());
  }

  function commitName() {
    nameFocused = false;
    app.project?.setName(nameDraft);
    nameDraft = app.project?.config.name ?? '';
  }

  function handleKeydown(event: KeyboardEvent) {
    if (event.key === 'Enter') {
      event.preventDefault();
      (event.currentTarget as HTMLInputElement).blur();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      nameDraft = projectName;
      (event.currentTarget as HTMLInputElement).blur();
    }
  }
</script>

<input
  bind:this={nameInput}
  bind:value={nameDraft}
  class={cn(className)}
  title="Rename project"
  aria-label="Project name"
  spellcheck="false"
  {disabled}
  {placeholder}
  onfocus={focusName}
  onblur={commitName}
  onkeydown={handleKeydown}
/>
