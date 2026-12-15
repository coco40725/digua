namespace Digua.Extractor.CSharp.Collectors;

/// <summary>由左到右用 And、Or 接起來的 namespace 條件，挑出 repo 裡符合的 namespace。</summary>
public sealed record NamespaceSelection(NamespaceMatcher First, IReadOnlyList<(bool IsOr, NamespaceMatcher Matcher)> Rest)
{
    public IReadOnlyList<string> Select(IReadOnlyCollection<string> namespaceNames)
    {
        var selected = namespaceNames.Where(First.Matches).ToHashSet(StringComparer.Ordinal);

        foreach (var (isOr, matcher) in Rest)
        {
            var matched = namespaceNames.Where(matcher.Matches);

            selected = isOr ? [.. selected.Union(matched)] : [.. selected.Intersect(matched)];
        }

        return [.. selected.Order(StringComparer.Ordinal)];
    }
}
