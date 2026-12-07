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
}
