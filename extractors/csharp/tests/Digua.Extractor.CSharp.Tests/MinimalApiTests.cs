namespace Digua.Extractor.CSharp.Tests;

[Collection(ExtractedSnapshotCollection.Name)]
public sealed class MinimalApiTests(ExtractedSnapshot snapshot)
{
    [Fact]
    public void LambdaHandler_IsAnEntrypointWithTheConstantPath()
    {
        Assert.Equal("GET /health", ReadHttpRoute("OrderEndpoints.GET /health"));
    }

    [Fact]
    public void GroupPrefix_IsPutInFrontOfTheRoute()
    {
        Assert.Equal("POST /api/orders/{id}/recalculate", ReadHttpRoute("OrderEndpoints.POST /api/orders/{id}/recalculate"));
        Assert.True(snapshot.HasEdge("calls", "exact", "#endpoint(POST /api/orders/{id}/recalculate)", "OrderService.UpdateAsync(System.Int32)"));
    }

    [Fact]
    public void MethodGroupHandler_MakesTheMethodAnEntrypoint()
    {
        Assert.Equal("GET /api/orders/{id}", ReadHttpRoute("OrderEndpoints.FindAsync"));
    }

    [Fact]
    public void MappingMethod_IsNotItselfAnEntrypoint()
    {
        Assert.False(snapshot.FindSymbol("OrderEndpoints.Map")!.Value.TryGetProperty("entrypoint", out _));
    }

    private string? ReadHttpRoute(string symbolName)
    {
        var entrypoint = snapshot.FindSymbol(symbolName)!.Value.GetProperty("entrypoint");

        Assert.Equal("http", entrypoint.GetProperty("kind").GetString());

        return entrypoint.GetProperty("route").GetString();
    }
}
