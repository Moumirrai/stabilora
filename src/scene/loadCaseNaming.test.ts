import { describe, expect, it } from 'vitest';
import { nextLoadCaseName } from './loadCaseNaming';

describe('nextLoadCaseName', () => {
  it('starts at Load case 1 when no generated names exist', () => {
    expect(nextLoadCaseName(['Wind+Dead'])).toBe('Load case 1');
  });

  it('fills the first free generated name', () => {
    expect(nextLoadCaseName(['Load case 1', 'Load case 3', 'Wind+Dead'])).toBe(
      'Load case 2'
    );
  });

  it('advances past a consecutive prefix', () => {
    expect(nextLoadCaseName(['Load case 1', 'Load case 2'])).toBe(
      'Load case 3'
    );
  });
});
