namespace Digua.Extractor.CSharp.Collectors;

/// <summary>把 GraphQL token 解析成定義；不合 GraphQL 語法時回 null。只解析找欄位需要的結構，參數和變數的值只檢查語法。</summary>
public sealed class GraphqlParser(IReadOnlyList<GraphqlToken> tokens)
{
    private static readonly HashSet<string> OperationKeywords = new(StringComparer.Ordinal) { "query", "mutation", "subscription" };
    private const string QueryOperation = "query";
    private const string FragmentKeyword = "fragment";
    private const string OnKeyword = "on";
    private int position;

    public IReadOnlyList<GraphqlDefinition>? ParseDocument()
    {
        var definitions = new List<GraphqlDefinition>();

        while (position < tokens.Count)
        {
            var definition = ParseDefinition();

            if (definition is null)
            {
                return null;
            }

            definitions.Add(definition);
        }

        return definitions.Count == 0 ? null : definitions;
    }

    private GraphqlToken? Peek => position < tokens.Count ? tokens[position] : null;

    private GraphqlDefinition? ParseDefinition()
    {
        if (Peek?.IsPunctuator("{") == true)
        {
            var selections = ParseSelectionSet();

            return selections is null ? null : new GraphqlDefinition(QueryOperation, string.Empty, selections);
        }

        if (Peek?.IsName(FragmentKeyword) == true)
        {
            return ParseFragment();
        }

        return Peek is { Kind: GraphqlTokenKind.Name } keyword && OperationKeywords.Contains(keyword.Text) ? ParseOperation(keyword.Text) : null;
    }

    private GraphqlDefinition? ParseOperation(string operation)
    {
        position++;
        var name = Peek?.Kind == GraphqlTokenKind.Name ? tokens[position++].Text : string.Empty;
        var isHeaderValid = (Peek?.IsPunctuator("(") != true || SkipGroup("(", ")")) && SkipDirectives();
        var selections = isHeaderValid ? ParseSelectionSet() : null;

        return selections is null ? null : new GraphqlDefinition(operation, name, selections);
    }

    private GraphqlDefinition? ParseFragment()
    {
        position++;
        var name = TakeName();
        var isHeaderValid = name is not null && TakeName() == OnKeyword && TakeName() is not null && SkipDirectives();
        var selections = isHeaderValid ? ParseSelectionSet() : null;

        return selections is null ? null : new GraphqlDefinition(null, name!, selections);
    }

    private IReadOnlyList<GraphqlSelection>? ParseSelectionSet()
    {
        if (!TakePunctuator("{"))
        {
            return null;
        }

        var selections = new List<GraphqlSelection>();

        while (Peek is not null && !Peek.IsPunctuator("}"))
        {
            var selection = Peek.IsPunctuator("...") ? ParseFragmentSelection() : ParseField();

            if (selection is null)
            {
                return null;
            }

            selections.Add(selection);
        }

        return TakePunctuator("}") && selections.Count > 0 ? selections : null;
    }

    private GraphqlSelection? ParseField()
    {
        var name = TakeName();

        if (name is not null && TakePunctuator(":"))
        {
            name = TakeName();
        }

        var hasArguments = Peek?.IsPunctuator("(") == true;
        var isValid = name is not null && (!hasArguments || ParseArguments()) && SkipDirectives();
        var children = isValid && Peek?.IsPunctuator("{") == true ? ParseSelectionSet() : [];

        return isValid && children is not null ? new GraphqlSelection(GraphqlSelectionKind.Field, name!, hasArguments, children) : null;
    }

    private GraphqlSelection? ParseFragmentSelection()
    {
        position++;

        if (Peek is { Kind: GraphqlTokenKind.Name } spread && spread.Text != OnKeyword)
        {
            position++;

            return SkipDirectives() ? new GraphqlSelection(GraphqlSelectionKind.FragmentSpread, spread.Text, false, []) : null;
        }

        var isHeaderValid = SkipTypeCondition() && SkipDirectives();
        var children = isHeaderValid ? ParseSelectionSet() : null;

        return children is null ? null : new GraphqlSelection(GraphqlSelectionKind.InlineFragment, string.Empty, false, children);
    }

    private bool SkipTypeCondition()
    {
        if (Peek?.IsName(OnKeyword) != true)
        {
            return true;
        }

        position++;

        return TakeName() is not null;
    }

    private bool ParseArguments()
    {
        position++;

        while (Peek is not null && !Peek.IsPunctuator(")"))
        {
            if (TakeName() is null || !TakePunctuator(":") || !SkipValue())
            {
                return false;
            }
        }

        return TakePunctuator(")");
    }

    private bool SkipValue()
    {
        var token = Peek;

        if (token is null)
        {
            return false;
        }

        if (token.IsPunctuator("$"))
        {
            position++;

            return TakeName() is not null;
        }

        return token.IsPunctuator("[") ? SkipGroup("[", "]") : token.IsPunctuator("{") ? SkipObjectValue() : SkipScalar(token);
    }

    private bool SkipScalar(GraphqlToken token)
    {
        position++;

        return token.Kind != GraphqlTokenKind.Punctuator;
    }

    private bool SkipObjectValue()
    {
        position++;

        while (Peek is not null && !Peek.IsPunctuator("}"))
        {
            if (TakeName() is null || !TakePunctuator(":") || !SkipValue())
            {
                return false;
            }
        }

        return TakePunctuator("}");
    }

    private bool SkipGroup(string open, string close)
    {
        var depth = 0;

        do
        {
            var token = Peek;

            if (token is null)
            {
                return false;
            }

            depth += token.IsPunctuator(open) ? 1 : token.IsPunctuator(close) ? -1 : 0;
            position++;
        }
        while (depth > 0);

        return true;
    }

    private bool SkipDirectives()
    {
        while (Peek?.IsPunctuator("@") == true)
        {
            position++;

            if (TakeName() is null || (Peek?.IsPunctuator("(") == true && !ParseArguments()))
            {
                return false;
            }
        }

        return true;
    }

    private string? TakeName() => Peek?.Kind == GraphqlTokenKind.Name ? tokens[position++].Text : null;

    private bool TakePunctuator(string punctuator)
    {
        if (Peek?.IsPunctuator(punctuator) != true)
        {
            return false;
        }

        position++;

        return true;
    }
}
