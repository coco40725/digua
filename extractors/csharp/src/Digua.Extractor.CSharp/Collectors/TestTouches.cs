using Microsoft.CodeAnalysis;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>判斷一次呼叫或建立物件有沒有碰到瀏覽器、資料庫、網路或跑起來的後端；看型別，不看名稱像不像。</summary>
public static class TestTouches
{
    private const string HttpClientType = "System.Net.Http.HttpClient";
    private const string HttpHandlerType = "System.Net.Http.HttpMessageHandler";
    private const string DelegatingHandlerType = "System.Net.Http.DelegatingHandler";
    private const string DbConnectionType = "System.Data.Common.DbConnection";

    private static readonly string[] BrowserNamespaces = ["Microsoft.Playwright", "OpenQA.Selenium", "PuppeteerSharp"];
    private static readonly string[] ContainerNamespaces = ["DotNet.Testcontainers", "Testcontainers"];
    private static readonly string[] HarmlessNamespaces = ["System", "Microsoft", "Moq", "NSubstitute", "FakeItEasy", "Castle", "Xunit", "NUnit", "FluentAssertions", "Shouldly"];
    private static readonly string[] ConnectingSuffixes = ["Client", "Connection", "Driver", "Channel"];

    private static readonly HashSet<string> ConnectingTypes = new(StringComparer.Ordinal)
    {
        DbConnectionType,
        "System.Net.WebClient",
        "System.Net.Sockets.Socket",
        "System.Net.Sockets.TcpClient",
        "System.Net.Sockets.UdpClient",
        "System.Net.Sockets.TcpListener",
        "System.Net.HttpListener",
        "System.Net.Mail.SmtpClient",
        "System.Net.WebSockets.ClientWebSocket",
        "Microsoft.AspNetCore.Mvc.Testing.WebApplicationFactory",
        "Microsoft.AspNetCore.TestHost.TestServer",
        "MongoDB.Driver.MongoClient",
        "Google.Apis.Services.BaseClientService",
        "MailKit.MailService",
        "Renci.SshNet.BaseClient",
        "FluentFTP.FtpClient",
        "FluentFTP.AsyncFtpClient",
        "NATS.Client.Core.NatsConnection",
    };

    private static readonly HashSet<string> ConnectingCalls = new(StringComparer.Ordinal)
    {
        "Microsoft.AspNetCore.TestHost.WebHostBuilderExtensions.UseTestServer",
        "Microsoft.AspNetCore.TestHost.WebHostBuilderExtensions.GetTestServer",
        "StackExchange.Redis.ConnectionMultiplexer.Connect",
        "StackExchange.Redis.ConnectionMultiplexer.ConnectAsync",
        "System.Net.WebRequest.Create",
        "System.Net.WebRequest.CreateHttp",
        "Grpc.Net.Client.GrpcChannel.ForAddress",
        "NATS.Client.ConnectionFactory.CreateConnection",
        "RabbitMQ.Client.ConnectionFactory.CreateConnection",
        "RabbitMQ.Client.ConnectionFactory.CreateConnectionAsync",
        "Aspire.Hosting.Testing.DistributedApplicationTestingBuilder.CreateAsync",
    };

    private static readonly HashSet<string> RealHandlers = new(StringComparer.Ordinal) { "System.Net.Http.HttpClientHandler", "System.Net.Http.SocketsHttpHandler" };

    public static TestTouch? FindCreation(IMethodSymbol constructor)
    {
        var type = constructor.ContainingType;

        if (IsInside(type, BrowserNamespaces))
        {
            return new TestTouch(TestTouchKind.Browser, type.Name);
        }

        if (IsInside(type, ContainerNamespaces) || ListExternalTypes(type).Any(ConnectingTypes.Contains))
        {
            return new TestTouch(TestTouchKind.Connection, type.Name);
        }

        if (ListExternalTypes(type).Any(RealHandlers.Contains) || (GetFullName(type) == HttpClientType && constructor.Parameters.IsEmpty))
        {
            return new TestTouch(TestTouchKind.HttpClient, type.Name);
        }

        if (!type.DeclaringSyntaxReferences.IsEmpty && ListExternalTypes(type).Contains(HttpHandlerType) && !ListExternalTypes(type).Contains(DelegatingHandlerType))
        {
            return new TestTouch(TestTouchKind.HttpFake, type.Name);
        }

        return IsUnrecognized(type) ? new TestTouch(TestTouchKind.Unrecognized, type.Name) : null;
    }

    public static TestTouch? FindCall(IMethodSymbol method)
    {
        var type = method.ContainingType;

        if (type is null)
        {
            return null;
        }

        if (IsInside(type, BrowserNamespaces))
        {
            return new TestTouch(TestTouchKind.Browser, type.Name);
        }

        if (ConnectingCalls.Contains($"{GetFullName(type)}.{method.Name}"))
        {
            return new TestTouch(TestTouchKind.Connection, $"{type.Name}.{method.Name}");
        }

        return FindHttpCall(method, type);
    }

    private static TestTouch? FindHttpCall(IMethodSymbol method, INamedTypeSymbol type)
    {
        if (method.Name == "AddHttpClient" && type.ContainingNamespace.ToDisplayString() == "Microsoft.Extensions.DependencyInjection")
        {
            return new TestTouch(TestTouchKind.HttpClient, method.Name);
        }

        var isHttpClient = GetFullName(type) is HttpClientType or "System.Net.Http.HttpMessageInvoker" or "System.Net.Http.Json.HttpClientJsonExtensions";

        return isHttpClient && method.Name.EndsWith("Async", StringComparison.Ordinal) ? new TestTouch(TestTouchKind.HttpSend, $"HttpClient.{method.Name}") : null;
    }

    private static bool IsUnrecognized(INamedTypeSymbol type)
    {
        var isPackageType = type.DeclaringSyntaxReferences.IsEmpty && type.Locations.All(location => location.IsInMetadata);

        return isPackageType && !IsInside(type, HarmlessNamespaces) && ConnectingSuffixes.Any(suffix => type.Name.EndsWith(suffix, StringComparison.Ordinal));
    }

    private static IEnumerable<string> ListExternalTypes(INamedTypeSymbol type)
    {
        for (var current = type; current is not null; current = current.BaseType)
        {
            yield return GetFullName(current);
        }
    }

    private static string GetFullName(INamedTypeSymbol type) => $"{type.ContainingNamespace?.ToDisplayString()}.{type.Name}";

    private static bool IsInside(INamedTypeSymbol type, string[] namespaces)
    {
        var typeNamespace = type.ContainingNamespace?.ToDisplayString() ?? string.Empty;

        return namespaces.Any(root => typeNamespace == root || typeNamespace.StartsWith($"{root}.", StringComparison.Ordinal));
    }
}
