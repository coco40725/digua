using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>只在宣告和建構子裡賦值的成員（readonly 欄位、只有 get 的自動屬性）：初始值加上每個建構子賦的值；建構子的參數由 new 的地方代入。</summary>
public sealed class SqlConstructedMembers(SqlTextResolver resolver)
{
    public SqlValues? ResolveConstructed(ISymbol member, SqlFrame frame)
    {
        if (!IsConstructorOnly(member))
        {
            return null;
        }

        var alternatives = ListConstructorWrites(member).Select(write => ResolveWrite(write.Assignment, write.Model, frame)).ToList();

        if (HasInitializer(member))
        {
            alternatives.Add(resolver.ResolveInitializer(member, frame));
        }

        return SqlValues.Union(alternatives);
    }

    private static bool IsConstructorOnly(ISymbol member)
    {
        return member switch
        {
            IFieldSymbol field => field.IsReadOnly,
            IPropertySymbol property => property.SetMethod is null && IsAutoProperty(property),
            _ => false,
        };
    }

    private static bool IsAutoProperty(IPropertySymbol property)
    {
        return property.DeclaringSyntaxReferences is [var reference]
            && reference.GetSyntax() is PropertyDeclarationSyntax { ExpressionBody: null, AccessorList.Accessors: [{ Body: null, ExpressionBody: null }] };
    }

    private static bool HasInitializer(ISymbol member)
    {
        return member.DeclaringSyntaxReferences.FirstOrDefault()?.GetSyntax() switch
        {
            VariableDeclaratorSyntax declarator => declarator.Initializer is not null,
            PropertyDeclarationSyntax property => property.Initializer is not null,
            _ => false,
        };
    }

    private SqlValues? ResolveWrite(AssignmentExpressionSyntax assignment, SemanticModel model, SqlFrame frame)
    {
        return assignment.IsKind(SyntaxKind.SimpleAssignmentExpression) ? resolver.ResolveText(assignment.Right, model, frame.Unbound()) : null;
    }

    private IEnumerable<(AssignmentExpressionSyntax Assignment, SemanticModel Model)> ListConstructorWrites(ISymbol member)
    {
        var declarations = member.ContainingType.Constructors
            .SelectMany(constructor => constructor.DeclaringSyntaxReferences)
            .Select(reference => reference.GetSyntax())
            .OfType<ConstructorDeclarationSyntax>();

        foreach (var declaration in declarations)
        {
            var model = resolver.FindModel(declaration.SyntaxTree);
            var assignments = model is null ? [] : declaration.DescendantNodes().OfType<AssignmentExpressionSyntax>().Where(assignment => IsTarget(assignment, member, model));

            foreach (var assignment in assignments)
            {
                yield return (assignment, model!);
            }
        }
    }

    private static bool IsTarget(AssignmentExpressionSyntax assignment, ISymbol member, SemanticModel model)
    {
        return SymbolEqualityComparer.Default.Equals(model.GetSymbolInfo(assignment.Left).Symbol?.OriginalDefinition, member.OriginalDefinition);
    }
}
