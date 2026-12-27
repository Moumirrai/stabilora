import { afterEach, describe, expect, it } from 'vitest';
import { activeProject } from '../app/activeProject.svelte';
import { DEFAULT_UNITS, type UnitsConfig } from '../config/config';
import { config } from '../config/config.svelte';
import { units } from './conversion.svelte';

const originalUnits = { ...config.app.newProjectUnits };

function setUnits(angle: UnitsConfig['angle'], moment: UnitsConfig['moment']) {
  config.app.newProjectUnits = { ...DEFAULT_UNITS, angle, moment };
}

afterEach(() => {
  activeProject.project = null;
  config.app.newProjectUnits = { ...originalUnits };
});

describe('angle units', () => {
  it('defaults to radians', () => {
    setUnits('rad', 'kNm');

    expect(units.angle.unit).toBe('rad');
    expect(units.angle.toDisplay(Math.PI, false)).toBeCloseTo(Math.PI);
    expect(units.angle.toSI(Math.PI)).toBeCloseTo(Math.PI);
    expect(units.rotationalStiffness.unit).toBe('kNm/rad');
    expect(units.rotationalStiffness.toSI(1)).toBe(1000);
  });

  it('converts angles and rotational stiffness to degrees', () => {
    setUnits('deg', 'kNm');

    expect(units.angle.unit).toBe('deg');
    expect(units.angle.toDisplay(Math.PI / 2, false)).toBeCloseTo(90);
    expect(units.angle.toSI(45)).toBeCloseTo(Math.PI / 4);
    expect(units.rotationalStiffness.unit).toBe('kNm/deg');
    expect(units.rotationalStiffness.toSI(1)).toBeCloseTo(
      1000 / (Math.PI / 180)
    );
    expect(
      units.rotationalStiffness.toDisplay(1000 / (Math.PI / 180), false)
    ).toBeCloseTo(1);
  });
});
