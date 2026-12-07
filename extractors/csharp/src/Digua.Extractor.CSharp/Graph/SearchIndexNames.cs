using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Microsoft.CodeAnalysis.Operations;

namespace Digua.Extractor.CSharp.Graph;

/// <summary>搜尋引擎 client 呼叫打哪個 index：參數、descriptor lambda、request 建構子裡型別是 Indices 或 IndexName 的參數，都沒給時用 DefaultIndex。</summary>
public static class SearchIndexNames
{
    private static readonly HashSet<string> IndexTypeNames = new(StringComparer.Ordinal) { "Indices", "IndexName" };

    public static ExternalQualifiers ReadQualifiers(IInvocationOperation? operation, string sdkNamespace, SourceContext context)
    {
        var indexArgument = operation is null ? null : ListRequestParts(operation, context.Model).SelectMany(part => part.DescendantsAndSelf()).OfType<IArgumentOperation>().FirstOrDefault(argument => IsIndexArgument(argument, sdkNamespace));
        var index = indexArgument is null ? context.SearchDefaultIndexes.FindDefaultIndex(sdkNamespace) : ReadIndexName(indexArgument.Value);

        return new ExternalQualifiers(index, index, index is null);
    }

    private static bool IsIndexType(ITypeSymbol? type, string sdkNamespace)
    {
        return type is not null && IndexTypeNames.Contains(type.Name) && type.ContainingNamespace?.ToDisplayString() == sdkNamespace;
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
        return !argument.IsImplicit && IsIndexType(argument.Parameter?.Type, sdkNamespace);
    }

    private static string? ReadIndexName(IOperation value)
    {
        var unwrapped = value;

        while (unwrapped is IConversionOperation conversion)
        {
            unwrapped = conversion.Operand;
        }

        if (unwrapped.ConstantValue is { HasValue: true, Value: string name })
        {
            return name;
        }

        return unwrapped is IInvocationOperation { Arguments.Length: 1 } factory && IndexTypeNames.Contains(factory.TargetMethod.ContainingType.Name) ? ReadIndexName(factory.Arguments[0].Value) : null;
    }
}
