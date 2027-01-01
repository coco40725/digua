namespace Digua.Extractor.CSharp.Tests.Specs.ApiEntrypoints;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "找出 API 入口")]
[Trait("Rule", "路由寫 `[controller]`、`[action]` 時，換成實際的名稱")]
public sealed class RouteTokens(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "`api/[controller]/[action]` 換成 `/api/Refund/Approve`")]
    public void ControllerAndActionTokens_BecomeTheirNames()
    {
        var entrypoint = snapshot.FindSymbol("RefundController.ApproveAsync")!.Value.GetProperty("entrypoint");

        Assert.Equal("POST /api/Refund/Approve", entrypoint.GetProperty("route").GetString());
    }
}
