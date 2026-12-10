using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>用 AddQueryType&lt;T&gt;() 這類呼叫註冊成 HotChocolate 根型別的 class，對到根型別名。</summary>
public sealed class HotChocolateRoots
{
    private static readonly Dictionary<string, string> RootNamesByRegistration = new(StringComparer.Ordinal)
    {
        ["AddQueryType"] = "Query",
        ["AddMutationType"] = "Mutation",
        ["AddSubscriptionType"] = "Subscription",
    };

    private readonly Dictionary<string, string> rootNamesByType;

    private HotChocolateRoots(Dictionary<string, string> rootNamesByType)
    {
        this.rootNamesByType = rootNamesByType;
    }

    public static HotChocolateRoots Collect(Compilation compilation)
    {
        var rootNamesByType = new Dictionary<string, string>(StringComparer.Ordinal);

        foreach (var tree in compilation.SyntaxTrees)
        {
            var model = compilation.GetSemanticModel(tree);
            var registrations = tree.GetRoot().DescendantNodes().OfType<GenericNameSyntax>().Where(IsRootRegistration);

            foreach (var registration in registrations)
            {
                AddRegistration(registration, model, rootNamesByType);
            }
        }

        return new HotChocolateRoots(rootNamesByType);
    }

    public string? FindRootName(INamedTypeSymbol type)
    {
        return rootNamesByType.GetValueOrDefault(type.OriginalDefinition.ToDisplayString());
    }

    private static bool IsRootRegistration(GenericNameSyntax name)
    {
        return name.TypeArgumentList.Arguments.Count == 1 && RootNamesByRegistration.ContainsKey(name.Identifier.ValueText);
    }

    private static void AddRegistration(GenericNameSyntax registration, SemanticModel model, Dictionary<string, string> rootNamesByType)
    {
        var typeArgument = registration.TypeArgumentList.Arguments[0];

        if (model.GetTypeInfo(typeArgument).Type is INamedTypeSymbol rootType)
        {
            rootNamesByType[rootType.OriginalDefinition.ToDisplayString()] = RootNamesByRegistration[registration.Identifier.ValueText];
        }
    }
}
