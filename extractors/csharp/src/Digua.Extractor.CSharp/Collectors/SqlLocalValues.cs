using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>區域變數的 SQL：宣告時的初始值或 tuple 解構拿到的那一格，後面只用 += 接上去的照順序接；被 = 重新賦值過的還原不出來。</summary>
public sealed class SqlLocalValues(SqlTextResolver resolver)
{
    public string? ResolveLocal(ILocalSymbol local, SemanticModel model, SqlFrame frame)
    {
        var declaration = local.DeclaringSyntaxReferences.FirstOrDefault()?.GetSyntax();
        var member = FindMember(declaration);

        if (declaration is null || member is null)
        {
            return null;
        }

        var assignments = ListAssignments(member, local, model);

        if (assignments.Any(assignment => !assignment.IsKind(SyntaxKind.AddAssignmentExpression)))
        {
            return null;
        }

        var initialValue = ResolveInitialValue(declaration, model, frame);
        var appendedParts = assignments.Select(assignment => resolver.ResolveText(assignment.Right, model, frame) ?? " " + SqlTextResolver.Hole);

        return initialValue is null ? null : initialValue + string.Concat(appendedParts);
    }

    public bool IsReassigned(ILocalSymbol local, SemanticModel model)
    {
        var member = FindMember(local.DeclaringSyntaxReferences.FirstOrDefault()?.GetSyntax());

        return member is null || ListAssignments(member, local, model).Count > 0;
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

    private string? ResolveInitialValue(SyntaxNode declaration, SemanticModel model, SqlFrame frame)
    {
        if (declaration is VariableDeclaratorSyntax { Initializer.Value: { } initializer })
        {
            return resolver.ResolveText(initializer, model, frame);
        }

        var deconstruction = declaration is SingleVariableDesignationSyntax designation ? FindDeconstruction(designation) : null;

        return deconstruction is { } found ? resolver.Invocations.ResolveTupleElement(found.Assignment.Right, found.Position, model, frame) : null;
    }
}
