namespace Digua.Extractor.CSharp.Tests;

[Collection(ExtractedSnapshotCollection.Name)]
public sealed class DbAccessTests(ExtractedSnapshot snapshot)
{
    [Fact]
    public void LiteralSql_IsCapturedWithItsConnection()
    {
        var access = snapshot.FindDbAccess("OrderDbAccess.UpdateTotalsAsync");

        Assert.Equal("UPDATE shop.orders SET total = 0 WHERE id IN @Ids", access.GetProperty("sql").GetString());
        Assert.Equal("orderConnection", access.GetProperty("connection_hint").GetString());
    }

    [Fact]
    public void LocalVariable_IsFollowedToItsInitializer()
    {
        var sql = snapshot.FindDbAccess("OrderDbAccess.FindCustomerOrdersAsync").GetProperty("sql").GetString();

        Assert.Equal("SELECT o.id FROM shop.orders o JOIN shop.customers c ON c.id = o.customer_id", sql);
    }

    [Fact]
    public void ConstantConcatenation_IsJoined()
    {
        var sql = snapshot.FindDbAccess("OrderDbAccess.FindOrderAsync").GetProperty("sql").GetString();

        Assert.Equal("SELECT id, total FROM shop.orders WHERE id = @Id", sql);
    }

    [Fact]
    public void InterpolationHole_IsFilledWhenConstant()
    {
        var sql = snapshot.FindDbAccess("OrderDbAccess.ArchiveAsync").GetProperty("sql").GetString();

        Assert.Equal("DELETE FROM shop.order_archive WHERE id = @Id", sql);
    }

    [Fact]
    public void InterpolationHole_IsAPlaceholderWhenNotConstant()
    {
        var sql = snapshot.FindDbAccess("OrderDbAccess.FindInTableAsync").GetProperty("sql").GetString();

        Assert.Equal("SELECT id FROM __digua_hole__", sql);
    }

    [Fact]
    public void ConditionalInsideAHelper_GivesEachBranch()
    {
        Assert.Equal(["SELECT id FROM shop.order_archive", "SELECT id FROM shop.orders"], snapshot.ListSql("OrderDbAccess.FindByKindAsync"));
    }

    [Fact]
    public void PrivateFieldNeverReassigned_IsFollowedToItsInitializer()
    {
        var sql = snapshot.FindDbAccess("OrderDbAccess.FindCustomersAsync").GetProperty("sql").GetString();

        Assert.Equal("SELECT id, name FROM shop.customers WHERE id > 0", sql);
    }

    [Fact]
    public void ReassignedField_IsRecordedAsDynamicSql()
    {
        var unresolved = snapshot.Root.GetProperty("unresolved").EnumerateArray();

        Assert.Contains(unresolved, entry => entry.GetProperty("reason").GetString() == "dynamic-sql" && entry.GetProperty("from").GetString()!.Contains("FindRefundsAsync", StringComparison.Ordinal));
    }

    [Fact]
    public void BuilderWithoutAppends_IsItsConstructorText()
    {
        Assert.Equal(["SELECT 1"], snapshot.ListSql("OrderDbAccess.RunBuiltQueryAsync"));
        Assert.False(snapshot.HasDynamicSql("OrderDbAccess.RunBuiltQueryAsync"));
    }

    [Fact]
    public void ExecuteAsyncOutsideDapper_IsNotADbAccess()
    {
        var accesses = snapshot.Root.GetProperty("db_access").EnumerateArray();

        Assert.DoesNotContain(accesses, access => access.GetProperty("from").GetString()!.Contains("RetryAsync", StringComparison.Ordinal));
    }

    [Fact]
    public void SqlServerCommand_RecordsTheDatabaseKindFromItsType()
    {
        Assert.Equal(["sql-server"], snapshot.ListDatabases("LegacyCustomers.FindCustomer"));
    }

    [Fact]
    public void CommandDefinition_TakesTheDatabaseKindOfTheConnectionOpenedInTheSameMethod()
    {
        Assert.Equal(["sql-server"], snapshot.ListDatabases("LegacyCustomers.FindOrders"));
    }

    [Fact]
    public void ConnectionTypedAsAnInterface_LeavesTheDatabaseKindOut()
    {
        Assert.Equal(["(none)"], snapshot.ListDatabases("OrderDbAccess.FindOrderAsync"));
    }
}
