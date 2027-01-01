namespace Digua.Extractor.CSharp.Tests.Specs.SqlTables;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "從 SQL 找出讀寫哪張表")]
[Trait("Rule", "把 SQL 指定給 `CommandText` 也會記下來")]
public sealed class CommandTexts(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "先建 `SqlCommand` 再指定 `CommandText`，記到 `dbo.legacy_visits`，也認得是 SQL Server")]
    public void SqlAssignedToCommandText_IsCaptured()
    {
        Assert.Equal(["SELECT count(*) FROM dbo.legacy_visits"], snapshot.ListSql("LegacyCustomers.CountVisits"));
        Assert.Equal(["sql-server"], snapshot.ListDatabases("LegacyCustomers.CountVisits"));
        Assert.False(snapshot.HasDynamicSql("LegacyCustomers.CountVisits"));
    }
}
