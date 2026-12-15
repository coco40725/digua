using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>正式程式的 DI 註冊：AddScoped&lt;I, T&gt;()、AddScoped(typeof(I), typeof(T)) 把哪個服務型別交給哪個實作；測試專案換的假實作不算。</summary>
public sealed class ServiceRegistrations
{
    private static readonly HashSet<string> RegistrationMethods =
    [
        "AddScoped", "AddTransient", "AddSingleton", "TryAddScoped", "TryAddTransient", "TryAddSingleton",
        "AddKeyedScoped", "AddKeyedTransient", "AddKeyedSingleton", "TryAddKeyedScoped", "TryAddKeyedTransient", "TryAddKeyedSingleton",
    ];

    private readonly Dictionary<string, List<ServiceRegistration>> registrationsByService = new(StringComparer.Ordinal);

    public static ServiceRegistrations Collect(IEnumerable<Compilation> compilations, string repositoryRoot)
    {
        var registrations = new ServiceRegistrations();

        foreach (var compilation in compilations.Where(compilation => !GraphqlTestRequestCollector.IsTestProjectName(compilation.AssemblyName ?? string.Empty)))
        {
            foreach (var tree in compilation.SyntaxTrees.Where(tree => CompilationWalker.IsRepositorySource(repositoryRoot, tree.FilePath)))
            {
                registrations.CollectTree(tree, compilation.GetSemanticModel(tree), ConcreteTypes.CreateRelativePath(repositoryRoot, tree.FilePath));
            }
        }

        return registrations;
    }

    public IReadOnlyList<ServiceRegistration> ListRegistrations(string serviceKey) => registrationsByService.GetValueOrDefault(serviceKey) ?? [];

    private void CollectTree(SyntaxTree tree, SemanticModel model, string relativePath)
    {
        foreach (var invocation in tree.GetRoot().DescendantNodes().OfType<InvocationExpressionSyntax>())
        {
            var pair = FindRegisteredPair(invocation, model);

            if (pair is null)
            {
                continue;
            }

            var line = invocation.GetLocation().GetLineSpan().StartLinePosition.Line + 1;
            var registration = new ServiceRegistration(ConcreteTypes.CreateTypeKey(pair.Value.Implementation), new EvidenceEntry(relativePath, line));
            var serviceKey = ConcreteTypes.CreateTypeKey(pair.Value.Service);

            if (!registrationsByService.TryGetValue(serviceKey, out var registrations))
            {
                registrations = [];
                registrationsByService[serviceKey] = registrations;
            }

            registrations.Add(registration);
        }
    }

    private static (ITypeSymbol Service, ITypeSymbol Implementation)? FindRegisteredPair(InvocationExpressionSyntax invocation, SemanticModel model)
    {
        if (model.GetSymbolInfo(invocation).Symbol is not IMethodSymbol method || !RegistrationMethods.Contains(method.Name))
        {
            return null;
        }

        if (method.TypeArguments.Length == 2)
        {
            return (method.TypeArguments[0], method.TypeArguments[1]);
        }

        var types = invocation.ArgumentList.Arguments
            .Select(argument => argument.Expression)
            .OfType<TypeOfExpressionSyntax>()
            .Select(typeOf => model.GetTypeInfo(typeOf.Type).Type)
            .OfType<ITypeSymbol>()
            .ToList();

        return types.Count == 2 ? (types[0], types[1]) : null;
    }
}
