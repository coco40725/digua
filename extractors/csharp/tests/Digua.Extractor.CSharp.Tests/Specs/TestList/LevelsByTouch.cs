namespace Digua.Extractor.CSharp.Tests.Specs.TestList;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "測試清單")]
[Trait("Rule", "測試是單元、整合還是 e2e，看它實際會碰到什麼，不看名稱和資料夾")]
public sealed class LevelsByTouch(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "庫存來源用寫死的假資料，或用 Mock 換掉：都是單元；就算同一個測試裡另外建了真的來源，沒用到也一樣")]
    public void ReplacedSource_IsUnit()
    {
        Assert.Equal("unit", FindLevel("CountAll_WithFixedSource"));
        Assert.Equal("unit", FindLevel("CountAll_WithMockedSource"));
        Assert.Equal("unit", FindLevel("CountAll_WithMockWhileTheRealOneExists"));
    }

    [Fact(DisplayName = "測試自己建立會連線的庫存來源：整合")]
    public void RealSource_IsIntegration()
    {
        Assert.Equal("integration", FindLevel("CountAll_WithRemoteSource"));
    }

    [Fact(DisplayName = "沒給庫存來源，用的是正式程式裡預設的那個：不確定會不會連線，寫未知")]
    public void DefaultSource_IsUnknown()
    {
        Assert.Equal("unknown", FindLevel("CountAll_WithDefaultSource"));
    }

    [Fact(DisplayName = "位址傳 null 就不會走到連線那一段，是單元；給了位址就是整合")]
    public void NullAddress_SkipsTheConnection()
    {
        Assert.Equal("unit", FindLevel("Warm_WithoutAddress"));
        Assert.Equal("integration", FindLevel("Warm_WithAddress"));
    }

    [Fact(DisplayName = "用真的 `HttpClient` 送請求是整合；回應換成寫死的就是單元，寫死的回應由別的方法建立也一樣")]
    public void CannedReply_IsUnit()
    {
        Assert.Equal("integration", FindLevel("Get_WithRealClient"));
        Assert.Equal("unit", FindLevel("Get_WithCannedReply"));
        Assert.Equal("unit", FindLevel("Load_WithReplyFromAnotherMethod"));
    }

    [Fact(DisplayName = "測試本身是空的，但共用的準備程式會連到伺服器：整合")]
    public void SharedFixture_Counts()
    {
        Assert.Equal("integration", FindLevel("Server_IsReady"));
    }

    [Fact(DisplayName = "測試操作瀏覽器打開庫存頁：e2e")]
    public void BrowserTest_IsE2e()
    {
        Assert.Equal("e2e", FindLevel("打開庫存頁"));
    }

    private string? FindLevel(string name) => ListedTests.Find(snapshot, name).GetProperty("level").GetString();
}
