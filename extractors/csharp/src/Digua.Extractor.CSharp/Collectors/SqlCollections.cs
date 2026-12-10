using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Microsoft.CodeAnalysis.Operations;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>SQL 片段放進集合再取出來：陣列、List、HashSet 的初始值和 Add，經過 Select、OrderBy、Distinct、ToArray；Dictionary 照 key 查值。</summary>
public sealed class SqlCollections(SqlTextResolver resolver)
{
    private const string EnumerableType = "System.Linq.Enumerable";
    private const string HashSetType = "System.Collections.Generic.HashSet<T>";
    private static readonly HashSet<string> SequenceTypes = ["System.Collections.Generic.List<T>", HashSetType];
    private static readonly HashSet<string> DictionaryTypes = ["System.Collections.Generic.Dictionary<TKey, TValue>"];
    private static readonly HashSet<string> ReorderingMethods = ["OrderBy", "OrderByDescending", "ThenBy", "ThenByDescending", "ToArray", "ToList", "ToHashSet", "AsEnumerable", "Distinct"];

    private static readonly HashSet<string> ReadingMembers =
        ["Any", "All", "Count", "Length", "Contains", "ContainsKey", "TryGetValue", "Keys", "Values", "Select", "Where", "OrderBy", "OrderByDescending", "Distinct", "ToArray", "ToList", "First", "FirstOrDefault"];

    /// <summary>集合裡依序的每一個元素；有沒看過的寫法（傳給別的方法、Remove、重新賦值）時是 null。</summary>
    public IReadOnlyList<SqlValues>? ListElements(IOperation value, SemanticModel model, SqlFrame frame)
    {
        if (frame.IsExhausted)
        {
            return null;
        }

        var deeper = frame.Deeper();

        return value switch
        {
            IConversionOperation conversion => ListElements(conversion.Operand, model, deeper),
            IArrayCreationOperation { Initializer: { } initializer } => initializer.ElementValues.Select(element => ResolveElement(element, model, deeper)).ToList(),
            IObjectCreationOperation creation when IsType(creation.Type, SequenceTypes) => ListInitialElements(creation, model, deeper),
            ILocalReferenceOperation local => ListLocalElements(local.Local, model, deeper),
            IInvocationOperation invocation when IsEnumerableMethod(invocation.TargetMethod) => ListQueryElements(invocation, model, deeper),
            _ => null,
        };
    }

    /// <summary>Dictionary 區域變數用 key 查出來的值；key 還原不出來時取每一個值。</summary>
    public SqlValues? ResolveLookup(ElementAccessExpressionSyntax access, SemanticModel model, SqlFrame frame)
    {
        var entries = model.GetSymbolInfo(access.Expression).Symbol is ILocalSymbol local ? ListLocalEntries(local, model, frame) : null;

        if (entries is null || access.ArgumentList.Arguments is not [var keyArgument])
        {
            return null;
        }

        var key = resolver.ResolveText(keyArgument.Expression, model, frame);
        var matches = key is null || key.IsPartial ? entries : entries.Where(entry => entry.Key is not null && entry.Key.Texts.Intersect(key.Texts).Any());

        return SqlValues.Union(matches.Select(entry => entry.Value));
    }

    private static bool IsType(ITypeSymbol? type, HashSet<string> names) => type is not null && names.Contains(type.OriginalDefinition.ToDisplayString());

    private static bool IsEnumerableMethod(IMethodSymbol method) => (method.ReducedFrom ?? method).ContainingType.ToDisplayString() == EnumerableType;

    private static bool IsStringJoin(InvocationExpressionSyntax invocation, SemanticModel model)
    {
        return model.GetSymbolInfo(invocation).Symbol is IMethodSymbol { Name: nameof(string.Join), ContainingType.SpecialType: SpecialType.System_String };
    }

    private static IReadOnlyList<SqlValues> DistinctElements(IEnumerable<SqlValues> elements) => elements.DistinctBy(element => string.Join('\0', element.Texts)).ToList();

    /// <summary>區域變數被用到的一個地方：Add 的引數、只讀取的用法，或看不懂的用法（null）。</summary>
    private static SeparatedSyntaxList<ArgumentSyntax>? ClassifyReference(IdentifierNameSyntax reference, SemanticModel model)
    {
        return reference.Parent switch
        {
            MemberAccessExpressionSyntax { Name.Identifier.ValueText: "Add", Parent: InvocationExpressionSyntax add } access when access.Expression == reference => add.ArgumentList.Arguments,
            MemberAccessExpressionSyntax access when access.Expression == reference && ReadingMembers.Contains(access.Name.Identifier.ValueText) => [],
            ArgumentSyntax { Parent.Parent: InvocationExpressionSyntax invocation } when IsStringJoin(invocation, model) => [],
            ForEachStatementSyntax loop when loop.Expression == reference => [],
            ElementAccessExpressionSyntax element when element.Expression == reference && !IsAssigned(element) => [],
            _ => null,
        };
    }

    private static bool IsAssigned(ExpressionSyntax target) => target.Parent is AssignmentExpressionSyntax assignment && assignment.Left == target;

    private static List<SeparatedSyntaxList<ArgumentSyntax>>? ListAdds(ILocalSymbol local, SemanticModel model)
    {
        var references = SqlLocalValues.ListReferences(local, model);
        var adds = new List<SeparatedSyntaxList<ArgumentSyntax>>();

        foreach (var reference in references ?? [])
        {
            if (ClassifyReference(reference, model) is not { } arguments)
            {
                return null;
            }

            if (arguments.Count > 0)
            {
                adds.Add(arguments);
            }
        }

        return references is null ? null : adds;
    }

