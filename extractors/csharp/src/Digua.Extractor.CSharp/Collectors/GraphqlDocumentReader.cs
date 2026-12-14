namespace Digua.Extractor.CSharp.Collectors;

/// <summary>從一段文字讀出 GraphQL operation；只寫 selection 的文字（沒有外層大括號）也接受。至少要有一個欄位帶參數或子欄位才算 GraphQL。</summary>
public static class GraphqlDocumentReader
{
    private const string IntrospectionPrefix = "__";
    private const int MaxSelectionDepth = 12;
    private static readonly GraphqlToken OpenBrace = new(GraphqlTokenKind.Punctuator, "{");
    private static readonly GraphqlToken CloseBrace = new(GraphqlTokenKind.Punctuator, "}");

    public static IReadOnlyList<GraphqlOperationTarget> ReadTargets(string text)
    {
        var tokens = GraphqlTokens.FindTokens(text);

        if (tokens is null || tokens.Count == 0)
        {
            return [];
        }

        var definitions = new GraphqlParser(tokens).ParseDocument() ?? new GraphqlParser([OpenBrace, .. tokens, CloseBrace]).ParseDocument();

        return definitions is null || !definitions.Any(HasShapedField) ? [] : ListTargets(definitions);
    }

    private static bool HasShapedField(GraphqlDefinition definition) => definition.Selections.Any(IsShaped);

    private static bool IsShaped(GraphqlSelection selection) => selection.HasArguments || selection.Children.Count > 0;

    private static List<GraphqlOperationTarget> ListTargets(IReadOnlyList<GraphqlDefinition> definitions)
    {
        var fragmentsByName = definitions
            .Where(definition => definition.Operation is null)
            .GroupBy(definition => definition.Name, StringComparer.Ordinal)
            .ToDictionary(group => group.Key, group => group.First(), StringComparer.Ordinal);
        var targets = new List<GraphqlOperationTarget>();

        foreach (var operation in definitions.Where(definition => definition.Operation is not null))
        {
            var fieldPaths = CollectFieldPaths(operation.Selections, string.Empty, fragmentsByName, [], 0);
            var rootFields = fieldPaths.Where(fieldPath => !fieldPath.Contains('.')).ToList();

            if (rootFields.Count > 0)
            {
                targets.Add(new GraphqlOperationTarget(operation.Operation!, rootFields, fieldPaths.Where(fieldPath => fieldPath.Contains('.')).ToList()));
            }
        }

        return targets;
    }

    private static List<string> CollectFieldPaths(IReadOnlyList<GraphqlSelection> selections, string parentPath, Dictionary<string, GraphqlDefinition> fragmentsByName, HashSet<string> visitedFragments, int depth)
    {
        if (depth >= MaxSelectionDepth)
        {
            return [];
        }

        return selections
            .SelectMany(selection => CollectSelectionPaths(selection, parentPath, fragmentsByName, visitedFragments, depth))
            .Distinct(StringComparer.Ordinal)
            .ToList();
    }

    private static List<string> CollectSelectionPaths(GraphqlSelection selection, string parentPath, Dictionary<string, GraphqlDefinition> fragmentsByName, HashSet<string> visitedFragments, int depth)
    {
        if (selection.Kind == GraphqlSelectionKind.InlineFragment)
        {
            return CollectFieldPaths(selection.Children, parentPath, fragmentsByName, visitedFragments, depth + 1);
        }

        if (selection.Kind == GraphqlSelectionKind.FragmentSpread)
        {
            return CollectSpreadPaths(selection.Name, parentPath, fragmentsByName, visitedFragments, depth);
        }

        if (selection.Name.StartsWith(IntrospectionPrefix, StringComparison.Ordinal))
        {
            return [];
        }

        var fieldPath = parentPath.Length == 0 ? selection.Name : $"{parentPath}.{selection.Name}";

        return [fieldPath, .. CollectFieldPaths(selection.Children, fieldPath, fragmentsByName, visitedFragments, depth + 1)];
    }

    private static List<string> CollectSpreadPaths(string fragmentName, string parentPath, Dictionary<string, GraphqlDefinition> fragmentsByName, HashSet<string> visitedFragments, int depth)
    {
        if (visitedFragments.Contains(fragmentName) || !fragmentsByName.TryGetValue(fragmentName, out var fragment))
        {
            return [];
        }

        var nextVisited = new HashSet<string>(visitedFragments, StringComparer.Ordinal) { fragmentName };

        return CollectFieldPaths(fragment.Selections, parentPath, fragmentsByName, nextVisited, depth + 1);
    }
}
