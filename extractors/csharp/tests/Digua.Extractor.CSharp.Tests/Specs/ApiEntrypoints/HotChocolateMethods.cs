namespace Digua.Extractor.CSharp.Tests.Specs.ApiEntrypoints;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "找出 API 入口")]
[Trait("Rule", "HotChocolate 用方法寫的欄位會列成入口，名稱跟前端看到的一樣")]
public sealed class HotChocolateMethods(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "方法名去掉 `Get` 和 `Async`，列成 `Query.order`")]
    public void RegisteredQueryType_MethodIsAQueryFieldWithoutGetAndAsync()
    {
        Assert.Equal("Query.order", ReadGraphQlRoute("CatalogQuery.GetOrderAsync"));
    }

    [Fact(DisplayName = "用 `[GraphQLName]` 改過名的，列成 `Query.featured`")]
    public void GraphQlNameAttribute_NamesTheField()
    {
        Assert.Equal("Query.featured", ReadGraphQlRoute("CatalogQuery.LoadHighlightAsync"));
    }

    [Fact(DisplayName = "寫在擴充類別裡的查詢，列成 `Query.stockLevel`")]
    public void QueryExtension_AddsFieldsToQuery()
    {
        Assert.Equal("Query.stockLevel", ReadGraphQlRoute("StockQueries.GetStockLevel"));
    }

    [Fact(DisplayName = "標了 `[MutationType]` 的類別，列成 `Mutation.renameOrder`")]
    public void MutationTypeAttribute_MakesMutationFields()
    {
        Assert.Equal("Mutation.renameOrder", ReadGraphQlRoute("CatalogMutations.RenameOrderAsync"));
    }

    [Fact(DisplayName = "替訂單加的欄位，列成 `Order.discount`")]
    public void ObjectTypeExtension_AddsFieldsToTheRuntimeType()
    {
        Assert.Equal("Order.discount", ReadGraphQlRoute("OrderNode.GetDiscount"));
    }

    private string? ReadGraphQlRoute(string symbolName)
    {
        var entrypoint = snapshot.FindSymbol(symbolName)!.Value.GetProperty("entrypoint");

        Assert.Equal("graphql", entrypoint.GetProperty("kind").GetString());

        return entrypoint.GetProperty("route").GetString();
    }
}
