namespace Digua.Extractor.CSharp.Tests.Specs.SqlTables;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "從 SQL 找出讀寫哪張表")]
[Trait("Rule", "SQL 放在變數、常數或欄位裡，會還原成完整的句子")]
public sealed class ResolvedText(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "SQL 先存進區域變數，還原出訂單和客戶的 `JOIN`")]
    public void LocalVariable_IsFollowedToItsInitializer()
    {
        var sql = snapshot.FindDbAccess("OrderDbAccess.FindCustomerOrdersAsync").GetProperty("sql").GetString();

        Assert.Equal("SELECT o.id FROM shop.orders o JOIN shop.customers c ON c.id = o.customer_id", sql);
    }

    [Fact(DisplayName = "常數加上 `WHERE` 字串，接成一句")]
    public void ConstantConcatenation_IsJoined()
    {
        var sql = snapshot.FindDbAccess("OrderDbAccess.FindOrderAsync").GetProperty("sql").GetString();

        Assert.Equal("SELECT id, total FROM shop.orders WHERE id = @Id", sql);
    }

    [Fact(DisplayName = "表名放在常數裡再插進字串，還原出 `shop.order_archive`")]
    public void InterpolationHole_IsFilledWhenConstant()
    {
        var sql = snapshot.FindDbAccess("OrderDbAccess.ArchiveAsync").GetProperty("sql").GetString();

        Assert.Equal("DELETE FROM shop.order_archive WHERE id = @Id", sql);
    }

    [Fact(DisplayName = "SQL 放在沒人改過的 private 欄位，還原得出來")]
    public void PrivateFieldNeverReassigned_IsFollowedToItsInitializer()
    {
        var sql = snapshot.FindDbAccess("OrderDbAccess.FindCustomersAsync").GetProperty("sql").GetString();

        Assert.Equal("SELECT id, name FROM shop.customers WHERE id > 0", sql);
    }

    [Fact(DisplayName = "公開欄位的 SQL 由另一個方法組出來，只要沒人改過就還原得出來")]
    public void PublicStaticFieldNeverAssigned_IsFollowedThroughTheMethodThatBuildsIt()
    {
        var sql = snapshot.ListSql("AdQueries.FindCreativeAsync");

        Assert.Equal(["SELECT c.id, c.name FROM ads.creative c JOIN ads.layout l ON l.code = c.layout_code WHERE c.id = @Id"], sql);
    }

    [Fact(DisplayName = "變數後來換成另一句 SQL，只記後面那句")]
    public void AssignmentAtTheDeclaringLevel_ReplacesTheEarlierValue()
    {
        Assert.Equal(["SELECT id FROM ads.pixel_v2"], snapshot.ListSql("ComposedQueries.FindReplacedPixelsAsync"));
    }
}
