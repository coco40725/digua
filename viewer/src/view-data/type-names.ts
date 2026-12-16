const GENERIC_ARITY = /`(\d+)$/;

export function formatTypeName(name: string): string {
  const arity = Number(GENERIC_ARITY.exec(name)?.[1] ?? 0);

  if (arity === 0) {
    return name;
  }

  const parameters = arity === 1 ? ['T'] : Array.from({ length: arity }, (_, index) => `T${index + 1}`);

  return `${name.replace(GENERIC_ARITY, '')}<${parameters.join(', ')}>`;
}

export function formatGenericDisplayName(id: string, name: string): string {
  if (name.includes('<')) return name;

  const formatted = formatTypeName(name);

  if (formatted !== name) return formatted;

  const arity = GENERIC_ARITY.exec(id)?.[1];

  return arity === undefined ? name : formatTypeName(`${name}\`${arity}`);
}

export function describeClassKey(classKey: string): string {
  if (classKey.startsWith('ts:')) {
    return classKey.split('/').at(-1) ?? classKey;
  }

  return formatTypeName(classKey.split('.').at(-1) ?? classKey);
}
