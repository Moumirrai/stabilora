export type SettingsSection = 'display' | 'defaults' | 'project';

class SettingsDialogState {
  open = $state(false);
  section = $state<SettingsSection>('display');

  show(section: SettingsSection = 'display'): void {
    this.section = section;
    this.open = true;
  }
}

export const settingsDialog = new SettingsDialogState();
