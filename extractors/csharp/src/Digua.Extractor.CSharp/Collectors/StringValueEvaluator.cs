using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Microsoft.CodeAnalysis.Operations;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>不執行程式，推算字串運算式可能的值：常數、插值、相加、區域變數、參數（往呼叫端追）、屬性與方法的回傳、options 綁到的設定值、介面的每個實作。</summary>
public sealed class StringValueEvaluator(CallerIndex callers, OptionsSections optionsSections, ConfigurationValues configuration, IReadOnlyList<Compilation> compilations)
{
    private const int MaxDepth = 24;
    private const int MaxCallerHops = 3;
    private const int MaxCandidates = 12;

    private static readonly HashSet<string> NameFactoryTypes = new(StringComparer.Ordinal) { "Indices", "IndexName", "Names" };

    private IReadOnlyList<INamedTypeSymbol>? sourceTypes;

    public StringCandidates? Evaluate(IOperation value) => Evaluate(value, EvaluationFrame.Start);

    private static StringCandidates? ReadConstant(IOperation value)
    {
        return value.ConstantValue.Value switch
        {
            string text => StringCandidates.Exact(text),
            null => StringCandidates.None,
            _ => null,
        };
    }

    private static IEnumerable<ExpressionSyntax> ListReturnedExpressions(SyntaxNode declaration)
    {
        var expressionBody = declaration switch
        {
            MethodDeclarationSyntax method => method.ExpressionBody,
            PropertyDeclarationSyntax property => property.ExpressionBody,
            AccessorDeclarationSyntax accessor => accessor.ExpressionBody,
            _ => null,
        };

        if (expressionBody is not null)
        {
            return [expressionBody.Expression];
        }

        return declaration.DescendantNodes(node => node is not (AnonymousFunctionExpressionSyntax or LocalFunctionStatementSyntax))
            .OfType<ReturnStatementSyntax>()
            .Select(statement => statement.Expression)
            .OfType<ExpressionSyntax>();
    }

    private static bool IsNameFactory(IInvocationOperation invocation)
    {
        return invocation is { Arguments.Length: 1, TargetMethod.IsStatic: true } && NameFactoryTypes.Contains(invocation.TargetMethod.ContainingType.Name);
    }

    private StringCandidates? Evaluate(IOperation value, EvaluationFrame frame)
    {
        if (frame.Depth > MaxDepth)
        {
            return null;
        }

        if (value.ConstantValue.HasValue)
        {
            return ReadConstant(value);
        }

        return EvaluateShape(value, frame.Deeper());
    }

    private StringCandidates? EvaluateShape(IOperation value, EvaluationFrame frame)
    {
        return value switch
        {
            IConversionOperation conversion => Evaluate(conversion.Operand, frame),
            IParenthesizedOperation parenthesized => Evaluate(parenthesized.Operand, frame),
            IInterpolatedStringOperation interpolated => Concatenate(interpolated.Parts.Select(part => EvaluatePart(part, frame)).ToList()),
            IBinaryOperation { OperatorKind: BinaryOperatorKind.Add } sum => Concatenate([Evaluate(sum.LeftOperand, frame), Evaluate(sum.RightOperand, frame)]),
            IConditionalOperation { WhenFalse: not null } choice => Union([Evaluate(choice.WhenTrue, frame), Evaluate(choice.WhenFalse, frame)]),
            ICoalesceOperation coalesce => Union([Evaluate(coalesce.Value, frame), Evaluate(coalesce.WhenNull, frame)]),
            ILocalReferenceOperation local => EvaluateLocal(local.Local, frame),
            IParameterReferenceOperation parameter => EvaluateParameter(parameter.Parameter, frame),
            IFieldReferenceOperation field => EvaluateField(field.Field, frame),
            IPropertyReferenceOperation property => EvaluateMember(property.Property, frame.Unbound()),
            IInvocationOperation invocation => EvaluateInvocation(invocation, frame),
            _ => null,
        };
    }

