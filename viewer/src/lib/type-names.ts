const GENERIC_ARITY = /`(\d+)$/;

export function formatTypeName(name: string): string {
  const arity = Number(GENERIC_ARITY.exec(name)?.[1] ?? 0);

  if (arity === 0) {
    return name;
  }

  const parameters = arity === 1 ? ['T'] : Array.from({ length: arity }, (_, index) => `T${index + 1}`);

  return `${name.replace(GENERIC_ARITY, '')}<${parameters.join(', ')}>`;
}

export function describeClassKey(classKey: string): string {
  return formatTypeName(classKey.split('.').at(-1) ?? classKey);
}
