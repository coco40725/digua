using Digua.Extractor.CSharp.Model;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using SymbolKind = Digua.Extractor.CSharp.Model.SymbolKind;

namespace Digua.Extractor.CSharp.Graph;

/// <summary>走訪一份 Compilation 裡 repo 自己的原始檔，收集 symbol 與邊。</summary>
public static class CompilationWalker
{
    public static void WalkCompilation(Compilation compilation, string repositoryRoot, GraphBuffer buffer, EfCoreModel efCoreModel, HttpBaseAddresses httpBaseAddresses, SearchDefaultIndexes searchDefaultIndexes)
    {
        var sourceTrees = compilation.SyntaxTrees.Where(tree => IsRepositorySource(repositoryRoot, tree.FilePath));
        var hotChocolateRoots = HotChocolateRoots.Collect(compilation);
        var minimalApiRoutes = MinimalApiRoutes.Collect(compilation);
        var conventionalTemplate = ConventionalRoutes.FindTemplate(compilation);

        foreach (var tree in sourceTrees)
        {
            var relativePath = Path.GetRelativePath(repositoryRoot, tree.FilePath).Replace('\\', '/');
            var context = new SourceContext(compilation.GetSemanticModel(tree), relativePath, buffer, hotChocolateRoots, minimalApiRoutes, efCoreModel, conventionalTemplate, httpBaseAddresses, searchDefaultIndexes);

            WalkTree(tree.GetRoot(), context);
        }
    }

    public static bool IsRepositorySource(string repositoryRoot, string filePath)
    {
        var relativePath = Path.GetRelativePath(repositoryRoot, filePath);
        var segments = relativePath.Split(Path.DirectorySeparatorChar);

        return !relativePath.StartsWith("..", StringComparison.Ordinal) && !Path.IsPathRooted(relativePath) && !segments.Contains("obj") && !segments.Contains("bin");
    }

    private static void WalkTree(SyntaxNode root, SourceContext context)
    {
        foreach (var member in root.DescendantNodes().OfType<BaseMethodDeclarationSyntax>())
        {
            WalkMember(member, context);
        }

        foreach (var accessor in root.DescendantNodes().OfType<AccessorDeclarationSyntax>().Where(accessor => accessor.Body is not null || accessor.ExpressionBody is not null))
        {
            WalkMember(accessor, context);
        }

        foreach (var lambda in root.DescendantNodes().OfType<LambdaExpressionSyntax>())
        {
            WalkResolver(lambda, context);
        }

        foreach (var handler in root.DescendantNodes().OfType<AnonymousFunctionExpressionSyntax>())
        {
            WalkEndpointHandler(handler, context);
        }

        foreach (var typeDeclaration in root.DescendantNodes().OfType<TypeDeclarationSyntax>())
        {
            WalkType(typeDeclaration, context);
        }
    }

    private static void WalkMember(SyntaxNode member, SourceContext context)
    {
        if (context.Model.GetDeclaredSymbol(member) is not IMethodSymbol method || !HasBody(member))
        {
            return;
        }

        var id = SymbolIds.CreateId(method);
        var hotChocolateEntrypoint = HotChocolateResolvers.FindEntrypoint(method, context.HotChocolateRoots);
        var symbol = new SymbolEntry(
            id,
            hotChocolateEntrypoint is null ? ClassifySymbol(method) : SymbolKind.Resolver,
            $"{method.ContainingType.Name}.{method.Name}",
            LocateMember(member, context),
            BodyHasher.ComputeHash(member),
            hotChocolateEntrypoint ?? EntrypointDetector.FindEntrypoint(method, context.ConventionalRouteTemplate) ?? context.MinimalApiRoutes.FindMethodEntrypoint(method),
            SymbolDocs.CreateMemberDoc(method, member));

        context.Buffer.AddSymbol(symbol);
        ReferenceCollector.CollectReferences(id, member, context);
    }

