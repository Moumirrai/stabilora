import type {
  PropertyDescriptor,
  PropertyState,
  PropertyValue,
  Quantity,
} from '../../inspector/types';
import { units } from '../../units/conversion.svelte';

export function fromSI(value: number, unit?: Quantity): number {
  return unit ? units[unit].toDisplay(value, false) : value;
}

export function toSI(value: number, unit?: Quantity): number {
  return unit ? units[unit].toSI(value) : value;
}

export function formatDisplay(
  value: PropertyValue | undefined,
  descriptor: PropertyDescriptor
): string {
  if (value === undefined) return '';
  if (typeof value === 'number') {
    const converted = fromSI(value, descriptor.unit);
    return Number.isFinite(converted)
      ? String(Number(converted.toFixed(units.precision)))
      : '';
  }
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return value;
}

export function formatEdit(
  value: PropertyValue | undefined,
  descriptor: PropertyDescriptor
): string {
  if (value === undefined) return '';
  if (typeof value === 'number') {
    return String(fromSI(value, descriptor.unit));
  }
  return String(value);
}

export function numericDisplayValue(property: PropertyState): number {
  if (property.mixed) return 0;
  const value = Number(property.value ?? 0);
  return fromSI(value, property.descriptor.unit);
}

export function propertyIdentity(property: PropertyState): string {
  const members = property.members
    .map(({ item }) => `${item.kind}:${item.id}`)
    .join(',');
  return `${property.descriptor.id}:${members}`;
}

export function unitLabel(descriptor: PropertyDescriptor): string | undefined {
  return descriptor.unit ? units[descriptor.unit].unit : undefined;
}
