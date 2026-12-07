const CSHARP_MEMBER = /^cs:[^:]+:[A-Z]:([^(#]+)/;

export function formatSymbolName(symbolId: string, name: string): string {
  if (!name.startsWith('cs:') && !name.startsWith('ts:')) {
    return name;
  }

  const member = CSHARP_MEMBER.exec(symbolId)?.[1];

  if (member !== undefined) {
    return member.split('.').slice(-2).join('.');
  }

  return symbolId.split(':').at(-1) ?? symbolId;
}

export function isInterfaceMember(symbolId: string): boolean {
  const typeName = CSHARP_MEMBER.exec(symbolId)?.[1]?.split('.').at(-2) ?? '';

  return /^I[A-Z]/.test(typeName);
}
