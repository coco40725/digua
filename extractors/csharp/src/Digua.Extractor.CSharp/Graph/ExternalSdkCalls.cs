using Digua.Extractor.CSharp.Model;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Microsoft.CodeAnalysis.Operations;

namespace Digua.Extractor.CSharp.Graph;

/// <summary>認得的 SDK client：看呼叫對象的型別（含基底與介面）是不是表上的型別。</summary>
public static class ExternalSdkCalls
{
    private static readonly ExternalSdk[] KnownSdks =
    [
        new("Google.Cloud.Storage.V1", "StorageClient", ExternalCallKind.Storage, "GCS", "bucket", "objectName"),
        new("Azure.Storage.Blobs", "BlobContainerClient", ExternalCallKind.Storage, "Azure Blob", null, "blobName"),
        new("Azure.Storage.Blobs", "BlobClient", ExternalCallKind.Storage, "Azure Blob", null, null),
        new("StackExchange.Redis", "IDatabase", ExternalCallKind.Cache, "Redis", null, "key"),
        new("StackExchange.Redis", "IDatabaseAsync", ExternalCallKind.Cache, "Redis", null, "key"),
        new("Confluent.Kafka", "IProducer", ExternalCallKind.Queue, "Kafka", "topic", "topic"),
    ];

    public static ExternalTarget? FindTarget(InvocationExpressionSyntax invocation, IMethodSymbol method, ITypeSymbol? receiverType, SemanticModel model)
    {
        var sdk = FindSdk(receiverType);

        if (sdk is null || method.ContainingNamespace?.ToDisplayString() == "System")
        {
            return null;
        }

        var operation = model.GetOperation(invocation) as IInvocationOperation;
        var serviceQualifier = ReadArgument(operation, sdk.ServiceParameter, model);
        var targetQualifier = ReadArgument(operation, sdk.TargetParameter, model);
        var service = serviceQualifier is null ? sdk.Service : $"{sdk.Service} {serviceQualifier}";
        var target = targetQualifier is null ? method.Name : $"{method.Name} {targetQualifier}";
        var isServiceGuessed = sdk.ServiceParameter is not null && serviceQualifier is null;

        return new ExternalTarget(service, sdk.Kind, target, isServiceGuessed);
    }

    private static ExternalSdk? FindSdk(ITypeSymbol? receiverType)
    {
        if (receiverType is null)
        {
            return null;
        }

        var lineage = ListLineage(receiverType).ToList();

        return KnownSdks.FirstOrDefault(sdk => lineage.Any(type => IsSdkType(type, sdk)));
    }

    private static IEnumerable<ITypeSymbol> ListLineage(ITypeSymbol type)
    {
        for (var current = type; current is not null; current = current.BaseType)
        {
            yield return current;
        }

        foreach (var implemented in type.AllInterfaces)
        {
            yield return implemented;
        }
    }

    private static bool IsSdkType(ITypeSymbol type, ExternalSdk sdk)
    {
        return type.Name == sdk.TypeName && type.ContainingNamespace?.ToDisplayString() == sdk.Namespace;
    }

    private static string? ReadArgument(IInvocationOperation? operation, string? parameterName, SemanticModel model)
    {
        var argument = parameterName is null ? null : operation?.Arguments.FirstOrDefault(candidate => candidate.Parameter?.Name == parameterName && !candidate.IsImplicit);

        return argument?.Value.Syntax is ExpressionSyntax expression ? ArgumentText.RenderText(expression, model) : null;
    }
}
