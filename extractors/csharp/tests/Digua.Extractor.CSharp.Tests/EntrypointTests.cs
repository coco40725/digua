namespace Digua.Extractor.CSharp.Tests;

[Collection(ExtractedSnapshotCollection.Name)]
public sealed class EntrypointTests(ExtractedSnapshot snapshot)
{
    [Fact]
    public void ControllerAction_CombinesClassAndMethodRoutes()
    {
        var entrypoint = snapshot.FindSymbol("OrderController.UpdateAsync")!.Value.GetProperty("entrypoint");

        Assert.Equal("http", entrypoint.GetProperty("kind").GetString());
        Assert.Equal("PUT /orders/{id}", entrypoint.GetProperty("route").GetString());
    }

    [Fact]
    public void ActionWithoutRouteTemplate_UsesTheConventionalRouteWithoutTheAsyncSuffix()
    {
        var entrypoint = snapshot.FindSymbol("AccountController.RegisterAsync")!.Value.GetProperty("entrypoint");

        Assert.Equal("POST /legacy/Account/Register", entrypoint.GetProperty("route").GetString());
    }

    [Fact]
    public void PrivateControllerHelper_IsNotAnEntrypoint()
    {
        Assert.False(snapshot.FindSymbol("OrderController.Normalize")!.Value.TryGetProperty("entrypoint", out _));
    }

    [Fact]
    public void GraphQlResolver_IsItsOwnEntrypoint()
    {
        var entrypoint = snapshot.FindSymbol("OrderType.order")!.Value.GetProperty("entrypoint");

        Assert.Equal("graphql", entrypoint.GetProperty("kind").GetString());
    }

    [Fact]
    public void GraphQlRoute_UsesTheClassNameWithoutTheTypeSuffix()
    {
        var entrypoint = snapshot.FindSymbol("OrderType.order")!.Value.GetProperty("entrypoint");

        Assert.Equal("Order.order", entrypoint.GetProperty("route").GetString());
    }

    [Fact]
    public void GraphQlRoute_UsesTheNameAssignedInTheConstructor()
    {
        var entrypoint = snapshot.FindSymbol("ShopQuery.orders")!.Value.GetProperty("entrypoint");

        Assert.Equal("Query.orders", entrypoint.GetProperty("route").GetString());
    }

    [Fact]
    public void GraphTypeConstructor_IsNotAnEntrypoint()
    {
        Assert.False(snapshot.FindSymbol("OrderType..ctor")!.Value.TryGetProperty("entrypoint", out _));
    }

    [Fact]
    public void StaticMain_IsAnEntrypoint()
    {
        var entrypoint = snapshot.FindSymbol("Program.Main")!.Value.GetProperty("entrypoint");

        Assert.Equal("main", entrypoint.GetProperty("kind").GetString());
    }
}
