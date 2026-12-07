using Digua.Extractor.CSharp.Model;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Digua.Extractor.CSharp.Graph;

/// <summary>找出呼叫外部系統的地方：HttpClient、gRPC client、表上認得的 SDK。</summary>
public static class ExternalCallCollector
{
    public static void CollectInvocation(string ownerId, InvocationExpressionSyntax invocation, IMethodSymbol method, SourceContext context)
    {
        var receiverType = FindReceiverType(invocation, method, context.Model);
        var callerType = FindCallerType(invocation, context.Model);
        var target = HttpClientCalls.FindTarget(invocation, method, receiverType, callerType, context)
            ?? GrpcClientCalls.FindTarget(method)
            ?? ExternalSdkCalls.FindTarget(invocation, method, receiverType, context.Model);

        if (target is null)
        {
            return;
        }

        var line = context.LocateLine(invocation);
        var location = new SourceLocation(context.RelativePath, line, line);

        context.Buffer.AddExternalCall(new ExternalCallEntry(ownerId, target.Service, target.Kind, target.Target, target.Heuristic, location));
    }

    private static ITypeSymbol? FindReceiverType(InvocationExpressionSyntax invocation, IMethodSymbol method, SemanticModel model)
    {
        var receiver = invocation.Expression switch
        {
            MemberAccessExpressionSyntax memberAccess => memberAccess.Expression,
            MemberBindingExpressionSyntax => invocation.Ancestors().OfType<ConditionalAccessExpressionSyntax>().FirstOrDefault()?.Expression,
            _ => null,
        };

        return receiver is null ? method.ReceiverType : model.GetTypeInfo(receiver).Type ?? method.ReceiverType;
    }

    private static INamedTypeSymbol? FindCallerType(InvocationExpressionSyntax invocation, SemanticModel model)
    {
        var typeDeclaration = invocation.Ancestors().OfType<TypeDeclarationSyntax>().FirstOrDefault();

        return typeDeclaration is null ? null : model.GetDeclaredSymbol(typeDeclaration) as INamedTypeSymbol;
    }
}
