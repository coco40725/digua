namespace Digua.Extractor.CSharp.Tests;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Kind", "格式契約")]
public sealed class HotChocolateTests(ExtractedSnapshot snapshot)
{
    [Fact]
    public void HotChocolateField_IsAResolverSymbol()
    {
        Assert.Equal("resolver", snapshot.FindSymbol("CatalogQuery.GetOrderAsync")!.Value.GetProperty("kind").GetString());
    }
}
