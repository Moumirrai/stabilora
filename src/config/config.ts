import {
  ANGLE_UNITS,
  FORCE_UNITS,
  LENGTH_UNITS,
  MOMENT_UNITS,
  PRESSURE_UNITS,
  type AngleUnit,
  type ForceUnit,
  type LengthUnit,
  type MomentUnit,
  type PressureUnit,
} from '../units/units';

export interface UnitsConfig {
  length: LengthUnit;
  force: ForceUnit;
  moment: MomentUnit;
  pressure: PressureUnit;
  angle: AngleUnit;
}

export function unitsEqual(a: UnitsConfig, b: UnitsConfig): boolean {
  return (
    a.length === b.length &&
    a.force === b.force &&
    a.moment === b.moment &&
    a.pressure === b.pressure &&
    a.angle === b.angle
  );
}

export interface SidebarConfig {
  docked: boolean;
  width: number;
}

export type ProjectFileFormat = 'png' | 'json';

export interface AppConfig {
  version: 1;
  newProjectUnits: UnitsConfig;
  precision: number;
  saveFormat: ProjectFileFormat;
  sidebar: SidebarConfig;
}

export interface ProjectConfig {
  id: string;
  name: string;
  units: UnitsConfig;
  precision: number;
}

export const APP_CONFIG_KEY = 'stabilora:app-config';

export const DEFAULT_UNITS: UnitsConfig = {
  length: 'm',
  force: 'kN',
  moment: 'kNm',
  pressure: 'MPa',
  angle: 'rad',
};

export const DEFAULT_PRECISION = 3;

export const SIDEBAR_MIN_WIDTH = 250;
export const SIDEBAR_MAX_WIDTH = 600;

export const DEFAULT_SIDEBAR_CONFIG: SidebarConfig = {
  docked: true,
  width: 350,
};

export const DEFAULT_APP_CONFIG = {
  version: 1,
  newProjectUnits: DEFAULT_UNITS,
  precision: DEFAULT_PRECISION,
  saveFormat: 'png',
  sidebar: DEFAULT_SIDEBAR_CONFIG,
} satisfies AppConfig;

export function createProjectConfig(
  units: UnitsConfig = DEFAULT_UNITS,
  precision: number = DEFAULT_PRECISION
): ProjectConfig {
  return {
    id: crypto.randomUUID(),
    name: 'Untitled',
    units: { ...units },
    precision,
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
    pressure: unitKey(saved.pressure, PRESSURE_UNITS, DEFAULT_UNITS.pressure),
    angle: unitKey(saved.angle, ANGLE_UNITS, DEFAULT_UNITS.angle),
  };
}

function mergePrecision(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.min(10, Math.round(value)))
    : DEFAULT_PRECISION;
}

function mergeSaveFormat(value: unknown): ProjectFileFormat {
  return value === 'json' ? 'json' : 'png';
}

function mergeSidebar(value: unknown): SidebarConfig {
  const saved = asRecord(value);
  const width =
    typeof saved.width === 'number' && Number.isFinite(saved.width)
      ? Math.max(
          SIDEBAR_MIN_WIDTH,
          Math.min(SIDEBAR_MAX_WIDTH, Math.round(saved.width))
        )
      : DEFAULT_SIDEBAR_CONFIG.width;
  return {
    docked:
      typeof saved.docked === 'boolean'
        ? saved.docked
        : DEFAULT_SIDEBAR_CONFIG.docked,
    width,
  };
}

export function mergeAppConfig(value: unknown): AppConfig {
  const saved = asRecord(value);
  return {
    version: 1,
    newProjectUnits: mergeUnits(saved.newProjectUnits),
    precision: mergePrecision(saved.precision),
    saveFormat: mergeSaveFormat(saved.saveFormat),
    sidebar: mergeSidebar(saved.sidebar),
  };
}
