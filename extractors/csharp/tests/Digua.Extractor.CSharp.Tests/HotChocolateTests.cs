namespace Digua.Extractor.CSharp.Tests;

[Collection(ExtractedSnapshotCollection.Name)]
public sealed class HotChocolateTests(ExtractedSnapshot snapshot)
{
    [Fact]
    public void RegisteredQueryType_MethodIsAQueryFieldWithoutGetAndAsync()
    {
        Assert.Equal("Query.order", ReadGraphQlRoute("CatalogQuery.GetOrderAsync"));
    }

    [Fact]
    public void GraphQlNameAttribute_NamesTheField()
    {
        Assert.Equal("Query.featured", ReadGraphQlRoute("CatalogQuery.LoadHighlightAsync"));
    }

    [Fact]
    public void IgnoredAndPrivateMethods_AreNotFields()
    {
        Assert.False(snapshot.FindSymbol("CatalogQuery.CountIgnored")!.Value.TryGetProperty("entrypoint", out _));
        Assert.False(snapshot.FindSymbol("CatalogQuery.Normalize")!.Value.TryGetProperty("entrypoint", out _));
    }

    [Fact]
    public void QueryExtension_AddsFieldsToQuery()
    {
        Assert.Equal("Query.stockLevel", ReadGraphQlRoute("StockQueries.GetStockLevel"));
    }

    [Fact]
    public void MutationTypeAttribute_MakesMutationFields()
    {
        Assert.Equal("Mutation.renameOrder", ReadGraphQlRoute("CatalogMutations.RenameOrderAsync"));
    }

    [Fact]
    public void ObjectTypeExtension_AddsFieldsToTheRuntimeType()
    {
        Assert.Equal("Order.discount", ReadGraphQlRoute("OrderNode.GetDiscount"));
    }

    [Fact]
    public void HotChocolateField_IsAResolverSymbol()
    {
        Assert.Equal("resolver", snapshot.FindSymbol("CatalogQuery.GetOrderAsync")!.Value.GetProperty("kind").GetString());
    }

    [Fact]
    public void PublicMethodOfAnOrdinaryClass_IsNotAField()
    {
        Assert.False(snapshot.FindSymbol("OrderService.FindAsync")!.Value.TryGetProperty("entrypoint", out _));
    }

    [Fact]
    public void CodeFirstResolveLambda_UsesTheRuntimeTypeName()
    {
        Assert.Equal("Order.label", ReadGraphQlRoute("OrderObjectType.label"));
    }

    [Fact]
    public void CodeFirstResolveWith_NamesTheFieldFromTheProperty()
    {
        Assert.Equal("Order.total", ReadGraphQlRoute("OrderObjectType.total"));
        Assert.True(snapshot.HasEdge("calls", "exact", "#resolver(total)", "OrderLabels.GetTotalAsync(System.Int32)"));
    }

    [Fact]
    public void CodeFirstExtension_UsesTheNameGivenToTheDescriptor()
    {
        Assert.Equal("Query.search", ReadGraphQlRoute("SearchQueryExtension.search"));
    }

    [Fact]
    public void CodeFirstTypeWithoutRuntimeType_DropsTheTypeSuffix()
    {
        Assert.Equal("Report.rows", ReadGraphQlRoute("ReportType.rows"));
    }

    [Fact]
    public void DataLoaderLoad_ReachesTheOverriddenBatchMethod()
    {
        Assert.True(snapshot.HasEdge("calls", "delegate", "OrderNode.GetPreviousAsync(Shop.Orders.Order,Shop.Catalog.OrderByIdDataLoader)", "OrderByIdDataLoader.LoadBatchAsync(System.Collections.Generic.IReadOnlyList{System.Int32})"));
    }

    [Fact]
    public void GeneratedDataLoaderInterface_ReachesTheAttributedMethod()
    {
        Assert.True(snapshot.HasEdge("calls", "delegate", "OrderNode.GetNextAsync(Shop.Orders.Order,Shop.Catalog.IOrderByNumberDataLoader)", "OrderLoaders.GetOrderByNumberAsync(System.Collections.Generic.IReadOnlyList{System.Int32},Shop.Orders.IOrderRepository)"));
    }

    private string? ReadGraphQlRoute(string symbolName)
    {
        var entrypoint = snapshot.FindSymbol(symbolName)!.Value.GetProperty("entrypoint");

        Assert.Equal("graphql", entrypoint.GetProperty("kind").GetString());

        return entrypoint.GetProperty("route").GetString();
    }
}
