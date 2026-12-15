using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Microsoft.CodeAnalysis.Operations;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>只靠語言本身推算字串的值：常數、插值、相加、只指定一次的區域變數、static readonly 欄位、GeneratedRegex，和資料列帶進來的參數。</summary>
public sealed class ConstantText(Func<SyntaxTree, SemanticModel?> findModel)
{
    private const string GeneratedRegexAttribute = "GeneratedRegexAttribute";

    private static readonly IReadOnlyDictionary<IParameterSymbol, string> NoBindings = new Dictionary<IParameterSymbol, string>(SymbolEqualityComparer.Default);

    public string? Evaluate(IOperation value, IReadOnlyDictionary<IParameterSymbol, string> bindings)
    {
        if (value.ConstantValue is { HasValue: true, Value: string text })
        {
            return text;
        }

        return value switch
        {
            IConversionOperation conversion => Evaluate(conversion.Operand, bindings),
            IParenthesizedOperation parenthesized => Evaluate(parenthesized.Operand, bindings),
            IInterpolatedStringOperation interpolated => Join(interpolated.Parts.Select(part => EvaluatePart(part, bindings))),
            IBinaryOperation { OperatorKind: BinaryOperatorKind.Add } sum => Join([Evaluate(sum.LeftOperand, bindings), Evaluate(sum.RightOperand, bindings)]),
            IParameterReferenceOperation parameter => bindings.GetValueOrDefault(parameter.Parameter),
            ILocalReferenceOperation local => EvaluateLocal(local.Local),
            IFieldReferenceOperation field => EvaluateField(field.Field),
            IInvocationOperation invocation => EvaluatePattern(invocation),
            _ => null,
        };
    }

    public IOperation? FindInitializer(ISymbol symbol)
    {
        var declarator = symbol.DeclaringSyntaxReferences.Select(reference => reference.GetSyntax()).OfType<VariableDeclaratorSyntax>().FirstOrDefault();
        var initializer = declarator?.Initializer?.Value;

        return initializer is null ? null : findModel(initializer.SyntaxTree)?.GetOperation(initializer);
    }

    private static string? Join(IEnumerable<string?> parts)
    {
        var texts = parts.ToList();

        return texts.Any(text => text is null) ? null : string.Concat(texts);
    }

    private string? EvaluatePart(IInterpolatedStringContentOperation part, IReadOnlyDictionary<IParameterSymbol, string> bindings)
    {
        return part switch
        {
            IInterpolatedStringTextOperation text => Evaluate(text.Text, bindings),
            IInterpolationOperation { Alignment: null, FormatString: null } hole => Evaluate(hole.Expression, bindings),
            _ => null,
        };
    }

    private string? EvaluateLocal(ILocalSymbol local)
    {
        if (local.IsConst)
        {
            return local.ConstantValue as string;
        }

        return IsAssignedOnce(local) ? EvaluateInitializer(local) : null;
    }

    private string? EvaluateField(IFieldSymbol field)
    {
        if (field.IsConst)
        {
            return field.ConstantValue as string;
        }

        return field is { IsStatic: true, IsReadOnly: true } ? EvaluateInitializer(field) : null;
    }

    private string? EvaluateInitializer(ISymbol symbol)
    {
        var initializer = FindInitializer(symbol);

        return initializer is null ? null : Evaluate(initializer, NoBindings);
    }

    private string? EvaluatePattern(IInvocationOperation invocation)
    {
        if (invocation is not { TargetMethod.Name: nameof(ToString), Arguments.Length: 0, Instance: { } regex })
        {
            return null;
        }

        return regex switch
        {
            IInvocationOperation factory => FindGeneratedPattern(factory.TargetMethod),
            IFieldReferenceOperation { Field: { IsStatic: true, IsReadOnly: true } field } => FindConstructedPattern(field),
            _ => null,
        };
    }

    private static string? FindGeneratedPattern(IMethodSymbol factory)
    {
        var attribute = factory.GetAttributes().FirstOrDefault(attribute => attribute.AttributeClass?.Name == GeneratedRegexAttribute);

        return attribute?.ConstructorArguments.FirstOrDefault().Value as string;
    }

    private string? FindConstructedPattern(IFieldSymbol field)
    {
        var initializer = FindInitializer(field);

        if (initializer is not IObjectCreationOperation { Arguments.Length: > 0 } creation)
        {
            return null;
        }

        return Evaluate(creation.Arguments[0].Value, NoBindings);
    }

    private static bool IsAssignedOnce(ILocalSymbol local)
    {
        var declaration = local.DeclaringSyntaxReferences.FirstOrDefault()?.GetSyntax();
        var body = declaration?.FirstAncestorOrSelf<BlockSyntax>();

        return body is not null && !body.DescendantNodes().OfType<AssignmentExpressionSyntax>().Any(assignment => assignment.Left is IdentifierNameSyntax name && name.Identifier.Text == local.Name);
    }
}
