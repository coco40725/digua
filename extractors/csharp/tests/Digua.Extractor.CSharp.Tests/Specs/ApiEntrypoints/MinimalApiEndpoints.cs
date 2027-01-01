namespace Digua.Extractor.CSharp.Tests.Specs.ApiEntrypoints;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "找出 API 入口")]
[Trait("Rule", "Minimal API 的每個端點都會列成 API")]
public sealed class MinimalApiEndpoints(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "路徑寫在常數裡，列成 `GET /health`")]
    public void LambdaHandler_IsAnEntrypointWithTheConstantPath()
    {
        Assert.Equal("GET /health", ReadHttpRoute("OrderEndpoints.GET /health"));
    }

    [Fact(DisplayName = "端點放在 `/api/orders` 群組裡，路徑前面會補上群組的前綴，也接得到它呼叫的方法")]
    public void GroupPrefix_IsPutInFrontOfTheRoute()
    {
        Assert.Equal("POST /api/orders/{id}/recalculate", ReadHttpRoute("OrderEndpoints.POST /api/orders/{id}/recalculate"));
        Assert.True(snapshot.HasEdge("calls", "exact", "#endpoint(POST /api/orders/{id}/recalculate)", "OrderService.UpdateAsync(System.Int32)"));
    }

    [Fact(DisplayName = "端點直接指定一個方法時，那個方法列成 `GET /api/orders/{id}`")]
    public void MethodGroupHandler_MakesTheMethodAnEntrypoint()
    {
        Assert.Equal("GET /api/orders/{id}", ReadHttpRoute("OrderEndpoints.FindAsync"));
    }

    [Fact(DisplayName = "端點直接寫在 `Program.cs` 最上層，列成 `GET /ready`，也接得到它呼叫的方法")]
    public void EndpointLambdaInTopLevelStatements_IsAnHttpEntrypoint()
    {
        var entrypoint = snapshot.FindSymbol("Program.GET /ready")!.Value.GetProperty("entrypoint");

        Assert.Equal("GET /ready", entrypoint.GetProperty("route").GetString());
        Assert.True(snapshot.HasEdge("calls", "exact", "#endpoint(GET /ready)", "OrderService.UpdateAsync(System.Int32)"));
    }

    private string? ReadHttpRoute(string symbolName)
    {
        var entrypoint = snapshot.FindSymbol(symbolName)!.Value.GetProperty("entrypoint");

        Assert.Equal("http", entrypoint.GetProperty("kind").GetString());

        return entrypoint.GetProperty("route").GetString();
    }
}
