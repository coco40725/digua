namespace Digua.Extractor.CSharp.Tests.Specs.ApiEntrypoints;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "找出 API 入口")]
[Trait("Rule", "Controller 裡標 `[NonAction]` 的公開方法不列成 API")]
public sealed class NonActions(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "退款的重算方法標了 `[NonAction]`，方法還在，但不是 API")]
    public void PublicMethodMarkedNonAction_IsNotAnEntrypoint()
    {
        var recalculation = snapshot.FindSymbol("RefundController.RecalculateAsync")!.Value;

        Assert.False(recalculation.TryGetProperty("entrypoint", out _));
    }
}
