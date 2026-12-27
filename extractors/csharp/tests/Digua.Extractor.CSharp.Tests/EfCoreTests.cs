namespace Digua.Extractor.CSharp.Tests;

[Collection(ExtractedSnapshotCollection.Name)]
public sealed class EfCoreTests(ExtractedSnapshot snapshot)
{
    [Fact]
    public void QueryingADbSet_ReadsTheTableNamedByToTable()
    {
        Assert.Equal(["SELECT * FROM shop_orders"], snapshot.ListSql("OrderStore.ListOrders"));
    }

    [Fact]
    public void AddingToADbSet_InsertsIntoTheTableNamedByTheTableAttribute()
    {
        Assert.Contains("INSERT INTO customer_accounts (entity) VALUES (1)", snapshot.ListSql("OrderStore.AddCustomerAsync"));
    }

    [Fact]
    public void ExecuteDelete_DeletesFromTheTableNamedByAnEntityConfiguration()
    {
        Assert.Contains("DELETE FROM audit_log", snapshot.ListSql("OrderStore.PurgeAuditAsync"));
    }

    [Fact]
    public void RemovingThroughSet_DeletesFromTheEntityTable()
    {
        Assert.Contains("DELETE FROM shop_orders", snapshot.ListSql("OrderStore.RemoveOrder"));
    }

    [Fact]
    public void AddingThroughTheContext_UsesTheDbSetPropertyNameWhenNothingElseNamesTheTable()
    {
        Assert.Equal(["INSERT INTO Coupons (entity) VALUES (1)"], snapshot.ListSql("OrderStore.IssueCoupon"));
    }

    [Fact]
    public void AddingToAnOrdinaryList_IsNotADatabaseWrite()
    {
        Assert.Empty(snapshot.ListSql("OrderStore.KeepInMemory"));
    }

    [Fact]
    public void QueryingADbSet_GoesThroughThatDbSetProperty()
    {
        Assert.Equal(["cs:Shop:P:Shop.Store.ShopDbContext.Orders"], snapshot.ListDbSets("OrderStore.ListOrders"));
    }

    [Fact]
    public void WritingThroughTheContextOrSet_GoesThroughTheDbSetOfThatEntity()
    {
        Assert.Equal(["cs:Shop:P:Shop.Store.ShopDbContext.Customers"], snapshot.ListDbSets("OrderStore.AddCustomerAsync"));
        Assert.Equal(["cs:Shop:P:Shop.Store.ShopDbContext.Coupons"], snapshot.ListDbSets("OrderStore.IssueCoupon"));
        Assert.Equal(["cs:Shop:P:Shop.Store.ShopDbContext.Orders"], snapshot.ListDbSets("OrderStore.RemoveOrder"));
        Assert.Equal(["cs:Shop:P:Shop.Store.ShopDbContext.AuditEntries"], snapshot.ListDbSets("OrderStore.PurgeAuditAsync"));
    }

    [Fact]
    public void HandWrittenSql_GoesThroughNoDbSet()
    {
        Assert.Equal(["(none)"], snapshot.ListDbSets("OrderDbAccess.FindOrderAsync"));
    }

    [Fact]
    public void ChangingAnEntityProperty_IsAChangeOfItsTable()
    {
        Assert.Equal(["Coupons"], snapshot.ListChangedTables("Coupon.Rename"));
        Assert.Equal(["Coupons"], snapshot.ListChangedTables("Coupon.Touch"));
    }

    [Fact]
    public void CreatingAnEntity_IsAChangeOfItsTable()
    {
        Assert.Equal(["Coupons"], snapshot.ListChangedTables("CouponDesk.Draft"));
    }

    [Fact]
    public void ChangingAnObjectWithoutADbSet_IsNotATableChange()
    {
        Assert.Empty(snapshot.ListChangedTables("CouponDesk.Count"));
    }

    [Fact]
    public void OnlyMethodsCallingSaveChanges_AreSaves()
    {
        Assert.True(snapshot.HasEntitySave("CouponDesk.RenameAsync"));
        Assert.False(snapshot.HasEntitySave("CouponDesk.Draft"));
    }
}
