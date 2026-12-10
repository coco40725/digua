using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>repo 原始檔裡在宣告之外被賦值過的欄位：賦值、複合賦值、ref／out 引數；第一次用到時才掃。</summary>
public sealed class FieldWrites(CallerIndex callers, IReadOnlyList<Compilation> compilations, string repositoryRoot)
{
    private HashSet<string>? writtenFields;

    public bool IsWritten(IFieldSymbol field)
    {
        writtenFields ??= CollectWrittenFields();

        return writtenFields.Contains(CreateKey(field));
    }

    private static string CreateKey(IFieldSymbol field) => $"{field.ContainingAssembly?.Name}:{field.OriginalDefinition.ToDisplayString()}";

    private static IEnumerable<ExpressionSyntax> ListWriteTargets(SyntaxNode root)
    {
        foreach (var node in root.DescendantNodes())
        {
            IEnumerable<ExpressionSyntax> targets = node switch
            {
                AssignmentExpressionSyntax assignment => ListAssignedExpressions(assignment.Left),
                ArgumentSyntax argument when !argument.RefKindKeyword.IsKind(SyntaxKind.None) => [argument.Expression],
                _ => [],
            };

            foreach (var target in targets)
            {
                yield return target;
            }
        }
    }

    private static IEnumerable<ExpressionSyntax> ListAssignedExpressions(ExpressionSyntax left)
    {
        return left is TupleExpressionSyntax tuple ? tuple.Arguments.SelectMany(argument => ListAssignedExpressions(argument.Expression)) : [left];
    }

    private HashSet<string> CollectWrittenFields()
    {
        var trees = compilations
            .SelectMany(compilation => compilation.SyntaxTrees)
            .Where(tree => CompilationWalker.IsRepositorySource(repositoryRoot, tree.FilePath))
            .Distinct();
        var fields = new HashSet<string>(StringComparer.Ordinal);

        foreach (var tree in trees)
        {
            var model = callers.FindModel(tree);
            var writtenInTree = model is null ? [] : ListWriteTargets(tree.GetRoot()).Select(target => model.GetSymbolInfo(target).Symbol).OfType<IFieldSymbol>();

            fields.UnionWith(writtenInTree.Select(CreateKey));
        }

        return fields;
    }
}
