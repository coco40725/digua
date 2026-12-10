using System.Collections.Immutable;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Microsoft.CodeAnalysis.Operations;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>把送給資料庫的 SQL 參數還原成字串；插值裡算不出來的部分換成佔位符。</summary>
public sealed class SqlTextResolver(CallerIndex callers, FieldWrites fieldWrites)
{
    public const string Hole = "__digua_hole__";

    private SqlInvocations? invocations;
    private SqlLocalValues? localValues;

    public SqlInvocations Invocations => invocations ??= new SqlInvocations(this);

    public SqlLocalValues LocalValues => localValues ??= new SqlLocalValues(this);

    public string? ResolveText(ExpressionSyntax expression, SemanticModel model) => ResolveText(expression, model, SqlFrame.Start);

    public string? ResolveText(ExpressionSyntax expression, SemanticModel model, SqlFrame frame)
    {
        if (frame.IsExhausted)
        {
            return null;
        }

        var constant = model.GetConstantValue(expression);

        if (constant.HasValue)
        {
            return constant.Value as string;
        }

        return ResolveShape(expression, model, frame.Deeper());
    }

    /// <summary>SQL 是 private 方法的參數時，每個呼叫端各還原一次；不是這種情況時回 null。</summary>
    public IReadOnlyList<string?>? ResolveThroughCallers(ExpressionSyntax expression, SemanticModel model)
    {
        var method = FindEnclosingMethod(expression, model);
        var referencesParameter = expression.DescendantNodesAndSelf().OfType<IdentifierNameSyntax>().Any(name => model.GetSymbolInfo(name).Symbol is IParameterSymbol);

        if (method is not { DeclaredAccessibility: Accessibility.Private, MethodKind: MethodKind.Ordinary } || !referencesParameter)
        {
            return null;
        }

        var calls = callers.ListCalls(method).ToList();

        return calls.Count == 0 ? null : calls.Select(call => ResolveText(expression, model, SqlFrame.Start with { Bindings = BindArguments(call, SqlFrame.Start) })).ToList();
    }

    public SemanticModel? FindModel(SyntaxTree tree) => callers.FindModel(tree);

    public ImmutableDictionary<IParameterSymbol, string> BindArguments(IInvocationOperation call, SqlFrame callerFrame)
    {
        var bindings = SqlFrame.Start.Bindings;
        var callerModel = call.SemanticModel;

        foreach (var argument in call.Arguments.Where(argument => argument.Parameter is not null))
        {
            var value = argument.ArgumentKind == ArgumentKind.DefaultValue || callerModel is null
                ? argument.Value.ConstantValue.Value as string
                : ResolveArgument(argument, callerModel, callerFrame);

            bindings = value is null ? bindings : bindings.SetItem(argument.Parameter!.OriginalDefinition, value);
        }

        return bindings;
    }

    private static IMethodSymbol? FindEnclosingMethod(SyntaxNode node, SemanticModel model)
    {
        var symbol = model.GetEnclosingSymbol(node.SpanStart);

        while (symbol is IMethodSymbol { MethodKind: MethodKind.AnonymousFunction or MethodKind.LocalFunction })
        {
            symbol = symbol.ContainingSymbol;
        }

        return symbol as IMethodSymbol;
    }

    private static ExpressionSyntax? FindInitializer(ISymbol symbol)
    {
        var declarator = symbol.DeclaringSyntaxReferences.FirstOrDefault()?.GetSyntax() as VariableDeclaratorSyntax;

        return declarator?.Initializer?.Value;
    }

    private string? ResolveArgument(IArgumentOperation argument, SemanticModel callerModel, SqlFrame callerFrame)
    {
        return argument.Value.Syntax is ExpressionSyntax expression && argument.ArgumentKind == ArgumentKind.Explicit ? ResolveText(expression, callerModel, callerFrame) : null;
    }

    private string? ResolveShape(ExpressionSyntax expression, SemanticModel model, SqlFrame frame)
    {
        return expression switch
        {
            InterpolatedStringExpressionSyntax interpolated => ResolveInterpolated(interpolated, model, frame),
            BinaryExpressionSyntax binary when binary.IsKind(SyntaxKind.AddExpression) => ResolveConcatenation(binary, model, frame),
            ParenthesizedExpressionSyntax parenthesized => ResolveText(parenthesized.Expression, model, frame),
            IdentifierNameSyntax or MemberAccessExpressionSyntax => ResolveSymbol(model.GetSymbolInfo(expression).Symbol, model, frame),
            InvocationExpressionSyntax invocation => Invocations.ResolveInvocation(invocation, model, frame),
            _ => null,
        };
    }

    private string ResolveInterpolated(InterpolatedStringExpressionSyntax interpolated, SemanticModel model, SqlFrame frame)
    {
        var parts = interpolated.Contents.Select(content => content switch
        {
            InterpolatedStringTextSyntax text => text.TextToken.ValueText,
            InterpolationSyntax hole => ResolveText(hole.Expression, model, frame) ?? Hole,
            _ => Hole,
        });

        return string.Concat(parts);
    }

    private string? ResolveConcatenation(BinaryExpressionSyntax binary, SemanticModel model, SqlFrame frame)
    {
        var left = ResolveText(binary.Left, model, frame);
        var right = ResolveText(binary.Right, model, frame);

        return left is null || right is null ? null : left + right;
    }

    private string? ResolveSymbol(ISymbol? symbol, SemanticModel model, SqlFrame frame)
    {
        return symbol switch
        {
            IParameterSymbol parameter => frame.FindBinding(parameter),
            ILocalSymbol local => LocalValues.ResolveLocal(local, model, frame),
            IFieldSymbol field when !fieldWrites.IsWritten(field) => ResolveDeclared(FindInitializer(field), frame),
            _ => null,
        };
    }

    private string? ResolveDeclared(ExpressionSyntax? initializer, SqlFrame frame)
    {
        var initializerModel = initializer is null ? null : FindModel(initializer.SyntaxTree);

        return initializerModel is null ? null : ResolveText(initializer!, initializerModel, frame with { Bindings = SqlFrame.Start.Bindings });
    }
}
