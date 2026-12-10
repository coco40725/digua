using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Microsoft.CodeAnalysis.Operations;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>搜尋引擎 client 呼叫打哪些 index：參數、descriptor lambda、request 建構子裡型別是 Indices 或 IndexName 的參數、原始請求路徑的第一段，用字串推算讀出可能的值；都沒給時用 DefaultIndex。</summary>
public static class SearchIndexNames
{
    private const string TransportNamespace = "Elastic.Transport";
    private const string PathParameter = "path";
    private const string AliasNamesType = "Names";

    private static readonly HashSet<string> IndexTypeNames = new(StringComparer.Ordinal) { "Indices", "IndexName" };

    public static IReadOnlyList<ExternalQualifiers> ReadQualifiers(IInvocationOperation? operation, string sdkNamespace, SourceContext context)
    {
        var indexArgument = operation is null ? null : FindIndexArgument(operation, sdkNamespace, context.Model);

        if (indexArgument is null)
        {
            var defaultIndex = context.SearchDefaultIndexes.FindDefaultIndex(sdkNamespace);

            return [new ExternalQualifiers(defaultIndex, defaultIndex, defaultIndex is null)];
        }

        var candidates = context.StringValues.Evaluate(indexArgument.Value);
        var names = (candidates?.Values ?? []).Select(value => ReadIndexName(value, sdkNamespace)).OfType<string>().Distinct(StringComparer.Ordinal).ToList();
        var isGuessed = candidates is not { IsExact: true } || names.Count != 1;

        return names.Count == 0 ? [new ExternalQualifiers(null, null, true)] : names.Select(name => new ExternalQualifiers(name, name, isGuessed)).ToList();
    }

    private static IArgumentOperation? FindIndexArgument(IInvocationOperation operation, string sdkNamespace, SemanticModel model)
    {
        if (sdkNamespace == TransportNamespace)
        {
            return operation.Arguments.FirstOrDefault(argument => argument.Parameter?.Name == PathParameter && !argument.IsImplicit);
        }

        return ListRequestParts(operation, model).SelectMany(part => part.DescendantsAndSelf()).OfType<IArgumentOperation>().FirstOrDefault(argument => IsIndexArgument(argument, sdkNamespace));
    }

    private static string? ReadIndexName(string value, string sdkNamespace)
    {
        var name = sdkNamespace == TransportNamespace ? value.TrimStart('/').Split('/')[0] : value;

        return name.Length == 0 || name == StringCandidates.Hole || name.StartsWith('_') ? null : name;
    }

    private static bool IsIndexType(IParameterSymbol? parameter, string sdkNamespace)
    {
        var type = parameter?.Type;

        if (type is null || type.ContainingNamespace?.ToDisplayString().StartsWith(sdkNamespace, StringComparison.Ordinal) != true)
        {
            return false;
        }

        return IndexTypeNames.Contains(type.Name) || (type.Name == AliasNamesType && parameter!.ContainingType.Name.Contains("Alias", StringComparison.Ordinal));
    }

    private static IEnumerable<IOperation> ListRequestParts(IInvocationOperation operation, SemanticModel model)
    {
        yield return operation;

        foreach (var argument in operation.Arguments)
        {
            if (argument.Value is ILocalReferenceOperation localReference && FindInitializer(localReference.Local, model) is { } initializer)
            {
                yield return initializer;
            }
        }
    }

    private static IOperation? FindInitializer(ILocalSymbol local, SemanticModel model)
    {
        var declarator = local.DeclaringSyntaxReferences.Select(reference => reference.GetSyntax()).OfType<VariableDeclaratorSyntax>().FirstOrDefault();
        var initializer = declarator?.Initializer?.Value;

        return initializer is null || initializer.SyntaxTree != model.SyntaxTree ? null : model.GetOperation(initializer);
    }

    private static bool IsIndexArgument(IArgumentOperation argument, string sdkNamespace)
    {
        return !argument.IsImplicit && IsIndexType(argument.Parameter, sdkNamespace);
    }
}
