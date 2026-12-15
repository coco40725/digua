using System.Text.RegularExpressions;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>規則裡的一個 namespace 條件，照工具自己的意思比對。</summary>
public sealed record NamespaceMatcher(NamespaceMatchKind Kind, string Text)
{
    private static readonly TimeSpan PatternTimeout = TimeSpan.FromSeconds(1);

    public bool Matches(string namespaceName)
    {
        return Kind switch
        {
            NamespaceMatchKind.Exact => namespaceName == Text,
            NamespaceMatchKind.OrBelow => namespaceName == Text || namespaceName.StartsWith(Text + ".", StringComparison.Ordinal),
            NamespaceMatchKind.Prefix => namespaceName.StartsWith(Text, StringComparison.Ordinal),
            _ => Regex.IsMatch(namespaceName, Text, RegexOptions.None, PatternTimeout),
        };
    }

    public bool IsValid()
    {
        if (Kind != NamespaceMatchKind.Pattern)
        {
            return true;
        }

        try
        {
            _ = new Regex(Text, RegexOptions.None, PatternTimeout);

            return true;
        }
        catch (ArgumentException)
        {
            return false;
        }
    }
}
