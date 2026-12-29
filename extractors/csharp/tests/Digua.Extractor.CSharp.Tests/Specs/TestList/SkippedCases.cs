namespace Digua.Extractor.CSharp.Tests.Specs.TestList;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "測試清單")]
[Trait("Rule", "跳過不跑的 C# 測試照樣列出來，寫出跳過的原因")]
public sealed class SkippedCases(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "`Close` 寫著等新版頁面而跳過：列出這個原因；會跑的測試沒有這一欄")]
    public void SkippedTest_KeepsItsReason()
    {
        Assert.Equal("等新版頁面", ListedTests.Find(snapshot, "Close").GetProperty("skipped").GetString());
        Assert.False(ListedTests.Find(snapshot, "打開庫存頁").TryGetProperty("skipped", out _));
    }
}
