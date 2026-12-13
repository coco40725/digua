using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Microsoft.CodeAnalysis.Operations;

namespace Digua.Extractor.CSharp.Collectors;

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
        new("StackExchange.Redis", "ISubscriber", ExternalCallKind.Cache, "Redis", null, "channel"),
        new("Microsoft.Extensions.Caching.Distributed", "IDistributedCache", ExternalCallKind.Cache, "DistributedCache", null, "key"),
        new("Confluent.Kafka", "IProducer", ExternalCallKind.Queue, "Kafka", "topic", "topic"),
        new("Elastic.Clients.Elasticsearch", "ElasticsearchClient", ExternalCallKind.Search, "Elasticsearch", null, null),
        new("Elastic.Clients.Elasticsearch", "NamespacedClientProxy", ExternalCallKind.Search, "Elasticsearch", null, null),
        new("Elastic.Transport", "ITransport", ExternalCallKind.Search, "Elasticsearch", null, null),
        new("Nest", "IElasticClient", ExternalCallKind.Search, "Elasticsearch", null, null),
        new("Nest", "ElasticClient", ExternalCallKind.Search, "Elasticsearch", null, null),
        new("Nest", "NamespacedClientProxy", ExternalCallKind.Search, "Elasticsearch", null, null),
        new("OpenSearch.Client", "IOpenSearchClient", ExternalCallKind.Search, "OpenSearch", null, null),
        new("OpenSearch.Client", "OpenSearchClient", ExternalCallKind.Search, "OpenSearch", null, null),
        new("OpenSearch.Client", "NamespacedClientProxy", ExternalCallKind.Search, "OpenSearch", null, null),
    ];

    public static IReadOnlySet<string> SearchNamespaces { get; } = KnownSdks.Where(sdk => sdk.Kind == ExternalCallKind.Search).Select(sdk => sdk.Namespace).ToHashSet(StringComparer.Ordinal);

    public static IReadOnlyList<ExternalTarget> FindTargets(InvocationExpressionSyntax invocation, IMethodSymbol method, ITypeSymbol? receiverType, SourceContext context)
    {
        var sdk = FindSdk(receiverType);

        if (sdk is null || method.ContainingNamespace?.ToDisplayString() == "System")
        {
            return [];
        }

        var operation = context.Model.GetOperation(invocation) as IInvocationOperation;
        var qualifiers = sdk.Kind == ExternalCallKind.Search
            ? SearchIndexNames.ReadQualifiers(operation, sdk.Namespace, context)
            : [ReadParameterQualifiers(operation, sdk, context.Model)];
        var valueSuffix = sdk.Kind == ExternalCallKind.Cache
            ? CacheValueTypes.FindValueTypeSuffix(invocation, operation, context.Model)
            : null;

        return qualifiers.Select(qualifier => CreateTarget(sdk, method, qualifier, valueSuffix)).ToList();
    }

    private static ExternalTarget CreateTarget(ExternalSdk sdk, IMethodSymbol method, ExternalQualifiers qualifiers, string? valueSuffix)
    {
        var service = qualifiers.Service is null ? sdk.Service : $"{sdk.Service} {qualifiers.Service}";
        var baseTarget = qualifiers.Target is null ? method.Name : $"{method.Name} {qualifiers.Target}";
        var target = valueSuffix is null ? baseTarget : $"{baseTarget}{valueSuffix}";

        return new ExternalTarget(service, sdk.Kind, target, qualifiers.IsServiceGuessed);
    }

    private static ExternalQualifiers ReadParameterQualifiers(IInvocationOperation? operation, ExternalSdk sdk, SemanticModel model)
    {
        var serviceQualifier = ReadArgument(operation, sdk.ServiceParameter, model);
        var targetQualifier = ReadArgument(operation, sdk.TargetParameter, model);

        return new ExternalQualifiers(serviceQualifier, targetQualifier, sdk.ServiceParameter is not null && serviceQualifier is null);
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
