namespace Digua.Extractor.CSharp.Tests.Specs.SqlTables;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "從 SQL 找出讀寫哪張表")]
[Trait("Rule", "用 Dapper 送出的 SQL 會記下來，連同用的是哪條連線")]
public sealed class DapperCalls(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "更新訂單總額的 `UPDATE` 整句記下來，也記下連線變數的名稱")]
    public void LiteralSql_IsCapturedWithItsConnection()
    {
        var access = snapshot.FindDbAccess("OrderDbAccess.UpdateTotalsAsync");

        Assert.Equal("UPDATE shop.orders SET total = 0 WHERE id IN @Ids", access.GetProperty("sql").GetString());
        Assert.Equal("orderConnection", access.GetProperty("connection_hint").GetString());
    }

    [Fact(DisplayName = "重試機制剛好也有同名的執行方法，不算存取資料庫")]
    public void ExecuteAsyncOutsideDapper_IsNotADbAccess()
    {
        var accesses = snapshot.Root.GetProperty("db_access").EnumerateArray();

        Assert.DoesNotContain(accesses, access => access.GetProperty("from").GetString()!.Contains("RetryAsync", StringComparison.Ordinal));
    }
}
