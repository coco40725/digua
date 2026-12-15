using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>在一個具體類別上找某個介面或虛擬成員實際的實作；成員用 symbol id 比對，不同 Compilation 的 symbol 也能對上。</summary>
public static class DispatchMembers
{
    public static bool IsVirtualMember(IMethodSymbol method)
    {
        return !method.IsStatic && (method.ContainingType.TypeKind == TypeKind.Interface || method.IsAbstract || method.IsVirtual || method.IsOverride);
    }

    public static bool IsThisReceiver(InvocationExpressionSyntax invocation)
    {
        return invocation.Expression is SimpleNameSyntax or MemberAccessExpressionSyntax { Expression: ThisExpressionSyntax };
    }

    public static bool IsBaseReceiver(InvocationExpressionSyntax invocation)
    {
        return invocation.Expression is MemberAccessExpressionSyntax { Expression: BaseExpressionSyntax };
    }

    public static IMethodSymbol? FindImplementation(INamedTypeSymbol type, IMethodSymbol member)
    {
        var memberId = SymbolIds.CreateId(member);

        return member.ContainingType.TypeKind == TypeKind.Interface
            ? FindInterfaceImplementation(type, member, memberId)
            : FindClassMember(type, member.Name, memberId);
    }

    public static bool IsDeclaredIn(IMethodSymbol method, INamedTypeSymbol type)
    {
        return SymbolEqualityComparer.Default.Equals(method.ContainingType.OriginalDefinition, type.OriginalDefinition);
    }

    public static string CreateSpecializedId(INamedTypeSymbol type, IMethodSymbol inherited)
    {
        var parameterTypes = inherited.Parameters.Select(parameter => DescribeParameterType(parameter));
        var parameters = inherited.Parameters.Length == 0 ? string.Empty : $"({string.Join(',', parameterTypes)})";
        var typePath = type.GetDocumentationCommentId()?[2..] ?? type.ToDisplayString();
        var name = inherited.IsGenericMethod ? $"{inherited.Name}``{inherited.Arity}" : inherited.Name;

        return $"cs:{type.ContainingAssembly.Name}:M:{typePath}.{name}{parameters}";
    }

    private static string DescribeParameterType(IParameterSymbol parameter)
    {
        var typeId = DocumentationCommentId.CreateReferenceId(parameter.Type);
        var typePath = typeId.StartsWith("T:", StringComparison.Ordinal) ? typeId[2..] : typeId;

        return parameter.RefKind == RefKind.None ? typePath : $"{typePath}@";
    }

    private static IMethodSymbol? FindInterfaceImplementation(INamedTypeSymbol type, IMethodSymbol member, string memberId)
    {
        var interfaceKey = ConcreteTypes.CreateTypeKey(member.ContainingType);
        var contract = type.AllInterfaces.FirstOrDefault(candidate => ConcreteTypes.CreateTypeKey(candidate) == interfaceKey);
        var declared = contract?.GetMembers(member.Name).OfType<IMethodSymbol>().FirstOrDefault(candidate => SymbolIds.CreateId(candidate) == memberId);

        return declared is null ? null : type.FindImplementationForInterfaceMember(declared) as IMethodSymbol;
    }

    private static IMethodSymbol? FindClassMember(INamedTypeSymbol type, string name, string memberId)
    {
        for (var current = type; current is not null; current = current.BaseType)
        {
            var match = current.GetMembers(name).OfType<IMethodSymbol>().FirstOrDefault(candidate => SymbolIds.CreateId(candidate) == memberId || Overrides(candidate, memberId));

            if (match is not null)
            {
                return match;
            }
        }

        return null;
    }

    private static bool Overrides(IMethodSymbol method, string memberId)
    {
        for (var overridden = method.OverriddenMethod; overridden is not null; overridden = overridden.OverriddenMethod)
        {
            if (SymbolIds.CreateId(overridden) == memberId)
            {
                return true;
            }
        }

        return false;
    }
}
