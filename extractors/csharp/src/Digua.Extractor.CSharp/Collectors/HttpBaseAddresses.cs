using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>HttpClient 的 BaseAddress：AddHttpClient 註冊時設的記在 client 型別或名字上，型別裡自己設的記在那個型別上。</summary>
public sealed class HttpBaseAddresses
{
    private const string HttpClientType = "System.Net.Http.HttpClient";
    private const string BaseAddressProperty = "BaseAddress";
    private const string RegistrationMethod = "AddHttpClient";

    private readonly Dictionary<string, string> baseAddressesByClient = new(StringComparer.Ordinal);

    public static HttpBaseAddresses Collect(IEnumerable<Compilation> compilations)
    {
        var baseAddresses = new HttpBaseAddresses();

        foreach (var compilation in compilations)
        {
            baseAddresses.CollectCompilation(compilation);
        }

        return baseAddresses;
    }

    public static bool IsHttpClient(ITypeSymbol? type)
    {
        for (var current = type; current is not null; current = current.BaseType)
        {
            if (current.ToDisplayString() == HttpClientType)
            {
                return true;
            }
        }

        return false;
    }

    public static string? ReadAddress(ExpressionSyntax expression, SemanticModel model)
    {
        if (expression is BaseObjectCreationExpressionSyntax { ArgumentList.Arguments.Count: >= 1 } creation && model.GetTypeInfo(creation).Type?.Name == "Uri")
        {
            return ArgumentText.RenderText(creation.ArgumentList.Arguments[0].Expression, model);
        }

        return ArgumentText.RenderText(expression, model);
    }

    public string? FindBaseAddress(string clientKey) => baseAddressesByClient.GetValueOrDefault(clientKey);

    private void CollectCompilation(Compilation compilation)
    {
        foreach (var tree in compilation.SyntaxTrees)
        {
            var model = compilation.GetSemanticModel(tree);
            var assignments = tree.GetRoot().DescendantNodes().OfType<AssignmentExpressionSyntax>().Where(assignment => IsBaseAddressAssignment(assignment, model));

            foreach (var assignment in assignments)
            {
                AddAssignment(assignment, model);
            }
        }
    }

    private void AddAssignment(AssignmentExpressionSyntax assignment, SemanticModel model)
    {
        var baseAddress = ReadAddress(assignment.Right, model);
        var clientKey = FindRegisteredClient(assignment, model) ?? FindContainingTypeKey(assignment, model);

        if (baseAddress is not null && clientKey is not null)
        {
            baseAddressesByClient.TryAdd(clientKey, baseAddress);
        }
    }

    private static bool IsBaseAddressAssignment(AssignmentExpressionSyntax assignment, SemanticModel model)
    {
        return SyntaxNames.ReadName(assignment.Left) == BaseAddressProperty && model.GetSymbolInfo(assignment.Left).Symbol is IPropertySymbol { Name: BaseAddressProperty } property && IsHttpClient(property.ContainingType);
    }

    private static string? FindRegisteredClient(AssignmentExpressionSyntax assignment, SemanticModel model)
    {
        var registration = assignment.Ancestors()
            .OfType<InvocationExpressionSyntax>()
            .FirstOrDefault(invocation => ResolverLambdas.ReadInvokedName(invocation) == RegistrationMethod);

        if (registration is null || model.GetSymbolInfo(registration).Symbol is not IMethodSymbol method)
        {
            return null;
        }

        var clientType = method.TypeArguments.LastOrDefault();
        var firstArgument = registration.ArgumentList.Arguments.FirstOrDefault()?.Expression;
        var clientName = firstArgument is null ? null : model.GetConstantValue(firstArgument).Value as string;

        return clientType is not null ? clientType.ToDisplayString() : clientName;
    }

    private static string? FindContainingTypeKey(AssignmentExpressionSyntax assignment, SemanticModel model)
    {
        var typeDeclaration = assignment.Ancestors().OfType<TypeDeclarationSyntax>().FirstOrDefault();

        return typeDeclaration is null ? null : model.GetDeclaredSymbol(typeDeclaration)?.ToDisplayString();
    }
}
