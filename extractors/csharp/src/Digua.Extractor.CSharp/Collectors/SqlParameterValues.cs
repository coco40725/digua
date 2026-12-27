using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Microsoft.CodeAnalysis.Operations;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>參數的 SQL：呼叫端代入的字串或布林值；沒有呼叫端代入時，private 方法和建構子的參數往每個呼叫端追，最多三層。</summary>
public sealed class SqlParameterValues(SqlTextResolver resolver, CallerIndex callers)
{
    public SqlValues? ResolveParameter(IParameterSymbol parameter, SqlFrame frame)
    {
        if (frame.HasBinding(parameter) || !frame.CanClimb || parameter.ContainingSymbol is not IMethodSymbol method || !IsClimbable(method))
        {
            return frame.FindBinding(parameter);
        }

        var sites = callers.ListCallSites(method).Where(site => frame.Constructions?.Allows(site.Syntax) ?? true).ToList();
        var callerFrame = frame.Climbed();

        return sites.Count == 0 ? null : SqlValues.Union(sites.Select(site => ResolveSiteArgument(site, parameter, callerFrame)));
    }

    public SqlFrame BindArguments(IOperation site, SqlFrame callerFrame)
    {
        var calleeFrame = callerFrame.Unbound() with { IsBound = true };

        foreach (var argument in ReadArguments(site).Where(argument => argument.Parameter is not null))
        {
            calleeFrame = BindArgument(calleeFrame, argument, callerFrame);
        }

        return calleeFrame;
    }

    private static bool IsClimbable(IMethodSymbol method)
    {
        return method.MethodKind == MethodKind.Constructor || method is { MethodKind: MethodKind.Ordinary, DeclaredAccessibility: Accessibility.Private };
    }

    private static IEnumerable<IArgumentOperation> ReadArguments(IOperation site)
    {
        return site switch
        {
            IInvocationOperation invocation => invocation.Arguments,
            IObjectCreationOperation creation => creation.Arguments,
            _ => [],
        };
    }

    private static bool? ReadFlag(IOperation value, SqlFrame callerFrame)
    {
        return value switch
        {
            { ConstantValue: { HasValue: true, Value: bool constant } } => constant,
            IParameterReferenceOperation reference => callerFrame.FindFlag(reference.Parameter),
            _ => null,
        };
    }

    private SqlFrame BindArgument(SqlFrame calleeFrame, IArgumentOperation argument, SqlFrame callerFrame)
    {
        var parameter = argument.Parameter!.OriginalDefinition;

        if (ReadFlag(argument.Value, callerFrame) is { } flag)
        {
            return calleeFrame with { Flags = calleeFrame.Flags.SetItem(parameter, flag) };
        }

        return calleeFrame.Bind(parameter, ResolveArgument(argument, callerFrame));
    }

    private SqlValues? ResolveSiteArgument(IOperation site, IParameterSymbol parameter, SqlFrame callerFrame)
    {
        var argument = ReadArguments(site).FirstOrDefault(candidate => candidate.Parameter?.Ordinal == parameter.Ordinal);

        return argument is null ? null : ResolveArgument(argument, callerFrame);
    }

    private SqlValues? ResolveArgument(IArgumentOperation argument, SqlFrame callerFrame)
    {
        if (argument.ArgumentKind == ArgumentKind.DefaultValue)
        {
            return argument.Value.ConstantValue.Value is string text ? SqlValues.Of(text) : null;
        }

        return argument is { ArgumentKind: ArgumentKind.Explicit, Value.Syntax: ExpressionSyntax expression, SemanticModel: { } model } ? resolver.ResolveText(expression, model, callerFrame) : null;
    }
}
