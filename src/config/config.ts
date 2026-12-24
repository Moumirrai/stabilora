import {
  FORCE_UNITS,
  LENGTH_UNITS,
  MOMENT_UNITS,
  type ForceUnit,
  type LengthUnit,
  type MomentUnit,
} from '../units/units';

export interface UnitsConfig {
  length: LengthUnit;
  force: ForceUnit;
  moment: MomentUnit;
}

export interface AppConfig {
  version: 1;
  newProjectUnits: UnitsConfig;
}

export interface ProjectConfig {
  id: string;
  name: string;
  units: UnitsConfig;
}

export const APP_CONFIG_KEY = 'stabilora:app-config';

export const DEFAULT_UNITS: UnitsConfig = {
  length: 'm',
  force: 'kN',
  moment: 'kNm',
};

export const DEFAULT_APP_CONFIG = {
  version: 1,
  newProjectUnits: DEFAULT_UNITS,
} satisfies AppConfig;

export function createProjectConfig(
  units: UnitsConfig = DEFAULT_UNITS
): ProjectConfig {
  return {
    id: crypto.randomUUID(),
    name: 'Untitled',
    units: { ...units },
  };
}

function unitKey<T extends string>(
  value: unknown,
  units: Record<T, number>,
  fallback: T
): T {
  return typeof value === 'string' && Object.hasOwn(units, value)
    ? (value as T)
    : fallback;
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function mergeUnits(value: unknown): UnitsConfig {
  const saved = asRecord(value);
  return {
    length: unitKey(saved.length, LENGTH_UNITS, DEFAULT_UNITS.length),
    force: unitKey(saved.force, FORCE_UNITS, DEFAULT_UNITS.force),
    moment: unitKey(saved.moment, MOMENT_UNITS, DEFAULT_UNITS.moment),
  };
}

export function mergeAppConfig(value: unknown): AppConfig {
  const saved = asRecord(value);
  return {
    version: 1,
    newProjectUnits: mergeUnits(saved.newProjectUnits),
  };
}
