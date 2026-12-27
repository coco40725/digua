using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>建構子收下的 SQL 是哪個類別 new 的時候傳進來的；同一句也可能從別的地方來時不記。</summary>
public sealed class SqlHolders(SqlTextResolver resolver, CallerIndex callers)
{
    private readonly Dictionary<INamedTypeSymbol, HeldConstructions> constructionsByType = new(SymbolEqualityComparer.Default);

    public IReadOnlyDictionary<string, List<string>> MapHolders(ExpressionSyntax sqlExpression, SemanticModel model)
    {
        var type = model.GetEnclosingSymbol(sqlExpression.SpanStart)?.ContainingType?.OriginalDefinition;
        var constructions = type is null ? null : LoadConstructions(type);

        if (constructions is null || constructions.HoldersBySite.IsEmpty)
        {
            return new Dictionary<string, List<string>>(StringComparer.Ordinal);
        }

        var sharedTexts = ListTexts(sqlExpression, model, constructions).ToHashSet(StringComparer.Ordinal);

        return constructions.HoldersBySite
            .SelectMany(pair => ListTexts(sqlExpression, model, constructions with { Only = pair.Key }).Select(text => (Text: text, Holder: SymbolIds.CreateId(pair.Value))))
            .Where(pair => !sharedTexts.Contains(pair.Text))
            .GroupBy(pair => pair.Text, pair => pair.Holder, StringComparer.Ordinal)
            .ToDictionary(group => group.Key, group => group.Distinct(StringComparer.Ordinal).Order(StringComparer.Ordinal).ToList(), StringComparer.Ordinal);
    }

    private HeldConstructions LoadConstructions(INamedTypeSymbol type)
    {
        if (!constructionsByType.TryGetValue(type, out var constructions))
        {
            constructions = HeldConstructions.Find(type, callers);
            constructionsByType[type] = constructions;
        }

        return constructions;
    }

    private IReadOnlyList<string> ListTexts(ExpressionSyntax sqlExpression, SemanticModel model, HeldConstructions constructions)
    {
        return resolver.ResolveText(sqlExpression, model, SqlFrame.Start with { Constructions = constructions })?.Texts ?? [];
    }
}
