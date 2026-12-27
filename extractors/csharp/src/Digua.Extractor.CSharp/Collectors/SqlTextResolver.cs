using System.Globalization;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>把送給資料庫的 SQL 參數還原成可能的字串；插值裡算不出來的部分換成佔位符。</summary>
public sealed class SqlTextResolver(CallerIndex callers, FieldWrites fieldWrites)
{
    public const string Hole = "__digua_hole__";

    private SqlInvocations? invocations;
    private SqlLocalValues? localValues;
    private SqlParameterValues? parameters;
    private SqlCollections? collections;
    private SqlConstructedMembers? members;
    private SqlHolders? holders;

    public SqlInvocations Invocations => invocations ??= new SqlInvocations(this);

    public SqlLocalValues LocalValues => localValues ??= new SqlLocalValues(this);

    public SqlParameterValues Parameters => parameters ??= new SqlParameterValues(this, callers);

    public SqlCollections Collections => collections ??= new SqlCollections(this);

    public SqlHolders Holders => holders ??= new SqlHolders(this, callers);

    private SqlConstructedMembers Members => members ??= new SqlConstructedMembers(this);

    public SqlValues? ResolveText(ExpressionSyntax expression, SemanticModel model) => ResolveText(expression, model, SqlFrame.Start);

    public SqlValues? ResolveText(ExpressionSyntax expression, SemanticModel model, SqlFrame frame)
    {
        if (frame.IsExhausted)
        {
            return null;
        }

        var constant = model.GetConstantValue(expression);

        if (constant.HasValue)
        {
            return constant.Value switch
            {
                string text => SqlValues.Of(text),
                null => SqlValues.Of(string.Empty),
                _ => null,
            };
        }

        return ResolveShape(expression, model, frame.Deeper());
    }

    /// <summary>接在 SQL 中間的一段：數字和字元常數照字面接上，還原不出來的換成佔位符。</summary>
    public SqlValues ResolvePiece(ExpressionSyntax expression, SemanticModel model, SqlFrame frame)
    {
        var literal = model.GetConstantValue(expression).Value switch
        {
            char character => character.ToString(),
            IFormattable formattable => formattable.ToString(null, CultureInfo.InvariantCulture),
            _ => null,
        };

        return literal is null ? ResolveText(expression, model, frame) ?? SqlValues.Of(Hole) : SqlValues.Of(literal);
    }

    public SqlValues? ResolveInitializer(ISymbol symbol, SqlFrame frame)
    {
        var initializer = FindInitializer(symbol);
        var initializerModel = initializer is null ? null : FindModel(initializer.SyntaxTree);

        return initializerModel is null ? null : ResolveText(initializer!, initializerModel, frame.Unbound());
    }

    public SemanticModel? FindModel(SyntaxTree tree) => callers.FindModel(tree);

    private static ExpressionSyntax? FindInitializer(ISymbol symbol)
    {
        return symbol.DeclaringSyntaxReferences.FirstOrDefault()?.GetSyntax() switch
        {
            VariableDeclaratorSyntax declarator => declarator.Initializer?.Value,
            PropertyDeclarationSyntax property => property.Initializer?.Value,
            _ => null,
        };
    }

    private SqlValues? ResolveShape(ExpressionSyntax expression, SemanticModel model, SqlFrame frame)
    {
        return expression switch
        {
            InterpolatedStringExpressionSyntax interpolated => ResolveInterpolated(interpolated, model, frame),
            BinaryExpressionSyntax binary when binary.IsKind(SyntaxKind.AddExpression) => ResolveConcatenation(binary, model, frame),
            ParenthesizedExpressionSyntax parenthesized => ResolveText(parenthesized.Expression, model, frame),
            ConditionalExpressionSyntax conditional => ResolveConditional(conditional, model, frame),
            SwitchExpressionSyntax switchExpression => SqlValues.Union(switchExpression.Arms.Select(arm => ResolveText(arm.Expression, model, frame))),
            IdentifierNameSyntax or MemberAccessExpressionSyntax => ResolveSymbol(model.GetSymbolInfo(expression).Symbol, model, frame),
            ThrowExpressionSyntax => SqlValues.Empty,
            ElementAccessExpressionSyntax elementAccess => Collections.ResolveLookup(elementAccess, model, frame),
            InvocationExpressionSyntax invocation => Invocations.ResolveInvocation(invocation, model, frame),
            _ => null,
        };
    }

    private SqlValues ResolveInterpolated(InterpolatedStringExpressionSyntax interpolated, SemanticModel model, SqlFrame frame)
    {
        var parts = interpolated.Contents.Select(content => content switch
        {
            InterpolatedStringTextSyntax text => SqlValues.Of(text.TextToken.ValueText),
            InterpolationSyntax hole => ResolvePiece(hole.Expression, model, frame),
            _ => SqlValues.Of(Hole),
        });

        return parts.Aggregate(SqlValues.Of(string.Empty), (joined, part) => joined.Concat(part));
    }

    private SqlValues? ResolveConcatenation(BinaryExpressionSyntax binary, SemanticModel model, SqlFrame frame)
    {
        var left = ResolveText(binary.Left, model, frame);
        var right = ResolveText(binary.Right, model, frame);

        return left is null || right is null ? null : left.Concat(right);
    }

    private SqlValues? ResolveConditional(ConditionalExpressionSyntax conditional, SemanticModel model, SqlFrame frame)
    {
        return SqlConditions.Evaluate(conditional.Condition, model, frame) switch
        {
            true => ResolveText(conditional.WhenTrue, model, frame),
            false => ResolveText(conditional.WhenFalse, model, frame),
            null => SqlValues.Union([ResolveText(conditional.WhenTrue, model, frame), ResolveText(conditional.WhenFalse, model, frame)]),
        };
    }

    private SqlValues? ResolveSymbol(ISymbol? symbol, SemanticModel model, SqlFrame frame)
    {
        return symbol switch
        {
            IParameterSymbol parameter => Parameters.ResolveParameter(parameter, frame),
            ILocalSymbol local => LocalValues.ResolveLocal(local, model, frame),
            IFieldSymbol { Name: nameof(string.Empty), ContainingType.SpecialType: SpecialType.System_String } => SqlValues.Of(string.Empty),
            IFieldSymbol field when !fieldWrites.IsWritten(field) => ResolveInitializer(field, frame),
            IFieldSymbol or IPropertySymbol => Members.ResolveConstructed(symbol, frame),
            _ => null,
        };
    }
}
