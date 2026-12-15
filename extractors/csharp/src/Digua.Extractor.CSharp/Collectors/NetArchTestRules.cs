using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.Operations;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>讀 NetArchTest 的 Types.InAssembly(…).That()…ShouldNot().HaveDependencyOn(…) 這類串接，namespace 照 NetArchTest 的意思比對。</summary>
public sealed class NetArchTestRules(ConstantText constants)
{
    private static readonly Dictionary<string, NamespaceMatchKind> KindsByName = new(StringComparer.Ordinal)
    {
        ["ResideInNamespace"] = NamespaceMatchKind.Prefix,
        ["ResideInNamespaceStartingWith"] = NamespaceMatchKind.Prefix,
        ["ResideInNamespaceMatching"] = NamespaceMatchKind.Pattern,
    };

    private static readonly Dictionary<(string Should, string Condition), NamespaceRuleMode> ModesByCondition = new()
    {
        [("ShouldNot", "HaveDependencyOn")] = NamespaceRuleMode.Forbid,
        [("ShouldNot", "HaveDependencyOnAny")] = NamespaceRuleMode.Forbid,
        [("Should", "NotHaveDependencyOn")] = NamespaceRuleMode.Forbid,
        [("Should", "NotHaveDependencyOnAny")] = NamespaceRuleMode.Forbid,
        [("Should", "OnlyHaveDependenciesOn")] = NamespaceRuleMode.Only,
        [("Should", "OnlyHaveDependencyOn")] = NamespaceRuleMode.Only,
    };

    private readonly PredicateReader predicates = new(constants, KindsByName);

    public RuleReadResult? Read(IReadOnlyList<FluentStep> steps, IReadOnlyDictionary<IParameterSymbol, string> bindings)
    {
        var shouldIndex = steps.ToList().FindIndex(step => step.Name is "Should" or "ShouldNot");

        if (shouldIndex < 0 || shouldIndex + 1 >= steps.Count)
        {
            return null;
        }

        var condition = steps[shouldIndex + 1];

        if (!ModesByCondition.TryGetValue((steps[shouldIndex].Name, condition.Name), out var mode))
        {
            return condition.Name.Contains("Dependenc", StringComparison.Ordinal) ? RuleReadResult.Skip($"uses {condition.Name}") : null;
        }

        if (steps.Skip(shouldIndex + 2).Any(step => step.Name is "And" or "Or"))
        {
            return RuleReadResult.Skip("combines several conditions");
        }

        return ReadSides(steps, (shouldIndex, mode), bindings);
    }

    private RuleReadResult ReadSides(IReadOnlyList<FluentStep> steps, (int ShouldIndex, NamespaceRuleMode Mode) found, IReadOnlyDictionary<IParameterSymbol, string> bindings)
    {
        var thatIndex = steps.Take(found.ShouldIndex).ToList().FindIndex(step => step.Name == "That");
        var (from, fromFailure) = thatIndex < 0
            ? (null, "checks every type, not types picked by namespace")
            : predicates.Read(steps.Take(found.ShouldIndex).Skip(thatIndex + 1), bindings);
        var (to, toFailure) = ReadTargets(steps[found.ShouldIndex + 1], bindings);

        if (from is null || to is null)
        {
            return RuleReadResult.Skip(fromFailure ?? toFailure ?? "unreadable");
        }

        return RuleReadResult.Read(new RuleReading(found.Mode, from, to, null));
    }

    private (NamespaceSelection? Selection, string? Failure) ReadTargets(FluentStep condition, IReadOnlyDictionary<IParameterSymbol, string> bindings)
    {
        var matchers = new List<NamespaceMatcher>();

        foreach (var argument in condition.Arguments.SelectMany(ListElements))
        {
            var (matcher, failure) = predicates.ReadText(argument, NamespaceMatchKind.OrBelow, bindings);

            if (matcher is null)
            {
                return (null, failure);
            }

            matchers.Add(matcher);
        }

        return matchers.Count == 0 ? (null, $"{condition.Name} names no namespace") : (new NamespaceSelection(matchers[0], [.. matchers.Skip(1).Select(matcher => (true, matcher))]), null);
    }

    private static IEnumerable<IOperation> ListElements(IOperation argument)
    {
        return FluentChain.Unwrap(argument) is IArrayCreationOperation { Initializer: { } initializer } ? initializer.ElementValues : [argument];
    }
}
