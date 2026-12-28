<script lang="ts">
  import { onDestroy } from 'svelte';
  import {
    NumericalInput,
    type NumericalInputVariant,
  } from '$lib/components/ui/numerical-input';
  import { app } from '../../app/App';
  import {
    capturePropertyValues,
    previewPropertyValues,
    setPropertyValue,
    type PropertySnapshotEntry,
  } from '../../inspector/apply';
  import type { PropertyState, PropertyValue } from '../../inspector/types';
  import { units } from '../../units/conversion.svelte';
  import { numericDisplayValue, toSI, unitLabel } from './propertyFormatting';

  let {
    property,
    compact = false,
    hideLabel = false,
    disabled = false,
    variant = 'secondary',
    step: stepProp,
    fineStep: fineStepProp,
    dragStep: dragStepProp,
    prefix: prefixProp,
  }: {
    property: PropertyState;
    compact?: boolean;
    hideLabel?: boolean;
    disabled?: boolean;
    variant?: NumericalInputVariant;
    step?: number;
    fineStep?: number;
    dragStep?: number;
    prefix?: string;
  } = $props();

  const descriptor = $derived(property.descriptor);
  const dense = $derived(compact || hideLabel);
  const showLabel = $derived(!dense);
  const prefixed = $derived(compact && !hideLabel);
  const numericValue = $derived(numericDisplayValue(property));
  const numericUnit = $derived(unitLabel(descriptor));
  const isAngle = $derived(descriptor.unit === 'angle');
  const angleSteps = $derived(
    units.angle.unit === 'deg'
      ? { step: 1, fineStep: 0.1, dragStep: 0.5 }
      : { step: 0.01, fineStep: 0.0001, dragStep: 0.001 }
  );
  const step = $derived(stepProp ?? (isAngle ? angleSteps.step : 0.5));
  const fineStep = $derived(
    fineStepProp ?? (isAngle ? angleSteps.fineStep : 0.001)
  );
  const dragStep = $derived(
    dragStepProp ?? (isAngle ? angleSteps.dragStep : 0.01)
  );
  const resolvedPrefix = $derived(
    prefixProp ?? (prefixed ? descriptor.label : undefined)
  );

  let dragSession: {
    originals: PropertySnapshotEntry[];
    value?: PropertyValue;
  } | null = null;

  function commitNumber(displayValue: number) {
    const scene = app.scene;
    if (!scene || disabled) return;
    const si = toSI(displayValue, descriptor.unit);
    if (dragSession) {
      dragSession.value = si;
      previewPropertyValues(
        scene,
        property,
        property.members.map(({ item }) => ({ item, value: si }))
      );
      return;
    }
    setPropertyValue(scene, property, si);
  }

  function beginDrag() {
    const scene = app.scene;
    if (!scene || !descriptor.set || disabled) return;
    dragSession = {
      originals: capturePropertyValues(scene, property),
    };
  }

  function restoreOriginals(session: NonNullable<typeof dragSession>) {
    const scene = app.scene;
    if (scene) previewPropertyValues(scene, property, session.originals);
  }

  function endDrag() {
    const session = dragSession;
    dragSession = null;
    if (!session || !app.scene) return;
    restoreOriginals(session);
    if (session.value !== undefined) {
      setPropertyValue(app.scene, property, session.value);
    }
  }

  onDestroy(() => {
    if (!dragSession) return;
    restoreOriginals(dragSession);
    dragSession = null;
  });
</script>

<div class={dense ? 'min-w-0' : 'ui-field'}>
  {#if showLabel}
    <span class="ui-label" title={descriptor.label}>{descriptor.label}</span>
  {/if}
  <NumericalInput
    value={numericValue}
    mixed={property.mixed}
    placeholder="Mixed"
    precision={units.precision}
    dragSensitivity={0.3}
    {step}
    {fineStep}
    {dragStep}
    prefix={resolvedPrefix}
    prefixClass={prefixed && prefixProp === undefined
      ? 'font-medium'
      : undefined}
    affixClass={dense
      ? variant === 'selected'
        ? 'text-white/60'
        : 'text-muted-foreground'
      : undefined}
    class={dense ? '[&>div]:px-2' : undefined}
    aria-label={dense ? descriptor.label : undefined}
    suffix={numericUnit}
    {variant}
    {disabled}
    onchange={commitNumber}
    ondragstart={beginDrag}
    ondragend={endDrag}
  />
</div>
