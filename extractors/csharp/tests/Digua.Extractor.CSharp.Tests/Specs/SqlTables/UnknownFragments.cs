namespace Digua.Extractor.CSharp.Tests.Specs.SqlTables;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "從 SQL 找出讀寫哪張表")]
[Trait("Rule", "SQL 只有一段算不出來時，其他部分照記，那一段標成未知")]
public sealed class UnknownFragments(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "表名由呼叫的人決定，記成 `SELECT id FROM` 加上未知")]
    public void InterpolationHole_IsAPlaceholderWhenNotConstant()
    {
        var sql = snapshot.FindDbAccess("OrderDbAccess.FindInTableAsync").GetProperty("sql").GetString();

        Assert.Equal("SELECT id FROM __digua_hole__", sql);
    }

    [Fact(DisplayName = "主表算不出來，但 `JOIN` 的 `ads.layout` 照樣找得到")]
    public void MethodReturningSql_IsFollowedAndItsUnknownPartsBecomePlaceholders()
    {
        var sql = snapshot.ListSql("AdQueries.FindByKindAsync");

        Assert.Equal(["SELECT t.id FROM __digua_hole__ t JOIN ads.layout l ON l.code = t.layout_code WHERE t.id = @Id"], sql);
    }

    [Fact(DisplayName = "自訂的加條件方法接在 SQL 後面，前面的 `SELECT` 保留，後面標成未知")]
    public void StringExtensionThatAppendsToItsReceiver_KeepsTheReceiverAndMarksTheTail()
    {
        Assert.Equal(["SELECT id FROM ads.creative __digua_hole__"], snapshot.ListSql("AdQueries.FindActiveAsync"));
    }
}
