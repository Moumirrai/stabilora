export interface ConfirmDialogOptions {
  title: string;
  description: string;
  confirmLabel: string;
}

class ConfirmDialogState {
  open = $state(false);
  title = $state('');
  description = $state('');
  confirmLabel = $state('');
  #resolve: ((confirmed: boolean) => void) | null = null;

  ask(options: ConfirmDialogOptions): Promise<boolean> {
    this.#resolve?.(false);
    this.title = options.title;
    this.description = options.description;
    this.confirmLabel = options.confirmLabel;
    this.open = true;
    return new Promise((resolve) => {
      this.#resolve = resolve;
    });
  }

  answer(confirmed: boolean): void {
    const resolve = this.#resolve;
    if (!resolve) return;
    this.#resolve = null;
    this.open = false;
    resolve(confirmed);
  }
}

export const confirmDialog = new ConfirmDialogState();
