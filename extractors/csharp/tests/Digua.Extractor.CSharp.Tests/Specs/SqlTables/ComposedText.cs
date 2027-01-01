namespace Digua.Extractor.CSharp.Tests.Specs.SqlTables;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "從 SQL 找出讀寫哪張表")]
[Trait("Rule", "分好幾段拼起來的 SQL 會照順序接好，`if` 裡加的片段當成都有加")]
public sealed class ComposedText(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "`if` 裡用 `+=` 加了條件，記成有加條件的那一句")]
    public void LocalOnlyAppendedTo_GetsEveryAppendedPartInOrder()
    {
        Assert.Equal(["SELECT id FROM ads.pixel WHERE enabled = 1 AND owner = @Owner"], snapshot.ListSql("AdQueries.FindPixelsAsync"));
    }

    [Fact(DisplayName = "`StringBuilder` 只給了開頭字串，就記那一句")]
    public void BuilderWithoutAppends_IsItsConstructorText()
    {
        Assert.Equal(["SELECT 1"], snapshot.ListSql("OrderDbAccess.RunBuiltQueryAsync"));
        Assert.False(snapshot.HasDynamicSql("OrderDbAccess.RunBuiltQueryAsync"));
    }

    [Fact(DisplayName = "`StringBuilder` 分四次加的內容接成一句，數字和字串也填進去")]
    public void StringBuilder_AppendsEveryPieceInOrder()
    {
        var sql = snapshot.ListSql("ComposedQueries.FindBuiltAsync");

        Assert.Equal(["SELECT c.id FROM ads.creative c\nJOIN ads.layout l ON l.code = c.layout_code WHERE c.id > 10 AND c.kind = 'banner'"], sql);
    }

    [Fact(DisplayName = "條件放進清單再接起來，三個條件都在，重複的 `JOIN` 只留一次")]
    public void ListAndSetJoined_KeepEveryAddedPieceInOrder()
    {
        var sql = snapshot.ListSql("ComposedQueries.FindFilteredCreativesAsync");

        Assert.Equal(["SELECT c.id FROM ads.creative c JOIN ads.layout l ON l.code = c.layout_code WHERE (c.deleted = 0) AND (c.live = 1) AND (l.width > 0)"], sql);
    }

    [Fact(DisplayName = "`JOIN` 用代號查字典，兩張表都找得到")]
    public void DictionaryLookedUpByEachKey_GivesTheMatchingValues()
    {
        var sql = snapshot.ListSql("ComposedQueries.FindWithJoinsAsync");

        Assert.Equal(["SELECT c.id FROM ads.creative c JOIN ads.layout l ON l.code = c.layout_code JOIN ads.pixel p ON p.creative_id = c.id"], sql);
    }

    [Fact(DisplayName = "字典用 `[\"l\"] = …` 的寫法建立，照樣查得到")]
    public void DictionaryWithIndexInitializer_IsLookedUp()
    {
        Assert.Equal(["SELECT c.id FROM ads.creative c JOIN ads.layout_indexed l ON l.code = c.layout_code"], snapshot.ListSql("ComposedQueries.FindIndexedJoinAsync"));
    }

    [Fact(DisplayName = "兩句 `SELECT` 用 `UNION ALL` 接起來，兩張表都在")]
    public void JoinOverConstantParts_JoinsThemWithTheSeparator()
    {
        Assert.Equal(["SELECT id FROM ads.creative UNION ALL SELECT width FROM ads.layout"], snapshot.ListSql("AdQueries.FindEverythingAsync"));
    }

    [Fact(DisplayName = "每個編號各產生一段 `SELECT` 時，只留一段當代表")]
    public void JoinOverASelect_KeepsOneCopyOfTheTemplate()
    {
        Assert.Equal(["(SELECT id FROM ads.creative WHERE id = __digua_hole__)"], snapshot.ListSql("AdQueries.FindNamesAsync"));
    }

    [Fact(DisplayName = "方法同時回傳 SQL 和參數，取得到 SQL 那一份")]
    public void TupleDeconstruction_TakesItsElementFromTheReturnedTuple()
    {
        var sql = snapshot.ListSql("AdQueries.FindByCodesAsync");

        Assert.Equal(["SELECT c.id, c.name FROM ads.creative c JOIN ads.layout l ON l.code = c.layout_code WHERE l.code = @Code__digua_hole__"], sql);
    }

    [Fact(DisplayName = "自訂方法固定加上 `LIMIT 10`，記成加好的那一句")]
    public void StringExtensionWithOneReturn_IsFollowedWithItsReceiverBound()
    {
        Assert.Equal(["SELECT id FROM ads.creative LIMIT 10"], snapshot.ListSql("AdQueries.FindFirstAsync"));
    }
}
