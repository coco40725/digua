using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.Operations;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>把 a.B().C().D() 這種串接攤成由內到外的步驟；串接的最後一步是後面沒有再接呼叫的那一個。</summary>
public static class FluentChain
{
    public static IReadOnlyList<FluentStep> Flatten(IInvocationOperation last)
    {
        var steps = new List<FluentStep>();

        for (var current = (IOperation?)last; current is IInvocationOperation invocation; current = FindReceiver(invocation))
        {
            steps.Add(new FluentStep(invocation.TargetMethod.Name, invocation));
        }

        steps.Reverse();

        return steps;
    }

    public static bool IsLast(IInvocationOperation invocation)
    {
        var parent = invocation.Parent;

        while (parent is IConversionOperation or IArgumentOperation)
        {
            parent = parent.Parent;
        }

        return parent is not IInvocationOperation next || !ReferenceEquals(FindReceiver(next), invocation);
    }

    public static IOperation? Unwrap(IOperation? value) => value is IConversionOperation conversion ? Unwrap(conversion.Operand) : value;

    private static IOperation? FindReceiver(IInvocationOperation invocation)
    {
        var isExtension = invocation.TargetMethod.IsExtensionMethod && invocation.Arguments.Length > 0;

        return Unwrap(invocation.Instance ?? (isExtension ? invocation.Arguments[0].Value : null));
    }
}
