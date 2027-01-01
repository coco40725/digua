using System.Text.Json;

namespace Digua.Extractor.CSharp.Tests.Specs.DependencyMap;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "相依地圖")]
[Trait("Rule", "每個 C# 型別都知道宣告在哪個檔案、哪一行")]
public sealed class DeclarationPlaces(ExtractedSnapshot snapshot)
{
    private const string ExtensionsPath = "Shop/Pricing/Extensions/PriceRuleExtensions.cs";

    [Theory(DisplayName = "類別、record、介面、enum、delegate 各一個，都指到正確的行")]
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

    private JsonElement? FindDeclaration(string id)
    {
        var matches = snapshot.Root.GetProperty("type_declarations").EnumerateArray()
            .Where(declaration => declaration.GetProperty("id").GetString() == id)
            .ToList();

        return matches.Count == 0 ? null : matches[0];
    }
}
