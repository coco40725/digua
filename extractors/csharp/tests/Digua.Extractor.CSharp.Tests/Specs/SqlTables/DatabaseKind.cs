namespace Digua.Extractor.CSharp.Tests.Specs.SqlTables;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "從 SQL 找出讀寫哪張表")]
[Trait("Rule", "會記下用的是哪一種資料庫，看不出來就不寫")]
public sealed class DatabaseKind(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "EF Core 設定 `UseMySql`，記成 MySQL；別的類別剛好有 `UseSqlServer` 不算")]
    public void ProviderSetOnTheOptionsBuilder_IsTheDatabaseKind_AndASameNamedMethodElsewhereIsNot()
    {
        var databaseKinds = snapshot.Root.GetProperty("database_kinds").EnumerateArray().Select(kind => kind.GetString()).ToList();

        Assert.Equal(["mysql"], databaseKinds);
    }

    [Fact(DisplayName = "用 `SqlCommand` 送出的查詢，記成 SQL Server")]
    public void SqlServerCommand_RecordsTheDatabaseKindFromItsType()
    {
        Assert.Equal(["sql-server"], snapshot.ListDatabases("LegacyCustomers.FindCustomer"));
    }

    [Fact(DisplayName = "同一個方法裡開的是 `SqlConnection`，記成 SQL Server")]
    public void CommandDefinition_TakesTheDatabaseKindOfTheConnectionOpenedInTheSameMethod()
    {
        Assert.Equal(["sql-server"], snapshot.ListDatabases("LegacyCustomers.FindOrders"));
    }

    [Fact(DisplayName = "連線只宣告成介面，不寫資料庫種類")]
    public void ConnectionTypedAsAnInterface_LeavesTheDatabaseKindOut()
    {
        Assert.Equal(["(none)"], snapshot.ListDatabases("OrderDbAccess.FindOrderAsync"));
    }
}
