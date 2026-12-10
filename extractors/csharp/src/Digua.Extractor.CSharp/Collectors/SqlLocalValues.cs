using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>區域變數的 SQL：宣告時的初始值或 tuple 解構拿到的那一格，再照順序套上賦值：+= 接在後面，和宣告同一層的 = 直接換掉，分支裡的 = 多一個可能值。</summary>
public sealed class SqlLocalValues(SqlTextResolver resolver)
{
    public SqlValues? ResolveLocal(ILocalSymbol local, SemanticModel model, SqlFrame frame)
    {
        var declaration = local.DeclaringSyntaxReferences.FirstOrDefault()?.GetSyntax();
        var member = FindMember(declaration);

        if (declaration is null || member is null)
        {
            return null;
        }

        var values = declaration is VariableDeclaratorSyntax { Initializer: null } ? SqlValues.Empty : ResolveInitialValue(declaration, model, frame);

        foreach (var assignment in ListAssignments(member, local, model))
        {
            values = Apply(values, assignment, declaration, model, frame);
        }

        return values is { Texts.Count: > 0 } ? values : null;
    }

    public static ExpressionSyntax? FindInitializer(ILocalSymbol local)
    {
        return (local.DeclaringSyntaxReferences.FirstOrDefault()?.GetSyntax() as VariableDeclaratorSyntax)?.Initializer?.Value;
    }

    /// <summary>區域變數在宣告它的方法裡每一個被用到的地方；找不到宣告時是 null。</summary>
    public static IReadOnlyList<IdentifierNameSyntax>? ListReferences(ILocalSymbol local, SemanticModel model)
    {
        var member = FindMember(local.DeclaringSyntaxReferences.FirstOrDefault()?.GetSyntax());

        return member?.DescendantNodes()
            .OfType<IdentifierNameSyntax>()
            .Where(name => name.Identifier.ValueText == local.Name && SymbolEqualityComparer.Default.Equals(model.GetSymbolInfo(name).Symbol, local))
            .ToList();
    }

    private static SyntaxNode? FindMember(SyntaxNode? declaration)
    {
        return declaration?.Ancestors().FirstOrDefault(ancestor => ancestor is BaseMethodDeclarationSyntax or AccessorDeclarationSyntax or AnonymousFunctionExpressionSyntax or LocalFunctionStatementSyntax);
    }

    private static List<AssignmentExpressionSyntax> ListAssignments(SyntaxNode member, ILocalSymbol local, SemanticModel model)
    {
        return member
            .DescendantNodes()
            .OfType<AssignmentExpressionSyntax>()
            .Where(assignment => SymbolEqualityComparer.Default.Equals(model.GetSymbolInfo(assignment.Left).Symbol, local))
            .OrderBy(assignment => assignment.SpanStart)
            .ToList();
    }

    private static bool IsUnconditional(AssignmentExpressionSyntax assignment, SyntaxNode declaration)
    {
        var declaringBlock = declaration.FirstAncestorOrSelf<StatementSyntax>()?.Parent;

        return declaringBlock is not null && assignment.Parent is ExpressionStatementSyntax statement && statement.Parent == declaringBlock;
    }

    private static (int Position, AssignmentExpressionSyntax Assignment)? FindDeconstruction(SingleVariableDesignationSyntax designation)
    {
        return designation.Parent switch
        {
            ParenthesizedVariableDesignationSyntax { Parent: DeclarationExpressionSyntax { Parent: AssignmentExpressionSyntax assignment } } parenthesized
                => (parenthesized.Variables.IndexOf(designation), assignment),
            DeclarationExpressionSyntax { Parent: ArgumentSyntax { Parent: TupleExpressionSyntax { Parent: AssignmentExpressionSyntax assignment } tuple } argument }
                => (tuple.Arguments.IndexOf(argument), assignment),
            _ => null,
        };
    }

    private SqlValues? Apply(SqlValues? values, AssignmentExpressionSyntax assignment, SyntaxNode declaration, SemanticModel model, SqlFrame frame)
    {
        if (assignment.IsKind(SyntaxKind.AddAssignmentExpression))
        {
            return values?.Concat(resolver.ResolveText(assignment.Right, model, frame) ?? SqlValues.Of(" " + SqlTextResolver.Hole));
        }

        var assigned = assignment.IsKind(SyntaxKind.SimpleAssignmentExpression) ? resolver.ResolveText(assignment.Right, model, frame) : null;

        return IsUnconditional(assignment, declaration) ? assigned : SqlValues.Union([values, assigned]);
    }

    private SqlValues? ResolveInitialValue(SyntaxNode declaration, SemanticModel model, SqlFrame frame)
    {
        if (declaration is VariableDeclaratorSyntax { Initializer.Value: { } initializer })
        {
            return resolver.ResolveText(initializer, model, frame);
        }

        var deconstruction = declaration is SingleVariableDesignationSyntax designation ? FindDeconstruction(designation) : null;

        return deconstruction is { } found ? resolver.Invocations.ResolveTupleElement(found.Assignment.Right, found.Position, model, frame) : null;
    }
}
