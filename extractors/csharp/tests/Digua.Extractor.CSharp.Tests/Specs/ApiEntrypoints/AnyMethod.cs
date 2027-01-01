namespace Digua.Extractor.CSharp.Tests.Specs.ApiEntrypoints;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "找出 API 入口")]
[Trait("Rule", "Controller 的方法沒標 HTTP 方法時，寫成 `ANY`")]
public sealed class AnyMethod(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "查退款狀態沒標 GET 或 POST，列成 `ANY /api/Refund/Status`")]
    public void ActionWithoutAVerb_AcceptsAnyMethod()
    {
        var entrypoint = snapshot.FindSymbol("RefundController.Status")!.Value.GetProperty("entrypoint");

        Assert.Equal("ANY /api/Refund/Status", entrypoint.GetProperty("route").GetString());
    }
}
