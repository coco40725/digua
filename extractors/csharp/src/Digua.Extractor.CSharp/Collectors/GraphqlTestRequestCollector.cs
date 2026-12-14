using Digua.Extractor.CSharp.Reader;
using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>測試專案裡寫成字串的 GraphQL 查詢，記成從用到它的方法送出的請求，讓透過 GraphQL 測到的後端入口算有測試。</summary>
public sealed class GraphqlTestRequestCollector : ICollector
{
    private const string GraphqlProtocol = "graphql";
    private static readonly string[] HoleFillers = [string.Empty, "null"];
    private static readonly string[] TestProjectSegments = ["test", "tests", "spec", "specs", "e2e"];
    private static readonly string[] TestProjectSuffixes = ["Tests", "Test"];

    public void Collect(CompiledRepository repository, SnapshotBuilder builder)
    {
        var testCompilations = repository.CompilationsInProjectOrder.Where(compilation => IsTestProjectName(compilation.AssemblyName ?? string.Empty));

        foreach (var compilation in testCompilations)
        {
            CollectCompilation(compilation, repository.RepositoryRoot, builder);
        }
    }

    public static bool IsTestProjectName(string assemblyName)
    {
        var lastSegment = assemblyName.Split('.')[^1];

        return TestProjectSegments.Contains(lastSegment.ToLowerInvariant()) || TestProjectSuffixes.Any(suffix => lastSegment.EndsWith(suffix, StringComparison.Ordinal));
    }

    private static void CollectCompilation(Compilation compilation, string repositoryRoot, SnapshotBuilder builder)
    {
        var sourceTrees = compilation.SyntaxTrees.Where(tree => CompilationWalker.IsRepositorySource(repositoryRoot, tree.FilePath));

        foreach (var tree in sourceTrees)
        {
            var relativePath = Path.GetRelativePath(repositoryRoot, tree.FilePath).Replace('\\', '/');
            var model = compilation.GetSemanticModel(tree);

            foreach (var textNode in tree.GetRoot().DescendantNodes().Where(IsTextNode))
            {
                CollectText(textNode, (model, relativePath), builder);
            }
        }
    }

    private static bool IsTextNode(SyntaxNode node) => node.IsKind(SyntaxKind.StringLiteralExpression) || node is InterpolatedStringExpressionSyntax;

    private static void CollectText(SyntaxNode textNode, (SemanticModel Model, string Path) source, SnapshotBuilder builder)
    {
        var targets = HoleFillers
            .Select(holeFiller => GraphqlDocumentReader.ReadTargets(ReadText(textNode, holeFiller)))
            .FirstOrDefault(found => found.Count > 0) ?? [];

        if (targets.Count == 0)
        {
            return;
        }

        var evidence = new EvidenceEntry(source.Path, textNode.GetLocation().GetLineSpan().StartLinePosition.Line + 1);
        var senderIds = ListSenderIds(textNode, source.Model).Where(builder.HasSymbol).Distinct(StringComparer.Ordinal);

        foreach (var senderId in senderIds)
        {
            AddRequests(senderId, targets, evidence, builder);
        }
    }

    private static void AddRequests(string senderId, IReadOnlyList<GraphqlOperationTarget> targets, EvidenceEntry evidence, SnapshotBuilder builder)
    {
        foreach (var target in targets)
        {
            var nestedFields = target.NestedFields.Count == 0 ? null : target.NestedFields;

            builder.AddOutboundRequest(new OutboundRequestEntry(senderId, GraphqlProtocol, target.Operation, target.RootFields, nestedFields, evidence));
        }
    }

    private static string ReadText(SyntaxNode textNode, string holeFiller)
    {
        if (textNode is InterpolatedStringExpressionSyntax interpolated)
        {
            return string.Concat(interpolated.Contents.Select(part => part is InterpolatedStringTextSyntax text ? text.TextToken.ValueText : holeFiller));
        }

        return ((LiteralExpressionSyntax)textNode).Token.ValueText;
    }

    private static IEnumerable<string> ListSenderIds(SyntaxNode textNode, SemanticModel model)
    {
        var owner = textNode.Ancestors().FirstOrDefault(IsMemberBody);

        if (owner is not null)
        {
            return FindMethodId(owner, model) is { } ownerId ? [ownerId] : [];
        }

        var field = textNode.Ancestors().OfType<VariableDeclaratorSyntax>().FirstOrDefault();

        return field is null ? [] : ListFieldReaderIds(field, model);
    }

    private static bool IsMemberBody(SyntaxNode node) => node is BaseMethodDeclarationSyntax or AccessorDeclarationSyntax or ArrowExpressionClauseSyntax { Parent: PropertyDeclarationSyntax };

    private static string? FindMethodId(SyntaxNode owner, SemanticModel model)
    {
        var symbol = owner is ArrowExpressionClauseSyntax { Parent: PropertyDeclarationSyntax property }
            ? (model.GetDeclaredSymbol(property) as IPropertySymbol)?.GetMethod
            : model.GetDeclaredSymbol(owner) as IMethodSymbol;

        return symbol is null ? null : SymbolIds.CreateId(symbol);
    }

    private static IEnumerable<string> ListFieldReaderIds(VariableDeclaratorSyntax declarator, SemanticModel model)
    {
        var field = model.GetDeclaredSymbol(declarator);
        var typeDeclaration = declarator.Ancestors().OfType<TypeDeclarationSyntax>().FirstOrDefault();

        if (field is null || typeDeclaration is null)
        {
            return [];
        }

        return typeDeclaration.DescendantNodes()
            .OfType<IdentifierNameSyntax>()
            .Where(identifier => SymbolEqualityComparer.Default.Equals(model.GetSymbolInfo(identifier).Symbol, field))
            .Select(identifier => identifier.Ancestors().FirstOrDefault(IsMemberBody))
            .OfType<SyntaxNode>()
            .Select(owner => FindMethodId(owner, model))
            .OfType<string>()
            .ToList();
    }
}
