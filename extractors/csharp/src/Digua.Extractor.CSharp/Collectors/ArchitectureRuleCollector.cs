using Digua.Extractor.CSharp.Reader;
using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Microsoft.CodeAnalysis.Operations;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>找出測試裡用 ArchUnitNET、NetArchTest 寫的相依規則，換成 repo 裡實際有的 namespace，依測試檔分組寫進快照。</summary>
public sealed class ArchitectureRuleCollector : ICollector
{
    private const string ArchUnitNetTool = "ArchUnitNET";
    private const string NetArchTestTool = "NetArchTest";

    public void Collect(CompiledRepository repository, SnapshotBuilder builder)
    {
        if (!repository.Compilations.Any(HasRuleTool))
        {
            return;
        }

        var modelsByTree = repository.Compilations
            .SelectMany(compilation => compilation.SyntaxTrees.Select(tree => (tree, model: compilation.GetSemanticModel(tree))))
            .GroupBy(pair => pair.tree)
            .ToDictionary(group => group.Key, group => group.First().model);
        var constants = new ConstantText(tree => modelsByTree.GetValueOrDefault(tree));
        var context = new RuleContext(new ArchUnitNetRules(constants), new NetArchTestRules(constants), ListNamespaces(repository.Compilations), repository.RepositoryRoot);
        var foundRules = modelsByTree.Values
            .Where(model => HasRuleTool(model.Compilation) && HasDependencyCondition(model.SyntaxTree))
            .SelectMany(model => FindRules(model, context))
            .ToList();

        foreach (var config in foundRules.GroupBy(found => (found.Tool, found.Path)))
        {
            builder.AddBoundaryConfig(CreateConfig(config.Key, config.ToList(), context.NamespaceNames));
        }
    }

    private static bool HasDependencyCondition(SyntaxTree tree)
    {
        return tree.GetRoot().DescendantNodes().OfType<SimpleNameSyntax>().Any(name => name.Identifier.ValueText.Contains("Depend", StringComparison.Ordinal));
    }

    private static bool HasRuleTool(Compilation compilation)
    {
        return compilation.GlobalNamespace.GetNamespaceMembers().Any(member => member.Name.StartsWith(ArchUnitNetTool, StringComparison.Ordinal) || member.Name.StartsWith(NetArchTestTool, StringComparison.Ordinal));
    }

    private static IReadOnlyCollection<string> ListNamespaces(IReadOnlyList<Compilation> compilations)
    {
        return compilations
            .SelectMany(compilation => ListTypes(compilation.Assembly.GlobalNamespace))
            .Select(type => type.ContainingNamespace)
            .Where(containing => !containing.IsGlobalNamespace)
            .Select(containing => containing.ToDisplayString())
            .ToHashSet(StringComparer.Ordinal);
    }

    private static IEnumerable<INamedTypeSymbol> ListTypes(INamespaceSymbol namespaceSymbol)
    {
        return namespaceSymbol.GetTypeMembers().Concat(namespaceSymbol.GetNamespaceMembers().SelectMany(ListTypes));
    }

    private static IEnumerable<FoundRule> FindRules(SemanticModel model, RuleContext context)
    {
        return model.SyntaxTree.GetRoot().DescendantNodes()
            .OfType<InvocationExpressionSyntax>()
            .Select(node => model.GetOperation(node))
            .OfType<IInvocationOperation>()
            .Where(FluentChain.IsLast)
            .SelectMany(invocation => ReadChain(invocation, model, context));
    }

    private static IEnumerable<FoundRule> ReadChain(IInvocationOperation last, SemanticModel model, RuleContext context)
    {
        var tool = FindTool(last.TargetMethod);
        var member = FindMember(model.GetEnclosingSymbol(last.Syntax.SpanStart));

        if (tool is null || member is null)
        {
            return [];
        }

        var steps = FluentChain.Flatten(last);
        var path = Path.GetRelativePath(context.RepositoryRoot, model.SyntaxTree.FilePath).Replace('\\', '/');

        return DataRows.List(member).Select(row => (row, result: context.Read(tool, steps, row.Bindings)))
            .Where(read => read.result is not null)
            .Select(read => new FoundRule(tool, path, $"{member.ContainingType.Name}.{member.Name}{read.row.Suffix}", read.result!));
    }

    private static string? FindTool(IMethodSymbol method)
    {
        var namespaceName = method.ContainingNamespace?.ToDisplayString() ?? string.Empty;

        if (namespaceName.StartsWith(ArchUnitNetTool, StringComparison.Ordinal))
        {
            return ArchUnitNetTool;
        }

        return namespaceName.StartsWith(NetArchTestTool, StringComparison.Ordinal) ? NetArchTestTool : null;
    }

    private static ISymbol? FindMember(ISymbol? symbol)
    {
        for (var current = symbol; current is not null; current = current.ContainingSymbol)
        {
            if (current is IMethodSymbol { MethodKind: MethodKind.Ordinary } or IFieldSymbol or IPropertySymbol)
            {
                return current;
            }
        }

        return null;
    }

    private static BoundaryConfigEntry CreateConfig((string Tool, string Path) key, IReadOnlyList<FoundRule> foundRules, IReadOnlyCollection<string> namespaceNames)
    {
        var namedRules = NameUniquely(foundRules);
        var rules = namedRules
            .Where(named => named.Found.Result.Rule is not null)
            .Select(named => CreateRule(named.Name, named.Found.Result.Rule!, namespaceNames))
            .ToList();
        var skippedRules = namedRules
            .Where(named => named.Found.Result.Rule is null)
            .Select(named => $"{named.Name}: {named.Found.Result.SkipReason}")
            .ToList();

        return new BoundaryConfigEntry(key.Tool, key.Path, BoundaryConfigStatus.Read, rules, skippedRules.Count == 0 ? null : skippedRules);
    }

    private static IReadOnlyList<(string Name, FoundRule Found)> NameUniquely(IReadOnlyList<FoundRule> foundRules)
    {
        var counts = new Dictionary<string, int>(StringComparer.Ordinal);

        return foundRules.Select(found =>
        {
            var count = counts[found.Name] = counts.GetValueOrDefault(found.Name) + 1;

            return (count == 1 ? found.Name : $"{found.Name} #{count}", found);
        }).ToList();
    }

    private static BoundaryRuleEntry CreateRule(string name, RuleReading rule, IReadOnlyCollection<string> namespaceNames)
    {
        var namespaces = new NamespaceRuleEntry(rule.Mode, rule.From.Select(namespaceNames), rule.To.Select(namespaceNames));

        return new BoundaryRuleEntry(name, rule.Comment, namespaces);
    }

    private sealed record FoundRule(string Tool, string Path, string Name, RuleReadResult Result);

    private sealed record RuleContext(ArchUnitNetRules ArchUnitNet, NetArchTestRules NetArchTest, IReadOnlyCollection<string> NamespaceNames, string RepositoryRoot)
    {
        public RuleReadResult? Read(string tool, IReadOnlyList<FluentStep> steps, IReadOnlyDictionary<IParameterSymbol, string> bindings)
        {
            return tool == ArchUnitNetTool ? ArchUnitNet.Read(steps, bindings) : NetArchTest.Read(steps, bindings);
        }
    }
}
