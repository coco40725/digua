using Digua.Extractor.CSharp.Reader;
using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>收集每個測試方法：名稱、標籤、種類和判斷依據。</summary>
public sealed class TestCaseCollector : ICollector
{
    public void Collect(CompiledRepository repository, SnapshotBuilder builder)
    {
        var testMethods = ListTestMethods(repository).ToList();

        if (testMethods.Count == 0)
        {
            return;
        }

        var levels = new TestLevels(ProgramMembers.Collect(repository), TestStarts.Collect(repository));

        foreach (var (method, declaration) in testMethods)
        {
            builder.AddTestCase(CreateTestCase(method, declaration, repository.RepositoryRoot, levels));
        }
    }

    private static IEnumerable<(IMethodSymbol Method, MethodDeclarationSyntax Declaration)> ListTestMethods(CompiledRepository repository)
    {
        foreach (var compilation in repository.CompilationsInProjectOrder)
        {
            foreach (var tree in compilation.SyntaxTrees.Where(tree => CompilationWalker.IsRepositorySource(repository.RepositoryRoot, tree.FilePath)))
            {
                var model = compilation.GetSemanticModel(tree);
                var markedMethods = tree.GetRoot().DescendantNodes().OfType<MethodDeclarationSyntax>().Where(declaration => declaration.AttributeLists.Count > 0);

                foreach (var declaration in markedMethods)
                {
                    if (model.GetDeclaredSymbol(declaration) is IMethodSymbol method && TestAttributes.IsTest(method))
                    {
                        yield return (method, declaration);
                    }
                }
            }
        }
    }

    private static TestCaseEntry CreateTestCase(IMethodSymbol method, MethodDeclarationSyntax declaration, string repositoryRoot, TestLevels levels)
    {
        var (level, proof) = levels.FindLevel(method);
        var lineSpan = declaration.GetLocation().GetLineSpan();
        var path = ConcreteTypes.CreateRelativePath(repositoryRoot, declaration.SyntaxTree.FilePath);
        var location = new SourceLocation(path, lineSpan.StartLinePosition.Line + 1, lineSpan.EndLinePosition.Line + 1);

        return new TestCaseEntry(
            SymbolIds.CreateId(method),
            [TypeDeclarations.DescribeOwner(method.ContainingType)],
            TestAttributes.FindTitle(method) ?? method.Name,
            TestTags.ListTags(method),
            level,
            proof,
            TestAttributes.FindSkipReason(method),
            location);
    }
}