    private static void WalkResolver(LambdaExpressionSyntax lambda, SourceContext context)
    {
        var invocation = ResolverLambdas.FindResolveInvocation(lambda);
        var owner = lambda.Ancestors().OfType<BaseMethodDeclarationSyntax>().FirstOrDefault();

        var ownerMethod = owner is null ? null : context.Model.GetDeclaredSymbol(owner) as IMethodSymbol;
        var typeName = invocation is null || ownerMethod is null ? null : FindResolverTypeName(ownerMethod.ContainingType, context);

        if (invocation is null || ownerMethod is null || typeName is null)
        {
            return;
        }

        var fieldName = ResolverLambdas.FindFieldName(invocation) ?? $"line{context.LocateLine(lambda)}";
        var id = CreateUniqueResolverId(SymbolIds.CreateId(ownerMethod), fieldName, context.Buffer);
        var name = $"{ownerMethod.ContainingType.Name}.{fieldName}";
        var route = $"{typeName}.{fieldName}";
        var entrypoint = new EntrypointEntry(EntrypointKind.Graphql, route);
        var doc = SymbolDocs.CreateLambdaDoc(context.Model.GetSymbolInfo(lambda).Symbol as IMethodSymbol);

        context.Buffer.AddSymbol(new SymbolEntry(id, SymbolKind.Resolver, name, LocateMember(lambda, context), BodyHasher.ComputeHash(lambda), entrypoint, doc));
        ReferenceCollector.CollectReferences(id, lambda, context);
    }

    private static void WalkEndpointHandler(AnonymousFunctionExpressionSyntax handler, SourceContext context)
    {
        var entrypoint = context.MinimalApiRoutes.FindHandlerEntrypoint(handler);
        var owner = handler.Ancestors().OfType<BaseMethodDeclarationSyntax>().FirstOrDefault();
        var ownerMethod = owner is null ? null : context.Model.GetDeclaredSymbol(owner) as IMethodSymbol;

        if (entrypoint is null || ownerMethod is null)
        {
            return;
        }

        var id = SymbolIds.CreateEndpointId(SymbolIds.CreateId(ownerMethod), entrypoint.Route);
        var name = $"{ownerMethod.ContainingType.Name}.{entrypoint.Route}";
        var doc = SymbolDocs.CreateLambdaDoc(context.Model.GetSymbolInfo(handler).Symbol as IMethodSymbol);

        context.Buffer.AddSymbol(new SymbolEntry(id, SymbolKind.Method, name, LocateMember(handler, context), BodyHasher.ComputeHash(handler), entrypoint, doc));
        ReferenceCollector.CollectReferences(id, handler, context);
    }

    private static string? FindResolverTypeName(INamedTypeSymbol type, SourceContext context)
    {
        if (EntrypointDetector.IsGraphType(type))
        {
            return GraphTypeNames.GetTypeName(type);
        }

        return HotChocolateResolvers.FindCodeFirstTypeName(type, context.HotChocolateRoots, context.Model.Compilation);
    }

    private static void WalkType(TypeDeclarationSyntax typeDeclaration, SourceContext context)
    {
        if (context.Model.GetDeclaredSymbol(typeDeclaration) is INamedTypeSymbol type)
        {
            InheritanceCollector.CollectInheritance(type, context.Buffer);
        }
    }

    private static string CreateUniqueResolverId(string ownerId, string fieldName, GraphBuffer buffer)
    {
        var id = SymbolIds.CreateResolverId(ownerId, fieldName);

        for (var ordinal = 2; buffer.HasSymbol(id); ordinal++)
        {
            id = SymbolIds.CreateResolverId(ownerId, $"{fieldName}#{ordinal}");
        }

        return id;
    }

    private static bool HasBody(SyntaxNode member)
    {
        return member switch
        {
            BaseMethodDeclarationSyntax method => method.Body is not null || method.ExpressionBody is not null,
            AccessorDeclarationSyntax accessor => accessor.Body is not null || accessor.ExpressionBody is not null,
            _ => false,
        };
    }

    private static SymbolKind ClassifySymbol(IMethodSymbol method)
    {
        return method.MethodKind switch
        {
            MethodKind.Constructor or MethodKind.StaticConstructor => SymbolKind.Constructor,
            MethodKind.PropertyGet or MethodKind.PropertySet or MethodKind.EventAdd or MethodKind.EventRemove => SymbolKind.Accessor,
            _ => SymbolKind.Method,
        };
    }

    private static SourceLocation LocateMember(SyntaxNode member, SourceContext context)
    {
        var lineSpan = member.GetLocation().GetLineSpan();

        return new SourceLocation(context.RelativePath, lineSpan.StartLinePosition.Line + 1, lineSpan.EndLinePosition.Line + 1);
    }
}
