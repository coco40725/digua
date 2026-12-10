using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Microsoft.CodeAnalysis.Operations;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>HttpClient 送出的請求：服務名依序取網址的 host、BaseAddress 的 host、具名 client 的名字、呼叫端的型別名。</summary>
public static class HttpClientCalls
{
    private const string SendVerb = "SEND";
    private const string ClientFactoryMethod = "CreateClient";

    private static readonly Dictionary<string, string> VerbsByMethod = new(StringComparer.Ordinal)
    {
        ["GetAsync"] = "GET",
        ["GetStringAsync"] = "GET",
        ["GetByteArrayAsync"] = "GET",
        ["GetStreamAsync"] = "GET",
        ["GetFromJsonAsync"] = "GET",
        ["GetFromJsonAsAsyncEnumerable"] = "GET",
        ["PostAsync"] = "POST",
        ["PostAsJsonAsync"] = "POST",
        ["PutAsync"] = "PUT",
        ["PutAsJsonAsync"] = "PUT",
        ["PatchAsync"] = "PATCH",
        ["PatchAsJsonAsync"] = "PATCH",
        ["DeleteAsync"] = "DELETE",
        ["DeleteFromJsonAsync"] = "DELETE",
        ["SendAsync"] = SendVerb,
        ["Send"] = SendVerb,
    };

    public static ExternalTarget? FindTarget(InvocationExpressionSyntax invocation, IMethodSymbol method, ITypeSymbol? receiverType, INamedTypeSymbol? callerType, SourceContext context)
    {
        var definition = method.ReducedFrom ?? method;

        if (!VerbsByMethod.TryGetValue(definition.Name, out var verb) || !HttpBaseAddresses.IsHttpClient(receiverType))
        {
            return null;
        }

        var operation = context.Model.GetOperation(invocation) as IInvocationOperation;
        var (requestVerb, url) = ReadRequest(operation, verb, context.Model);
        var clientName = FindClientName(invocation, context.Model);
        var clientKey = clientName ?? callerType?.ToDisplayString();
        var baseAddress = clientKey is null ? null : context.HttpBaseAddresses.FindBaseAddress(clientKey);
        var absoluteUrl = CombineUrl(baseAddress, url);
        var host = FindHost(absoluteUrl ?? baseAddress);
        var target = absoluteUrl is null ? requestVerb : $"{requestVerb} {absoluteUrl}";

        return host is null
            ? new ExternalTarget(clientName ?? callerType?.Name ?? "HTTP", ExternalCallKind.Http, target, true)
            : new ExternalTarget(host, ExternalCallKind.Http, target, false);
    }

    private static (string Verb, string? Url) ReadRequest(IInvocationOperation? operation, string verb, SemanticModel model)
    {
        var uriArgument = FindArgument(operation?.Arguments, "requestUri");

        if (verb != SendVerb)
        {
            return (verb, uriArgument is null ? null : HttpBaseAddresses.ReadAddress(uriArgument, model));
        }

        var requestCreation = FindArgument(operation?.Arguments, "request") is { } request ? model.GetOperation(request) as IObjectCreationOperation : null;

        return requestCreation is null ? (verb, null) : ReadRequestMessage(requestCreation, model);
    }

    private static (string Verb, string? Url) ReadRequestMessage(IObjectCreationOperation requestCreation, SemanticModel model)
    {
        var methodArgument = FindArgument(requestCreation.Arguments, "method");
        var uriArgument = FindArgument(requestCreation.Arguments, "requestUri");
        var methodName = methodArgument is MemberAccessExpressionSyntax memberAccess ? memberAccess.Name.Identifier.ValueText.ToUpperInvariant() : SendVerb;

        return (methodName, uriArgument is null ? null : HttpBaseAddresses.ReadAddress(uriArgument, model));
    }

    private static ExpressionSyntax? FindArgument(IEnumerable<IArgumentOperation>? arguments, string parameterName)
    {
        var argument = arguments?.FirstOrDefault(candidate => candidate.Parameter?.Name == parameterName && !candidate.IsImplicit);

        return argument?.Value.Syntax as ExpressionSyntax;
    }

    private static string? FindClientName(InvocationExpressionSyntax invocation, SemanticModel model)
    {
        var receiver = (invocation.Expression as MemberAccessExpressionSyntax)?.Expression;

        if (receiver is not InvocationExpressionSyntax factoryCall || ResolverLambdas.ReadInvokedName(factoryCall) != ClientFactoryMethod)
        {
            return null;
        }

        var nameArgument = factoryCall.ArgumentList.Arguments.FirstOrDefault()?.Expression;

        return nameArgument is null ? null : model.GetConstantValue(nameArgument).Value as string;
    }

    private static string? CombineUrl(string? baseAddress, string? url)
    {
        if (baseAddress is null || url is null || FindHost(url) is not null)
        {
            return url;
        }

        return $"{baseAddress.TrimEnd('/')}/{url.TrimStart('/')}";
    }

    private static string? FindHost(string? url)
    {
        if (url is null || !Uri.TryCreate(url, UriKind.Absolute, out var uri) || !uri.Scheme.StartsWith("http", StringComparison.Ordinal))
        {
            return null;
        }

        return uri.Host;
    }
}