    private SqlValues ResolveElement(IOperation element, SemanticModel model, SqlFrame frame)
    {
        return element.Syntax is ExpressionSyntax expression ? resolver.ResolvePiece(expression, model, frame) : SqlValues.Of(SqlTextResolver.Hole);
    }

    private IReadOnlyList<SqlValues>? ListInitialElements(IObjectCreationOperation creation, SemanticModel model, SqlFrame frame)
    {
        var initializers = creation.Initializer?.Initializers ?? [];
        var hasSourceArgument = creation.Arguments.Any(argument => argument.Value.Type?.SpecialType != SpecialType.System_Int32);

        if (hasSourceArgument || initializers.Any(initializer => initializer is not IInvocationOperation { Arguments.Length: 1 }))
        {
            return null;
        }

        return initializers.Select(initializer => ResolveElement(((IInvocationOperation)initializer).Arguments[0].Value, model, frame)).ToList();
    }

    private IReadOnlyList<SqlValues>? ListLocalElements(ILocalSymbol local, SemanticModel model, SqlFrame frame)
    {
        var initializer = SqlLocalValues.FindInitializer(local) is { } syntax ? model.GetOperation(syntax) : null;
        var initial = initializer is null ? null : ListElements(initializer, model, frame);
        var adds = ListAdds(local, model);

        if (initial is null || adds is null || adds.Any(arguments => arguments.Count != 1))
        {
            return null;
        }

        var elements = initial.Concat(adds.Select(arguments => resolver.ResolvePiece(arguments[0].Expression, model, frame)));

        return local.Type.OriginalDefinition.ToDisplayString() == HashSetType ? DistinctElements(elements) : elements.ToList();
    }

    private IReadOnlyList<SqlValues>? ListQueryElements(IInvocationOperation invocation, SemanticModel model, SqlFrame frame)
    {
        var name = invocation.TargetMethod.Name;
        var source = invocation.Arguments.FirstOrDefault()?.Value;
        var elements = source is null ? null : ListElements(source, model, frame);

        if (name == nameof(Enumerable.Select) && invocation.Arguments is [_, { Value: IDelegateCreationOperation { Target: IAnonymousFunctionOperation selector } }])
        {
            return MapSelect(elements, selector, model, frame);
        }

        if (!ReorderingMethods.Contains(name) || elements is null)
        {
            return null;
        }

        return name == nameof(Enumerable.Distinct) ? DistinctElements(elements) : elements;
    }

    private IReadOnlyList<SqlValues>? MapSelect(IReadOnlyList<SqlValues>? elements, IAnonymousFunctionOperation selector, SemanticModel model, SqlFrame frame)
    {
        if (selector.Syntax is not LambdaExpressionSyntax { ExpressionBody: { } body })
        {
            return null;
        }

        if (elements is null || selector.Symbol.Parameters.IsEmpty)
        {
            return [resolver.ResolvePiece(body, model, frame)];
        }

        var parameter = selector.Symbol.Parameters[0];

        return elements.Select(element => MapElement(element, parameter, body, model, frame)).ToList();
    }

    private SqlValues MapElement(SqlValues element, IParameterSymbol parameter, ExpressionSyntax body, SemanticModel model, SqlFrame frame)
    {
        var mapped = element.Texts.Select(text => resolver.ResolveText(body, model, frame.Bind(parameter, SqlValues.Of(text))));
        var unknown = element.IsPartial ? new SqlValues?[] { null } : [];

        return SqlValues.Union(mapped.Concat(unknown)) ?? SqlValues.Of(SqlTextResolver.Hole);
    }

    private List<(SqlValues? Key, SqlValues? Value)>? ListLocalEntries(ILocalSymbol local, SemanticModel model, SqlFrame frame)
    {
        var creation = SqlLocalValues.FindInitializer(local) is { } syntax ? model.GetOperation(syntax) as IObjectCreationOperation : null;
        var adds = IsType(creation?.Type, DictionaryTypes) && creation!.Arguments.IsEmpty ? ListAdds(local, model) : null;
        var initializers = creation?.Initializer?.Initializers ?? [];

        if (adds is null || adds.Any(arguments => arguments.Count != 2))
        {
            return null;
        }

        var initialEntries = initializers.Select(initializer => ReadEntry(initializer, model, frame)).ToList();
        var addedEntries = adds.Select(arguments => (resolver.ResolveText(arguments[0].Expression, model, frame), resolver.ResolveText(arguments[1].Expression, model, frame)));

        return initialEntries.Concat(addedEntries).ToList();
    }

    private (SqlValues? Key, SqlValues? Value) ReadEntry(IOperation initializer, SemanticModel model, SqlFrame frame)
    {
        var (key, value) = initializer switch
        {
            IInvocationOperation { Arguments: [var keyArgument, var valueArgument] } => (keyArgument.Value, valueArgument.Value),
            ISimpleAssignmentOperation { Target: IPropertyReferenceOperation { Arguments: [var keyArgument] } } assignment => (keyArgument.Value, assignment.Value),
            _ => (null, null),
        };

        return (ResolveOperation(key, model, frame), ResolveOperation(value, model, frame));
    }

    private SqlValues? ResolveOperation(IOperation? operation, SemanticModel model, SqlFrame frame)
    {
        return operation?.Syntax is ExpressionSyntax expression ? resolver.ResolveText(expression, model, frame) : null;
    }
}
