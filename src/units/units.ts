// multipliers from each unit to the SI base (m, N, Pa)
export const LENGTH_UNITS = {
  mm: 0.001,
  cm: 0.01,
  m: 1,
  km: 1000,
} as const;

export type LengthUnit = keyof typeof LENGTH_UNITS;

export const FORCE_UNITS = {
  N: 1,
  kN: 1000,
  MN: 1_000_000,
} as const;

export type ForceUnit = keyof typeof FORCE_UNITS;

export const MOMENT_UNITS = {
  Nm: 1,
  kNm: 1000,
  MNm: 1_000_000,
} as const;

export type MomentUnit = keyof typeof MOMENT_UNITS;

export const PRESSURE_UNITS = {
  Pa: 1,
  kPa: 1000,
  MPa: 1_000_000,
  GPa: 1_000_000_000,
} as const;

export type PressureUnit = keyof typeof PRESSURE_UNITS;

export const ANGLE_UNITS = {
  deg: Math.PI / 180,
  rad: 1,
} as const;

export type AngleUnit = keyof typeof ANGLE_UNITS;
