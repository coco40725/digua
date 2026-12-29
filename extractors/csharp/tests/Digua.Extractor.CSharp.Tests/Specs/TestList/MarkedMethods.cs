namespace Digua.Extractor.CSharp.Tests.Specs.TestList;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "測試清單")]
[Trait("Rule", "測試類別裡沒標成測試的方法，不會列出來")]
public sealed class MarkedMethods(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "`StockPageTests` 裡的 `Helper` 沒有 `[Fact]`：清單裡沒有它")]
    public void MethodWithoutATestMark_IsNotListed()
    {
        Assert.DoesNotContain(ListedTests.List(snapshot), entry => entry.GetProperty("id").GetString()!.Contains("Helper", StringComparison.Ordinal));
    }
}
