namespace Digua.Extractor.CSharp.Tests.Specs.SqlTables;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "從 SQL 找出讀寫哪張表")]
[Trait("Rule", "用 EF Core 讀寫資料，會找到對應的資料表")]
public sealed class EfCoreAccess(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "查訂單記成讀 `shop_orders`，表名取自 `ToTable`")]
    public void QueryingADbSet_ReadsTheTableNamedByToTable()
    {
        Assert.Equal(["SELECT * FROM shop_orders"], snapshot.ListSql("OrderStore.ListOrders"));
    }

    [Fact(DisplayName = "新增客戶記成寫入 `customer_accounts`，表名取自 `[Table]`")]
    public void AddingToADbSet_InsertsIntoTheTableNamedByTheTableAttribute()
    {
        Assert.Contains("INSERT INTO customer_accounts (entity) VALUES (1)", snapshot.ListSql("OrderStore.AddCustomerAsync"));
    }

    [Fact(DisplayName = "清除稽核紀錄記成刪除 `audit_log`，表名取自另外寫的設定類別")]
    public void ExecuteDelete_DeletesFromTheTableNamedByAnEntityConfiguration()
    {
        Assert.Contains("DELETE FROM audit_log", snapshot.ListSql("OrderStore.PurgeAuditAsync"));
    }

    [Fact(DisplayName = "更正訂單用 `Update`，記成更新 `shop_orders`")]
    public void UpdatingADbSet_UpdatesTheEntityTable()
    {
        Assert.Contains("UPDATE shop_orders SET entity = 1", snapshot.ListSql("OrderStore.CorrectOrder"));
    }

    [Fact(DisplayName = "把客戶匿名用 `ExecuteUpdateAsync`，記成更新 `customer_accounts`")]
    public void ExecuteUpdate_UpdatesTheEntityTable()
    {
        Assert.Contains("UPDATE customer_accounts SET entity = 1", snapshot.ListSql("OrderStore.AnonymizeCustomersAsync"));
    }

    [Fact(DisplayName = "用 `Set<T>()` 移除訂單，記成刪除 `shop_orders`")]
    public void RemovingThroughSet_DeletesFromTheEntityTable()
    {
        Assert.Contains("DELETE FROM shop_orders", snapshot.ListSql("OrderStore.RemoveOrder"));
    }

    [Fact(DisplayName = "折價券沒設定表名，用 `DbSet` 的名稱 `Coupons`")]
    public void AddingThroughTheContext_UsesTheDbSetPropertyNameWhenNothingElseNamesTheTable()
    {
        Assert.Equal(["INSERT INTO Coupons (entity) VALUES (1)"], snapshot.ListSql("OrderStore.IssueCoupon"));
    }

    [Fact(DisplayName = "把訂單加進一般清單，不算寫資料庫")]
    public void AddingToAnOrdinaryList_IsNotADatabaseWrite()
    {
        Assert.Empty(snapshot.ListSql("OrderStore.KeepInMemory"));
    }
}
