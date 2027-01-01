namespace Digua.Extractor.CSharp.Tests.Specs.ApiEntrypoints;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "找出 API 入口")]
[Trait("Rule", "Controller 的公開方法會列成 API，路徑由類別和方法上的路由接起來")]
public sealed class ControllerActions(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "類別寫 `orders`、方法寫 `{id}`，列成 `PUT /orders/{id}`")]
    public void ControllerAction_CombinesClassAndMethodRoutes()
    {
        var entrypoint = snapshot.FindSymbol("OrderController.UpdateAsync")!.Value.GetProperty("entrypoint");

        Assert.Equal("http", entrypoint.GetProperty("kind").GetString());
        Assert.Equal("PUT /orders/{id}", entrypoint.GetProperty("route").GetString());
    }
}
