using System.Text.Json;

namespace Digua.Extractor.CSharp.Tests;

[Collection(ExtractedSnapshotCollection.Name)]
public sealed class TypeDeclarationTests(ExtractedSnapshot snapshot)
{
    private const string ExtensionsPath = "Shop/Pricing/Extensions/PriceRuleExtensions.cs";

    [Theory]
    [InlineData("T:Shop.Pricing.PriceRuleExtensions", "class", 3)]
    [InlineData("T:Shop.Pricing.PriceQuote", "record", 13)]
    [InlineData("T:Shop.Pricing.IPriceSource", "interface", 15)]
    [InlineData("T:Shop.Pricing.PriceTier", "enum", 20)]
    [InlineData("T:Shop.Pricing.PriceAdjuster", "delegate", 26)]
    public void EveryTypeDeclaration_HasItsKindFileAndLine(string documentationId, string kind, int startLine)
    {
        var declaration = FindDeclaration($"cs:Shop:{documentationId}");

        Assert.NotNull(declaration);
        Assert.Equal(kind, declaration.Value.GetProperty("kind").GetString());
        Assert.Equal(ExtensionsPath, declaration.Value.GetProperty("location").GetProperty("path").GetString());
        Assert.Equal(startLine, declaration.Value.GetProperty("location").GetProperty("start_line").GetInt32());
    }

    [Fact]
    public void ExtensionBlock_IsNotADeclarationOfItsOwn()
    {
        var extensionIds = snapshot.Root.GetProperty("type_declarations").EnumerateArray()
            .Select(declaration => declaration.GetProperty("id").GetString()!)
            .Where(id => id.Contains("PriceRuleExtensions.", StringComparison.Ordinal))
            .ToList();

        Assert.Empty(extensionIds);
    }

    [Fact]
    public void ExtensionMember_IsNamedAfterItsStaticClassAndReceiver()
    {
        var symbol = snapshot.Symbols.Single(symbol => symbol.GetProperty("id").GetString()!.Contains(".ComputeTwice(", StringComparison.Ordinal));

        Assert.Equal("PriceRuleExtensions.extension(PriceRule).ComputeTwice", symbol.GetProperty("name").GetString());
    }

    [Fact]
    public void OrdinaryMember_KeepsItsTypeName()
    {
        Assert.NotNull(snapshot.FindSymbol("PriceRuleExtensions.ComputeOnce"));
    }

    private JsonElement? FindDeclaration(string id)
    {
        var matches = snapshot.Root.GetProperty("type_declarations").EnumerateArray()
            .Where(declaration => declaration.GetProperty("id").GetString() == id)
            .ToList();

        return matches.Count == 0 ? null : matches[0];
    }
}
