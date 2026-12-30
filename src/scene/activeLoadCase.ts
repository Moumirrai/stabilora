export function resolveActiveLoadCaseId(
  loadCaseIds: readonly string[],
  preferredId: string | null
): string | null {
  if (preferredId !== null && loadCaseIds.includes(preferredId)) {
    return preferredId;
  }
  return loadCaseIds[0] ?? null;
}
