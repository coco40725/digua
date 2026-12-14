export function listMatchingBranches(branches: readonly string[], query: string): string[] {
  const needle = query.trim().toLowerCase();

  if (needle === '' || branches.includes(query.trim())) return [...branches];

  return branches.filter((branch) => branch.toLowerCase().includes(needle));
}
