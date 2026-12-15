using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.Operations;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>讀 ArchUnitNET 的 Types().That()…Should().NotDependOnAny(…) 這類串接，namespace 照 ArchUnitNET 的意思比對。</summary>
public sealed class ArchUnitNetRules(ConstantText constants)
{
    private static readonly Dictionary<string, NamespaceMatchKind> KindsByName = new(StringComparer.Ordinal)
    {
        ["ResideInNamespace"] = NamespaceMatchKind.Exact,
        ["ResideInNamespaceOrBelow"] = NamespaceMatchKind.OrBelow,
        ["ResideInNamespaceMatching"] = NamespaceMatchKind.Pattern,
    };

    private static readonly Dictionary<(string Should, string Condition), NamespaceRuleMode> ModesByCondition = new()
    {
        [("Should", "NotDependOnAny")] = NamespaceRuleMode.Forbid,
        [("Should", "NotDependOnAnyTypesThat")] = NamespaceRuleMode.Forbid,
        [("ShouldNot", "DependOnAny")] = NamespaceRuleMode.Forbid,
        [("ShouldNot", "DependOnAnyTypesThat")] = NamespaceRuleMode.Forbid,
        [("Should", "OnlyDependOn")] = NamespaceRuleMode.Only,
        [("Should", "OnlyDependOnTypesThat")] = NamespaceRuleMode.Only,
    };

    private static readonly HashSet<string> TrailingNames = new(StringComparer.Ordinal)
    {
        "Because", "Check", "HasNoViolations", "Evaluate", "WithoutRequiringPositiveResults", "AndShould", "OrShould",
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
            return condition.Name.Contains("Depend", StringComparison.Ordinal) ? RuleReadResult.Skip($"uses {condition.Name}") : null;
        }

        if (steps.Any(step => step.Name is "AndShould" or "OrShould"))
        {
            return RuleReadResult.Skip("combines several conditions");
        }

        return ReadSides(steps, (shouldIndex, mode), bindings);
    }

    private RuleReadResult ReadSides(IReadOnlyList<FluentStep> steps, (int ShouldIndex, NamespaceRuleMode Mode) found, IReadOnlyDictionary<IParameterSymbol, string> bindings)
    {
        var (from, fromFailure) = ReadSubject(steps.Take(found.ShouldIndex).ToList(), bindings);
        var condition = steps[found.ShouldIndex + 1];
        var (to, toFailure) = condition.Name.EndsWith("TypesThat", StringComparison.Ordinal)
            ? predicates.Read(steps.Skip(found.ShouldIndex + 2).TakeWhile(step => !TrailingNames.Contains(step.Name)), bindings)
            : ReadProvider(condition, bindings);

        if (from is null || to is null)
        {
            return RuleReadResult.Skip(fromFailure ?? toFailure ?? "unreadable");
        }

        return RuleReadResult.Read(new RuleReading(found.Mode, from, to, FindBecause(steps, bindings)));
    }

    private (NamespaceSelection? Selection, string? Failure) ReadSubject(IReadOnlyList<FluentStep> steps, IReadOnlyDictionary<IParameterSymbol, string> bindings)
    {
        var thatIndex = steps.ToList().FindIndex(step => step.Name == "That");

        return thatIndex < 0 ? (null, "checks every type, not types picked by namespace") : predicates.Read(steps.Skip(thatIndex + 1), bindings);
    }

    private (NamespaceSelection? Selection, string? Failure) ReadProvider(FluentStep condition, IReadOnlyDictionary<IParameterSymbol, string> bindings)
    {
        var provider = condition.Arguments.Count == 1 ? ResolveProvider(condition.Arguments[0]) : null;

        return provider is null ? (null, $"the types of {condition.Name} are not picked by namespace") : ReadSubject(FluentChain.Flatten(provider), bindings);
    }

    private IInvocationOperation? ResolveProvider(IOperation argument)
    {
        var value = FluentChain.Unwrap(argument);
        var symbol = value switch
        {
            ILocalReferenceOperation local => (ISymbol)local.Local,
            IFieldReferenceOperation field => field.Field,
            _ => null,
        };

        return FluentChain.Unwrap(symbol is null ? value : constants.FindInitializer(symbol)) as IInvocationOperation;
    }

    private string? FindBecause(IReadOnlyList<FluentStep> steps, IReadOnlyDictionary<IParameterSymbol, string> bindings)
    {
        var because = steps.FirstOrDefault(step => step.Name == "Because" && step.Arguments.Count == 1);

        return because is null ? null : constants.Evaluate(because.Arguments[0], bindings);
    }
}
