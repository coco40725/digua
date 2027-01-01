namespace Digua.Extractor.CSharp.Tests.Specs.ApiEntrypoints;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "找出 API 入口")]
[Trait("Rule", "GraphQL.NET 的每個欄位各是一個入口，用 GraphQL 的型別名稱命名")]
public sealed class GraphqlDotnetFields(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "訂單型別裡的 `order` 欄位自己是一個 GraphQL 入口")]
    public void GraphQlResolver_IsItsOwnEntrypoint()
    {
        var entrypoint = snapshot.FindSymbol("OrderType.order")!.Value.GetProperty("entrypoint");

        Assert.Equal("graphql", entrypoint.GetProperty("kind").GetString());
    }

    [Fact(DisplayName = "類別名結尾的 `Type` 去掉，列成 `Order.order`")]
    public void GraphQlRoute_UsesTheClassNameWithoutTheTypeSuffix()
    {
        var entrypoint = snapshot.FindSymbol("OrderType.order")!.Value.GetProperty("entrypoint");

        Assert.Equal("Order.order", entrypoint.GetProperty("route").GetString());
    }

    [Fact(DisplayName = "建構子把名稱設成 `Query`，列成 `Query.orders`")]
    public void GraphQlRoute_UsesTheNameAssignedInTheConstructor()
    {
        var entrypoint = snapshot.FindSymbol("ShopQuery.orders")!.Value.GetProperty("entrypoint");

        Assert.Equal("Query.orders", entrypoint.GetProperty("route").GetString());
    }
}
