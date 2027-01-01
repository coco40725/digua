namespace Digua.Extractor.CSharp.Tests.Specs.ApiEntrypoints;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "找出 API 入口")]
[Trait("Rule", "HotChocolate 用設定寫的欄位也會列成入口")]
public sealed class HotChocolateDescriptors(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "訂單型別的設定裡加的欄位，列成 `Order.label`")]
    public void CodeFirstResolveLambda_UsesTheRuntimeTypeName()
    {
        Assert.Equal("Order.label", ReadGraphQlRoute("OrderObjectType.label"));
    }

    [Fact(DisplayName = "欄位對應訂單總額，列成 `Order.total`，也接得到算總額的方法")]
    public void CodeFirstResolveWith_NamesTheFieldFromTheProperty()
    {
        Assert.Equal("Order.total", ReadGraphQlRoute("OrderObjectType.total"));
        Assert.True(snapshot.HasEdge("calls", "exact", "#resolver(total)", "OrderLabels.GetTotalAsync(System.Int32)"));
    }

    [Fact(DisplayName = "設定裡把型別名寫成 `Query`，列成 `Query.search`")]
    public void CodeFirstExtension_UsesTheNameGivenToTheDescriptor()
    {
        Assert.Equal("Query.search", ReadGraphQlRoute("SearchQueryExtension.search"));
    }

    [Fact(DisplayName = "沒指定對應型別時用類別名去掉 `Type`，列成 `Report.rows`")]
    public void CodeFirstTypeWithoutRuntimeType_DropsTheTypeSuffix()
    {
        Assert.Equal("Report.rows", ReadGraphQlRoute("ReportType.rows"));
    }

    private string? ReadGraphQlRoute(string symbolName)
    {
        var entrypoint = snapshot.FindSymbol(symbolName)!.Value.GetProperty("entrypoint");

        Assert.Equal("graphql", entrypoint.GetProperty("kind").GetString());

        return entrypoint.GetProperty("route").GetString();
    }
}
