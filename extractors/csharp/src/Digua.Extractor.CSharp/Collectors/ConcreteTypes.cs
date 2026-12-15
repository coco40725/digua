using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>repo 裡每個可以建立的類別，照它實作的介面、繼承的基底類別分組，用來找某個服務型別有哪些實作。</summary>
public sealed class ConcreteTypes
{
    private readonly Dictionary<string, List<INamedTypeSymbol>> typesByService = new(StringComparer.Ordinal);
    private readonly HashSet<string> seenTypes = new(StringComparer.Ordinal);

    public static ConcreteTypes Collect(IEnumerable<Compilation> compilations, string repositoryRoot)
    {
        var concreteTypes = new ConcreteTypes();

        foreach (var compilation in compilations)
        {
            foreach (var tree in compilation.SyntaxTrees.Where(tree => CompilationWalker.IsRepositorySource(repositoryRoot, tree.FilePath)))
            {
                concreteTypes.CollectTree(tree, compilation.GetSemanticModel(tree));
            }
        }

        return concreteTypes;
    }

    public static string CreateTypeKey(ITypeSymbol type) => type.ToDisplayString(SymbolDisplayFormat.FullyQualifiedFormat);

    public static string CreateRelativePath(string repositoryRoot, string filePath) => Path.GetRelativePath(repositoryRoot, filePath).Replace('\\', '/');

    public static bool IsConcrete(INamedTypeSymbol type)
    {
        return type.TypeKind is TypeKind.Class or TypeKind.Struct && !type.IsAbstract && !type.IsStatic && !type.IsGenericType;
    }

    public IReadOnlyList<INamedTypeSymbol> ListImplementations(string serviceKey) => typesByService.GetValueOrDefault(serviceKey) ?? [];

    private void CollectTree(SyntaxTree tree, SemanticModel model)
    {
        var types = tree.GetRoot().DescendantNodes()
            .OfType<TypeDeclarationSyntax>()
            .Select(declaration => model.GetDeclaredSymbol(declaration))
            .OfType<INamedTypeSymbol>()
            .Where(IsConcrete);

        foreach (var type in types.Where(type => seenTypes.Add(CreateTypeKey(type))))
        {
            AddType(type);
        }
    }

    private void AddType(INamedTypeSymbol type)
    {
        var serviceKeys = ListBaseTypes(type).Concat(type.AllInterfaces).Select(CreateTypeKey).Distinct(StringComparer.Ordinal);

        foreach (var serviceKey in serviceKeys)
        {
            if (!typesByService.TryGetValue(serviceKey, out var implementations))
            {
                implementations = [];
                typesByService[serviceKey] = implementations;
            }

            implementations.Add(type);
        }
    }

    private static IEnumerable<INamedTypeSymbol> ListBaseTypes(INamedTypeSymbol type)
    {
        for (var current = type; current is not null && current.SpecialType != SpecialType.System_Object; current = current.BaseType)
        {
            yield return current;
        }
    }
}
