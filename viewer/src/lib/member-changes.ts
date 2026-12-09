import type { ReviewChange, ReviewChangeKind } from './review-changes';

function isMemberSymbol(symbolId: string, member: string, owner: { key: string; name: string }): boolean {
  if (symbolId === `${owner.key}:${member}`) {
    return true;
  }

  const qualified = `.${owner.name}.${member}`;

  return symbolId.startsWith('cs:') && (symbolId.endsWith(qualified) || symbolId.includes(`${qualified}(`));
}

export function mapMemberChanges(owner: { key: string; name: string; members: readonly string[] }, changes: readonly ReviewChange[]): Map<string, ReviewChangeKind> {
  const kindByMember = new Map<string, ReviewChangeKind>();

  for (const change of changes) {
    const member = owner.members.find((candidate) => change.symbolIds.some((symbolId) => isMemberSymbol(symbolId, candidate, owner)));

    if (member !== undefined) {
      kindByMember.set(member, change.kind);
    }
  }

  return kindByMember;
}