    private StringCandidates? EvaluatePart(IInterpolatedStringContentOperation part, EvaluationFrame frame)
    {
        return part switch
        {
            IInterpolatedStringTextOperation text => Evaluate(text.Text, frame),
            IInterpolationOperation hole => Evaluate(hole.Expression, frame),
            _ => null,
        };
    }

    private StringCandidates? Concatenate(IReadOnlyList<StringCandidates?> parts)
    {
        IReadOnlyList<string> values = [string.Empty];
        var isExact = true;

        foreach (var part in parts)
        {
            var known = part ?? StringCandidates.Unknown;
            IReadOnlyList<string> pieces = known.Values.Count == 0 ? [string.Empty] : known.Values;

            values = values.SelectMany(prefix => pieces.Select(piece => prefix + piece)).Distinct(StringComparer.Ordinal).ToList();
            isExact &= known.IsExact;
        }

        return values.Count > MaxCandidates ? null : new StringCandidates(values, isExact);
    }

    private static StringCandidates? Union(IReadOnlyList<StringCandidates?> branches)
    {
        var known = branches.OfType<StringCandidates>().ToList();

        if (known.Count == 0)
        {
            return null;
        }

        var values = known.SelectMany(branch => branch.Values).Distinct(StringComparer.Ordinal).ToList();

        return values.Count > MaxCandidates ? null : new StringCandidates(values, known.Count == branches.Count && known.All(branch => branch.IsExact));
    }

    private StringCandidates? EvaluateSyntax(SyntaxNode? expression, EvaluationFrame frame)
    {
        var operation = expression is null ? null : callers.FindModel(expression.SyntaxTree)?.GetOperation(expression);

        return operation is null ? null : Evaluate(operation, frame);
    }

    private StringCandidates? EvaluateLocal(ILocalSymbol local, EvaluationFrame frame)
    {
        var declarator = local.DeclaringSyntaxReferences.Select(reference => reference.GetSyntax()).OfType<VariableDeclaratorSyntax>().FirstOrDefault();

        return EvaluateSyntax(declarator?.Initializer?.Value, frame);
    }

    private StringCandidates? EvaluateField(IFieldSymbol field, EvaluationFrame frame)
    {
        if (field is { Name: nameof(string.Empty), ContainingType.SpecialType: SpecialType.System_String })
        {
            return StringCandidates.Exact(string.Empty);
        }

        var declarator = field.DeclaringSyntaxReferences.Select(reference => reference.GetSyntax()).OfType<VariableDeclaratorSyntax>().FirstOrDefault();

        return field.IsReadOnly || field.IsConst ? EvaluateSyntax(declarator?.Initializer?.Value, frame.Unbound()) : null;
    }

    private StringCandidates? EvaluateParameter(IParameterSymbol parameter, EvaluationFrame frame)
    {
        if (frame.Bindings.TryGetValue(parameter, out var binding))
        {
            return Evaluate(binding.Argument, binding.CallerFrame with { Depth = frame.Depth });
        }

        if (frame.CallerHops >= MaxCallerHops || parameter.ContainingSymbol is not IMethodSymbol { MethodKind: MethodKind.Ordinary } method)
        {
            return null;
        }

        var callerFrame = frame.Unbound() with { CallerHops = frame.CallerHops + 1 };
        var arguments = callers.ListCalls(method)
            .Select(call => call.Arguments.FirstOrDefault(argument => argument.Parameter?.Ordinal == parameter.Ordinal))
            .OfType<IArgumentOperation>()
            .ToList();

        return arguments.Count == 0 ? null : Union(arguments.Select(argument => Evaluate(argument.Value, callerFrame)).ToList());
    }

