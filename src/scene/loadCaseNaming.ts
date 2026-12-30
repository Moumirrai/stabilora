export function nextLoadCaseName(names: readonly string[]): string {
  const usedNames = new Set(names);
  let index = 1;
  while (usedNames.has(`Load case ${index}`)) index++;
  return `Load case ${index}`;
}
