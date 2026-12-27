import { activeProject } from '../app/activeProject.svelte';
import { config as appConfig } from '../config/config.svelte';
import type { UnitsConfig } from '../config/config';
import {
  ANGLE_UNITS,
  FORCE_UNITS,
  LENGTH_UNITS,
  MOMENT_UNITS,
  PRESSURE_UNITS,
} from './units';

function activeUnits(): UnitsConfig {
  return activeProject.project?.config.units ?? appConfig.app.newProjectUnits;
}

function activePrecision(): number {
  return (
    activeProject.project?.config.precision ?? appConfig.app.precision
  );
}

function roundTo(value: number, precision: number): number {
  return Number(value.toFixed(precision));
}

function createQuantity<U extends string>(
  getUnit: () => U,
  factors: Readonly<Record<U, number>>
) {
  return {
    get unit(): U {
      return getUnit();
    },
    toDisplay(si: number, round = true): number {
      const value = si / factors[getUnit()];
      return round ? roundTo(value, activePrecision()) : value;
    },
    toSI(value: number): number {
      return value * factors[getUnit()];
    },
  };
}

function createCompositeQuantity(
  getUnit: () => string,
  getFactor: () => number
) {
  return {
    get unit(): string {
      return getUnit();
    },
    toDisplay(si: number, round = true): number {
      const value = si / getFactor();
      return round ? roundTo(value, activePrecision()) : value;
    },
    toSI(value: number): number {
      return value * getFactor();
    },
  };
}

export const units = {
  get precision(): number {
    return activePrecision();
  },
  length: createQuantity(() => activeUnits().length, LENGTH_UNITS),
  force: createQuantity(() => activeUnits().force, FORCE_UNITS),
  moment: createQuantity(() => activeUnits().moment, MOMENT_UNITS),
  pressure: createQuantity(() => activeUnits().pressure, PRESSURE_UNITS),
  angle: createQuantity(() => activeUnits().angle, ANGLE_UNITS),
  translationalStiffness: createCompositeQuantity(
    () => {
      const active = activeUnits();
      return `${active.force}/${active.length}`;
    },
    () => {
      const active = activeUnits();
      return FORCE_UNITS[active.force] / LENGTH_UNITS[active.length];
    }
  ),
  rotationalStiffness: createCompositeQuantity(
    () => `${activeUnits().moment}/${activeUnits().angle}`,
    () => {
      const active = activeUnits();
      return MOMENT_UNITS[active.moment] / ANGLE_UNITS[active.angle];
    }
  ),
};
