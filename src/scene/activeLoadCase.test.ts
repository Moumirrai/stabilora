import { describe, expect, it } from 'vitest';
import { resolveActiveLoadCaseId } from './activeLoadCase';

describe('resolveActiveLoadCaseId', () => {
  it('selects the first load case when none is preferred', () => {
    expect(resolveActiveLoadCaseId(['wind', 'dead'], null)).toBe('wind');
  });

  it('keeps a preferred load case that still exists', () => {
    expect(resolveActiveLoadCaseId(['wind', 'dead'], 'dead')).toBe('dead');
  });

  it('falls back to the first load case when the preferred one is gone', () => {
    expect(resolveActiveLoadCaseId(['wind', 'dead'], 'removed')).toBe('wind');
  });

  it('returns null when the model has no load cases', () => {
    expect(resolveActiveLoadCaseId([], 'wind')).toBeNull();
  });
});
