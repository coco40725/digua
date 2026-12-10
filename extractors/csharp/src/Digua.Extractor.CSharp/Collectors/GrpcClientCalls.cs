using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>gRPC 產生的 client（繼承 Grpc.Core.ClientBase）上的呼叫，服務名是 client 型別名。</summary>
public static class GrpcClientCalls
{
    private const string ClientBaseNamespace = "Grpc.Core";
    private const string ClientBaseName = "ClientBase";

    public static ExternalTarget? FindTarget(IMethodSymbol method)
    {
        var clientType = method.ContainingType;

        if (clientType is null || IsClientBase(clientType) || !DerivesClientBase(clientType))
        {
            return null;
        }

        return new ExternalTarget(clientType.Name, ExternalCallKind.Grpc, method.Name, false);
    }

    private static bool DerivesClientBase(INamedTypeSymbol type)
    {
        for (var current = type.BaseType; current is not null; current = current.BaseType)
        {
            if (IsClientBase(current))
            {
                return true;
            }
        }

        return false;
    }

    private static bool IsClientBase(INamedTypeSymbol type)
    {
        return type.Name == ClientBaseName && type.ContainingNamespace?.ToDisplayString() == ClientBaseNamespace;
    }
}
