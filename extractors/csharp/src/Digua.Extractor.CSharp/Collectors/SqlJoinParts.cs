using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Microsoft.CodeAnalysis.Operations;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>string.Join 串起來的 SQL：每一段都還原得出來的陣列，或 Select 對每個元素套同一個樣板（樣板只取一份）。</summary>
public sealed class SqlJoinParts(SqlTextResolver resolver)
{
    private const string EnumerableType = "System.Linq.Enumerable";

    public string? ResolveJoin(IInvocationOperation operation, SemanticModel model, SqlFrame frame)
    {
        if (operation.Arguments is not [var separatorArgument, var partsArgument])
        {
            return null;
        }

        var separator = ReadSeparator(separatorArgument.Value, model, frame);
        var parts = ListParts(partsArgument.Value, model, frame);

        return separator is null || parts is null ? null : string.Join(separator, parts);
    }

    private static bool IsSelect(IInvocationOperation invocation)
    {
        return invocation.TargetMethod is { Name: nameof(Enumerable.Select) } method && method.ContainingType.ToDisplayString() == EnumerableType;
    }

    private string? ReadSeparator(IOperation separator, SemanticModel model, SqlFrame frame)
    {
        return separator.ConstantValue.Value switch
        {
            char character => character.ToString(),
            string text => text,
            _ => separator.Syntax is ExpressionSyntax expression ? resolver.ResolveText(expression, model, frame) : null,
        };
    }

    private List<string>? ListParts(IOperation value, SemanticModel model, SqlFrame frame)
    {
        return value switch
        {
            IConversionOperation conversion => ListParts(conversion.Operand, model, frame),
            IArrayCreationOperation { Initializer: { } initializer } => ResolveAll(initializer.ElementValues, model, frame),
            IInvocationOperation { Arguments: [_, { Value: IDelegateCreationOperation { Target: IAnonymousFunctionOperation selector } }] } select when IsSelect(select)
                => ResolveTemplate(selector, model, frame),
            ILocalReferenceOperation local when !resolver.LocalValues.IsReassigned(local.Local, model) => ListLocalParts(local.Local, model, frame),
            _ => null,
        };
    }

    private List<string>? ResolveAll(IEnumerable<IOperation> elements, SemanticModel model, SqlFrame frame)
    {
        var parts = elements.Select(element => element.Syntax is ExpressionSyntax expression ? resolver.ResolveText(expression, model, frame) : null).ToList();

        return parts.Any(part => part is null) ? null : parts.OfType<string>().ToList();
    }

    private List<string>? ResolveTemplate(IAnonymousFunctionOperation selector, SemanticModel model, SqlFrame frame)
    {
        var body = selector.Syntax is LambdaExpressionSyntax { ExpressionBody: { } expression } ? resolver.ResolveText(expression, model, frame) : null;

        return body is null ? null : [body];
    }

    private List<string>? ListLocalParts(ILocalSymbol local, SemanticModel model, SqlFrame frame)
    {
        if (frame.IsExhausted)
        {
            return null;
        }

        var declarator = local.DeclaringSyntaxReferences.FirstOrDefault()?.GetSyntax() as VariableDeclaratorSyntax;
        var initializer = declarator?.Initializer?.Value is { } value ? model.GetOperation(value) : null;

        return initializer is null ? null : ListParts(initializer, model, frame.Deeper());
    }
}