    private StringCandidates? EvaluateInvocation(IInvocationOperation invocation, EvaluationFrame frame)
    {
        if (IsNameFactory(invocation))
        {
            return Evaluate(invocation.Arguments[0].Value, frame);
        }

        var bindings = EvaluationFrame.Start.Bindings.AddRange(invocation.Arguments
            .Where(argument => argument.Parameter is not null)
            .Select(argument => KeyValuePair.Create(argument.Parameter!.OriginalDefinition, new ParameterBinding(argument.Value, frame))));

        return EvaluateMember(invocation.TargetMethod.OriginalDefinition, frame with { Bindings = bindings });
    }

    private StringCandidates? EvaluateMember(ISymbol member, EvaluationFrame frame)
    {
        if (member.IsAbstract)
        {
            return EvaluateImplementations(member, frame);
        }

        return FindConfiguredValues(member) ?? EvaluateDeclaration(member, frame);
    }

    private StringCandidates? FindConfiguredValues(ISymbol member)
    {
        var section = member is IPropertySymbol ? optionsSections.FindSection(member.ContainingType) : null;
        var values = section is null ? null : configuration.FindValues($"{section}:{member.Name}");

        return values is null ? null : new StringCandidates([.. values], values.Count == 1);
    }

    private StringCandidates? EvaluateDeclaration(ISymbol member, EvaluationFrame frame)
    {
        var declaration = member.DeclaringSyntaxReferences.Select(reference => reference.GetSyntax()).FirstOrDefault();

        if (declaration is PropertyDeclarationSyntax { ExpressionBody: null } property && property.AccessorList?.Accessors.All(accessor => accessor.Body is null && accessor.ExpressionBody is null) == true)
        {
            return property.Initializer is null ? StringCandidates.None : EvaluateSyntax(property.Initializer.Value, frame);
        }

        var getter = (declaration as PropertyDeclarationSyntax)?.AccessorList?.Accessors.FirstOrDefault(accessor => accessor.Keyword.ValueText == "get");
        var body = getter ?? declaration;

        return body is null ? null : Union(ListReturnedExpressions(body).Select(expression => EvaluateSyntax(expression, frame)).ToList());
    }

    private StringCandidates? EvaluateImplementations(ISymbol member, EvaluationFrame frame)
    {
        var implementations = ListSourceTypes()
            .Select(type => FindImplementation(type, member))
            .OfType<ISymbol>()
            .Where(implementation => !implementation.IsAbstract)
            .Distinct(SymbolEqualityComparer.Default)
            .ToList();
        var candidates = Union(implementations.Select(implementation => EvaluateMember(implementation, frame)).ToList());

        return candidates is null || implementations.Count == 1 ? candidates : candidates with { IsExact = false };
    }

    private static ISymbol? FindImplementation(INamedTypeSymbol type, ISymbol member)
    {
        if (member.ContainingType.TypeKind == TypeKind.Interface)
        {
            return type.FindImplementationForInterfaceMember(member);
        }

        return type.GetMembers(member.Name).FirstOrDefault(candidate => IsOverrideOf(candidate, member));
    }

    private static bool IsOverrideOf(ISymbol candidate, ISymbol member)
    {
        var overridden = candidate switch
        {
            IPropertySymbol property => property.OverriddenProperty as ISymbol,
            IMethodSymbol method => method.OverriddenMethod,
            _ => null,
        };

        return overridden is not null && SymbolEqualityComparer.Default.Equals(overridden.OriginalDefinition, member.OriginalDefinition);
    }

    private IReadOnlyList<INamedTypeSymbol> ListSourceTypes()
    {
        sourceTypes ??= compilations.SelectMany(compilation => ListTypes(compilation.Assembly.GlobalNamespace)).Where(type => type.TypeKind == TypeKind.Class || type.TypeKind == TypeKind.Struct).ToList();

        return sourceTypes;
    }

    private static IEnumerable<INamedTypeSymbol> ListTypes(INamespaceSymbol namespaceSymbol)
    {
        foreach (var type in namespaceSymbol.GetTypeMembers())
        {
            yield return type;
        }

        foreach (var child in namespaceSymbol.GetNamespaceMembers())
        {
            foreach (var type in ListTypes(child))
            {
                yield return type;
            }
        }
    }
}
