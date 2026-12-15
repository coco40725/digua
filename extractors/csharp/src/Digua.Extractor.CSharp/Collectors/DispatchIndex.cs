using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>判斷一個介面或虛擬呼叫實際會執行哪個成員：先看型別有幾個實作，有好幾個時再用 DI 註冊縮小；繼承來的樣板方法在具體類別上另外記一份。</summary>
public sealed class DispatchIndex
{
    private const int HelperDepth = 2;

    private readonly ConcreteTypes concreteTypes;
    private readonly ServiceRegistrations registrations;
    private readonly Dictionary<SyntaxTree, Compilation> compilationsByTree = [];
    private readonly Dictionary<(string Type, string Member), bool> specializationByMember = [];

    private DispatchIndex(ConcreteTypes concreteTypes, ServiceRegistrations registrations, string repositoryRoot)
    {
        this.concreteTypes = concreteTypes;
        this.registrations = registrations;
        RepositoryRoot = repositoryRoot;
    }

    public string RepositoryRoot { get; }

    public static DispatchIndex Collect(IReadOnlyList<Compilation> compilations, string repositoryRoot)
    {
        var index = new DispatchIndex(ConcreteTypes.Collect(compilations, repositoryRoot), ServiceRegistrations.Collect(compilations, repositoryRoot), repositoryRoot);

        foreach (var compilation in compilations)
        {
            foreach (var tree in compilation.SyntaxTrees)
            {
                index.compilationsByTree.TryAdd(tree, compilation);
            }
        }

        return index;
    }

    public EvidenceEntry? FindHostedService(INamedTypeSymbol type) => registrations.FindHostedService(ConcreteTypes.CreateTypeKey(type));

    public SemanticModel? FindModel(SyntaxTree tree) => compilationsByTree.TryGetValue(tree, out var compilation) ? compilation.GetSemanticModel(tree) : null;

    public DispatchTarget? FindTarget(IMethodSymbol method, INamedTypeSymbol? thisType)
    {
        if (method.IsStatic || (thisType is null && !DispatchMembers.IsVirtualMember(method)))
        {
            return null;
        }

        var (type, registration) = thisType is null ? FindSingleImplementation(method.ContainingType) : (thisType, null);
        var implementation = type is null ? null : DispatchMembers.FindImplementation(type, method);

        if (type is null || implementation is null)
        {
            return null;
        }

        var toId = ShouldSpecialize(type, implementation) ? DispatchMembers.CreateSpecializedId(type, implementation) : SymbolIds.CreateId(implementation);

        return toId == SymbolIds.CreateId(method) ? null : new DispatchTarget(toId, registration);
    }

    public IEnumerable<IMethodSymbol> ListTemplates(INamedTypeSymbol type)
    {
        for (var current = type.BaseType; current is not null && current.SpecialType != SpecialType.System_Object; current = current.BaseType)
        {
            foreach (var inherited in current.GetMembers().OfType<IMethodSymbol>().Where(IsTemplateCandidate))
            {
                var implementation = DispatchMembers.FindImplementation(type, inherited);

                if (SymbolEqualityComparer.Default.Equals(implementation, inherited) && NeedsSpecialization(type, inherited))
                {
                    yield return inherited;
                }
            }
        }
    }

    private bool ShouldSpecialize(INamedTypeSymbol type, IMethodSymbol implementation)
    {
        return !DispatchMembers.IsDeclaredIn(implementation, type) && NeedsSpecialization(type, implementation);
    }

    private (INamedTypeSymbol? Type, EvidenceEntry? Registration) FindSingleImplementation(INamedTypeSymbol serviceType)
    {
        var serviceKey = ConcreteTypes.CreateTypeKey(serviceType);
        var candidates = concreteTypes.ListImplementations(serviceKey);
        var registered = registrations.ListRegistrations(serviceKey)
            .Select(registration => (Type: candidates.FirstOrDefault(candidate => ConcreteTypes.CreateTypeKey(candidate) == registration.ImplementationKey), registration.Evidence))
            .Where(pair => pair.Type is not null)
            .ToList();

        if (registered.Count > 0)
        {
            return registered.Select(pair => pair.Type).Distinct(SymbolEqualityComparer.Default).Count() == 1 ? (registered[^1].Type, registered[^1].Evidence) : (null, null);
        }

        return candidates.Count == 1 ? (candidates[0], null) : (null, null);
    }

    private bool NeedsSpecialization(INamedTypeSymbol type, IMethodSymbol inherited)
    {
        var key = (ConcreteTypes.CreateTypeKey(type), SymbolIds.CreateId(inherited));

        if (!specializationByMember.TryGetValue(key, out var needed))
        {
            specializationByMember[key] = false;
            needed = CallsOverriddenMember(type, inherited, HelperDepth);
            specializationByMember[key] = needed;
        }

        return needed;
    }

    private bool CallsOverriddenMember(INamedTypeSymbol type, IMethodSymbol inherited, int helperDepth)
    {
        var declaration = inherited.OriginalDefinition.DeclaringSyntaxReferences.FirstOrDefault()?.GetSyntax();
        var model = declaration is null ? null : FindModel(declaration.SyntaxTree);

        if (declaration is null || model is null)
        {
            return false;
        }

        return declaration.DescendantNodes()
            .OfType<InvocationExpressionSyntax>()
            .Where(DispatchMembers.IsThisReceiver)
            .Select(invocation => model.GetSymbolInfo(invocation).Symbol as IMethodSymbol)
            .OfType<IMethodSymbol>()
            .Any(called => IsRedirected(type, called, helperDepth));
    }

    private bool IsRedirected(INamedTypeSymbol type, IMethodSymbol called, int helperDepth)
    {
        if (called.IsStatic || called.MethodKind != MethodKind.Ordinary)
        {
            return false;
        }

        var implementation = DispatchMembers.FindImplementation(type, called);

        if (implementation is null)
        {
            return false;
        }

        if (DispatchMembers.IsVirtualMember(called) && SymbolIds.CreateId(implementation) != SymbolIds.CreateId(called))
        {
            return true;
        }

        return helperDepth > 0 && !DispatchMembers.IsDeclaredIn(implementation, type) && CallsOverriddenMember(type, implementation, helperDepth - 1);
    }

    private static bool IsTemplateCandidate(IMethodSymbol method)
    {
        return method.MethodKind == MethodKind.Ordinary && !method.IsAbstract && !method.IsStatic && !method.IsImplicitlyDeclared;
    }
}
