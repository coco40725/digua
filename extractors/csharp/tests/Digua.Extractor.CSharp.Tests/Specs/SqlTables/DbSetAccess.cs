namespace Digua.Extractor.CSharp.Tests.Specs.SqlTables;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "從 SQL 找出讀寫哪張表")]
[Trait("Rule", "EF Core 的讀寫會記下經過哪個 `DbSet`")]
public sealed class DbSetAccess(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "查訂單經過 `Orders`")]
    public void QueryingADbSet_GoesThroughThatDbSetProperty()
    {
        Assert.Equal(["cs:Shop:P:Shop.Store.ShopDbContext.Orders"], snapshot.ListDbSets("OrderStore.ListOrders"));
    }

    [Fact(DisplayName = "新增、發券、移除、清除四種寫法，各自對到正確的 `DbSet`")]
    public void WritingThroughTheContextOrSet_GoesThroughTheDbSetOfThatEntity()
    {
        Assert.Equal(["cs:Shop:P:Shop.Store.ShopDbContext.Customers"], snapshot.ListDbSets("OrderStore.AddCustomerAsync"));
        Assert.Equal(["cs:Shop:P:Shop.Store.ShopDbContext.Coupons"], snapshot.ListDbSets("OrderStore.IssueCoupon"));
        Assert.Equal(["cs:Shop:P:Shop.Store.ShopDbContext.Orders"], snapshot.ListDbSets("OrderStore.RemoveOrder"));
        Assert.Equal(["cs:Shop:P:Shop.Store.ShopDbContext.AuditEntries"], snapshot.ListDbSets("OrderStore.PurgeAuditAsync"));
    }

    [Fact(DisplayName = "手寫 SQL 不會標上 `DbSet`")]
    public void HandWrittenSql_GoesThroughNoDbSet()
    {
        Assert.Equal(["(none)"], snapshot.ListDbSets("OrderDbAccess.FindOrderAsync"));
    }

    [Fact(DisplayName = "讀 `DbSet` 只算資料存取，不會另外多一條呼叫")]
    public void DbSetProperty_IsNotDuplicatedAsACallEdge()
    {
        Assert.False(snapshot.HasEdge("calls", "exact", "OrderStore.ListOrders", "ShopDbContext.get_Orders"));
        Assert.DoesNotContain(snapshot.Symbols, symbol => symbol.GetProperty("id").GetString()!.EndsWith("ShopDbContext.get_Orders", StringComparison.Ordinal));
    }
}
