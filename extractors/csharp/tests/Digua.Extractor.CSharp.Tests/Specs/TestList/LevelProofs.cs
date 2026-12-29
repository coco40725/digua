namespace Digua.Extractor.CSharp.Tests.Specs.TestList;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "測試清單")]
[Trait("Rule", "可能會連線的測試，寫出它怎麼走到連線的地方")]
public sealed class LevelProofs(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "用預設庫存來源的測試，從測試一路列到 `RemoteStockSource.Count`，最後碰到 `TcpClient`")]
    public void Proof_ListsTheWayToTheConnection()
    {
        var proof = ListedTests.Find(snapshot, "CountAll_WithDefaultSource").GetProperty("proof");
        var steps = proof.GetProperty("steps").EnumerateArray().Select(step => step.GetString()).ToList();

        Assert.Equal("StockLevelTests.CountAll_WithDefaultSource", steps[0]);
        Assert.Equal("RemoteStockSource.Count", steps[^1]);
        Assert.Equal("TcpClient", proof.GetProperty("target").GetString());
    }

    [Fact(DisplayName = "用假資料的單元測試沒有這一段")]
    public void UnitTest_HasNoProof()
    {
        Assert.False(ListedTests.Find(snapshot, "CountAll_WithFixedSource").TryGetProperty("proof", out _));
    }
}
