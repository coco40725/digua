using System.Security.Cryptography;
using System.Text;
using Microsoft.CodeAnalysis;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>只看 token 的內容雜湊：空白、註解、resolver lambda 都不算在內。</summary>
public static class BodyHasher
{
    public static string ComputeHash(SyntaxNode node) => ComputeHash([node]);

    public static string ComputeHash(IEnumerable<SyntaxNode> nodes)
    {
        var tokens = nodes
            .SelectMany(node => node.DescendantTokens(child => child == node || !(ResolverLambdas.IsResolverLambda(child) || MinimalApiRoutes.IsEndpointHandler(child))))
            .Select(token => token.Text);
        var tokenText = string.Join(" ", tokens);
        var digest = SHA256.HashData(Encoding.UTF8.GetBytes(tokenText));

        return "sha256:" + Convert.ToHexString(digest).ToLowerInvariant();
    }
}
