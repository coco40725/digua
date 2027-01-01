namespace Digua.Extractor.CSharp.Tests.Specs.DependencyMap;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "相依地圖")]
[Trait("Rule", "C# 的 `extension` 區塊算在包住它的類別裡，不會多出一個型別")]
public sealed class ExtensionTypes(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "計價擴充的 `extension` 區塊沒有自己列成型別")]
    public void ExtensionBlock_IsNotADeclarationOfItsOwn()
    {
        var extensionIds = snapshot.Root.GetProperty("type_declarations").EnumerateArray()
            .Select(declaration => declaration.GetProperty("id").GetString()!)
            .Where(id => id.Contains("PriceRuleExtensions.", StringComparison.Ordinal))
            .ToList();

        Assert.Empty(extensionIds);
    }

    [Fact(DisplayName = "區塊裡的方法，名稱寫出外層類別和它擴充的是誰")]
    public void ExtensionMember_IsNamedAfterItsStaticClassAndReceiver()
    {
        var symbol = snapshot.Symbols.Single(symbol => symbol.GetProperty("id").GetString()!.Contains(".ComputeTwice(", StringComparison.Ordinal));

        Assert.Equal("PriceRuleExtensions.extension(PriceRule).ComputeTwice", symbol.GetProperty("name").GetString());
    }

    [Fact(DisplayName = "同一個類別裡的一般方法，名稱照舊")]
    public void OrdinaryMember_KeepsItsTypeName()
    {
        Assert.NotNull(snapshot.FindSymbol("PriceRuleExtensions.ComputeOnce"));
    }
}
