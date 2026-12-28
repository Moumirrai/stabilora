import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SIDEBAR_CONFIG,
  SIDEBAR_MAX_WIDTH,
  SIDEBAR_MIN_WIDTH,
  mergeAppConfig,
  mergeUnits,
} from './config';

describe('mergeUnits angle unit', () => {
  it('defaults missing angle units to radians', () => {
    expect(
      mergeUnits({
        length: 'mm',
        force: 'N',
        moment: 'Nm',
        pressure: 'kPa',
      })
    ).toEqual({
      length: 'mm',
      force: 'N',
      moment: 'Nm',
      pressure: 'kPa',
      angle: 'rad',
    });
  });

  it('preserves valid angle units and rejects invalid ones', () => {
    expect(mergeUnits({ angle: 'deg' }).angle).toBe('deg');
    expect(mergeUnits({ angle: 'rad' }).angle).toBe('rad');
    expect(mergeUnits({ angle: 'turn' }).angle).toBe('rad');
  });
});

describe('mergeAppConfig save format', () => {
  it('defaults to PNG and accepts JSON', () => {
    expect(mergeAppConfig({}).saveFormat).toBe('png');
    expect(mergeAppConfig({ saveFormat: 'json' }).saveFormat).toBe('json');
    expect(mergeAppConfig({ saveFormat: 'pdf' }).saveFormat).toBe('png');
  });
});

describe('mergeAppConfig sidebar state', () => {
  it('falls back to the default sidebar state when missing', () => {
    expect(mergeAppConfig({}).sidebar).toEqual(DEFAULT_SIDEBAR_CONFIG);
  });

  it('preserves valid saved sidebar state', () => {
    expect(
      mergeAppConfig({ sidebar: { docked: false, width: 420 } }).sidebar
    ).toEqual({ docked: false, width: 420 });
  });

  it('clamps saved widths and falls back for invalid fields', () => {
    expect(
      mergeAppConfig({ sidebar: { docked: false, width: 10 } }).sidebar
    ).toEqual({ docked: false, width: SIDEBAR_MIN_WIDTH });
    expect(
      mergeAppConfig({ sidebar: { docked: 'yes', width: 9999 } }).sidebar
    ).toEqual({ docked: true, width: SIDEBAR_MAX_WIDTH });
    expect(
      mergeAppConfig({ sidebar: { docked: false, width: 'wide' } }).sidebar
    ).toEqual({ docked: false, width: DEFAULT_SIDEBAR_CONFIG.width });
  });
});
