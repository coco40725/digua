using Microsoft.CodeAnalysis;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>把 That() 之後那串 namespace 條件讀成 NamespaceSelection；遇到 namespace 以外的條件或不是常數的參數就讀不出來。</summary>
public sealed class PredicateReader(ConstantText constants, IReadOnlyDictionary<string, NamespaceMatchKind> kindsByName)
{
    private static readonly HashSet<string> IgnoredNames = new(StringComparer.Ordinal) { "As" };

    public (NamespaceSelection? Selection, string? Failure) Read(IEnumerable<FluentStep> steps, IReadOnlyDictionary<IParameterSymbol, string> bindings)
    {
        var matchers = new List<(bool IsOr, NamespaceMatcher Matcher)>();
        var isOr = false;

        foreach (var step in steps.Where(step => !IgnoredNames.Contains(step.Name)))
        {
            if (step.Name is "And" or "Or")
            {
                isOr = step.Name == "Or";

                continue;
            }

            var (matcher, failure) = ReadMatcher(step, bindings);

            if (matcher is null)
            {
                return (null, failure);
            }

            matchers.Add((isOr, matcher));
        }

        return matchers.Count == 0 ? (null, "picks no namespace") : (new NamespaceSelection(matchers[0].Matcher, matchers[1..]), null);
    }

    public (NamespaceMatcher? Matcher, string? Failure) ReadText(IOperation argument, NamespaceMatchKind kind, IReadOnlyDictionary<IParameterSymbol, string> bindings)
    {
        var text = constants.Evaluate(argument, bindings);

        if (text is null)
        {
            return (null, "an argument is not a constant");
        }

        var matcher = new NamespaceMatcher(kind, text);

        return matcher.IsValid() ? (matcher, null) : (null, $"{text} is not a valid regex");
    }

    private (NamespaceMatcher? Matcher, string? Failure) ReadMatcher(FluentStep step, IReadOnlyDictionary<IParameterSymbol, string> bindings)
    {
        if (!kindsByName.TryGetValue(step.Name, out var kind))
        {
            return (null, $"filters types by {step.Name}");
        }

        if (step.Arguments.Count == 2 && step.Arguments[1].ConstantValue.Value is true)
        {
            kind = NamespaceMatchKind.Pattern;
        }

        return step.Arguments.Count is 1 or 2 ? ReadText(step.Arguments[0], kind, bindings) : (null, $"{step.Name} takes no namespace");
    }
}
