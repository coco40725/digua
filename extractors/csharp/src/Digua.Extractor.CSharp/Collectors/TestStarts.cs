using Digua.Extractor.CSharp.Reader;
using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>測試框架跑一個測試之前會先建立的型別：測試類別自己、它要的共用 fixture，以及這些建構式要的 repo 型別。</summary>
public sealed class TestStarts
{
    private static readonly HashSet<string> FixtureContracts = new(StringComparer.Ordinal) { "IClassFixture", "ICollectionFixture" };
    private static readonly HashSet<string> CollectionMarks = new(StringComparer.Ordinal) { "Xunit.CollectionAttribute" };

    private readonly Dictionary<string, INamedTypeSymbol> collectionsByName = new(StringComparer.Ordinal);

    public static TestStarts Collect(CompiledRepository repository)
    {
        var starts = new TestStarts();

        foreach (var compilation in repository.Compilations)
        {
            foreach (var tree in compilation.SyntaxTrees.Where(tree => CompilationWalker.IsRepositorySource(repository.RepositoryRoot, tree.FilePath)))
            {
                starts.CollectDefinitions(tree, compilation.GetSemanticModel(tree));
            }
        }

        return starts;
    }

    public IReadOnlyList<INamedTypeSymbol> ListStartedTypes(INamedTypeSymbol testClass)
    {
        var fixtures = ListOwners(testClass).SelectMany(ListFixtures);
        var startedTypes = new List<INamedTypeSymbol> { testClass };

        startedTypes.AddRange(fixtures);

        for (var index = 0; index < startedTypes.Count; index++)
        {
            var neededTypes = ListConstructorTypes(startedTypes[index]).Where(type => !startedTypes.Contains(type, SymbolEqualityComparer.Default)).ToList();

            startedTypes.AddRange(neededTypes);
        }

        return startedTypes;
    }

    private void CollectDefinitions(SyntaxTree tree, SemanticModel model)
    {
        foreach (var declaration in tree.GetRoot().DescendantNodes().OfType<ClassDeclarationSyntax>().Where(declaration => declaration.AttributeLists.Count > 0))
        {
            var type = model.GetDeclaredSymbol(declaration) as INamedTypeSymbol;
            var definition = type?.GetAttributes().FirstOrDefault(attribute => attribute.AttributeClass?.ToDisplayString() == "Xunit.CollectionDefinitionAttribute");

            if (type is not null && definition is not null)
            {
                collectionsByName.TryAdd(ReadCollectionName(definition) ?? SymbolIds.CreateId(type), type);
            }
        }
    }

    private IEnumerable<INamedTypeSymbol> ListOwners(INamedTypeSymbol testClass)
    {
        for (var current = testClass; current is not null; current = current.BaseType)
        {
            yield return current;

            foreach (var mark in current.GetAttributes().Where(attribute => TestAttributes.HasMark(attribute, CollectionMarks)))
            {
                if (ReadCollectionName(mark) is { } name && collectionsByName.TryGetValue(name, out var collection))
                {
                    yield return collection;
                }
            }
        }
    }

    private static string? ReadCollectionName(AttributeData mark)
    {
        var argument = mark.ConstructorArguments.Select(constant => constant.Value).FirstOrDefault() ?? mark.AttributeClass?.TypeArguments.FirstOrDefault();

        return argument is ITypeSymbol type ? SymbolIds.CreateId(type) : argument as string;
    }

    private static IEnumerable<INamedTypeSymbol> ListFixtures(INamedTypeSymbol owner)
    {
        return owner.AllInterfaces.Where(contract => FixtureContracts.Contains(contract.Name)).SelectMany(contract => contract.TypeArguments.OfType<INamedTypeSymbol>());
    }

    private static IEnumerable<INamedTypeSymbol> ListConstructorTypes(INamedTypeSymbol type)
    {
        return type.InstanceConstructors
            .SelectMany(constructor => constructor.Parameters)
            .Select(parameter => parameter.Type)
            .OfType<INamedTypeSymbol>()
            .Where(needed => needed is { TypeKind: TypeKind.Class, IsAbstract: false, IsRecord: false, SpecialType: SpecialType.None });
    }
}
